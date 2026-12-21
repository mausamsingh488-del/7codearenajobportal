import { Job, JobAlert, Setting, User } from '../models/index.js'
import { getSetting, getUserByUid, setSetting } from '../utils/helpers.js'
import { isJobPubliclyVisible, withExpiryMetadata } from '../utils/jobExpiry.js'
import { listCollection, updateByAnyId } from './storageService.js'
import { emitNotification, hasNotificationDedupKey } from './notificationService.js'
import { enqueueEmail } from './email/emailService.js'
import { filterMatchingJobsForAlert } from './seekerPortalService.js'

const SWEEP_STATE_KEY = 'job_alert_sweep_state'

const alertSchedulerState = {
  timer: null,
  isRunning: false,
  intervalMs: 15 * 60 * 1000,
  lastRunAt: null,
  lastSuccessAt: null,
  lastError: null,
  runsCount: 0,
  lastSummary: {
    alertsScanned: 0,
    jobsScanned: 0,
    newMatchesFound: 0,
    notificationsCreated: 0,
    emailsQueued: 0,
    errorsCount: 0
  }
}

export function getJobAlertSchedulerStatus() {
  return {
    active: Boolean(alertSchedulerState.timer),
    isRunning: alertSchedulerState.isRunning,
    intervalMs: alertSchedulerState.intervalMs,
    lastRunAt: alertSchedulerState.lastRunAt,
    lastSuccessAt: alertSchedulerState.lastSuccessAt,
    lastError: alertSchedulerState.lastError,
    runsCount: alertSchedulerState.runsCount,
    lastSummary: { ...alertSchedulerState.lastSummary }
  }
}

function parseTimestampMs(value) {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

/**
 * Resolves the job's publication/creation timestamp in UTC ms.
 * Pre-existing legacy jobs without createdAt/publishedAt return null so they are not blasted as "new" matches.
 */
function resolveJobCreationMs(job) {
  return parseTimestampMs(job?.publishedAt) ?? parseTimestampMs(job?.createdAt)
}

/**
 * Deterministic idempotent job-alert matching sweep.
 * - Evaluates ONLY publicly visible Active non-expired jobs.
 * - Only matches jobs created strictly AFTER max(alert.createdAt, alert.lastNotifiedAt, sweepEnabledAt)
 *   so old pre-existing jobs never fire on first run or after server restart.
 * - Deduplicates via alert.lastMatchedJobIds AND notification dedupKey.
 */
export async function runJobAlertSweep({ now = new Date(), logger = console, jobLoader = null, alertLoader = null } = {}) {
  if (alertSchedulerState.isRunning) {
    return { skipped: true, reason: 'Alert sweep already in progress', ...alertSchedulerState.lastSummary }
  }

  alertSchedulerState.isRunning = true
  alertSchedulerState.runsCount += 1
  const nowDate = now instanceof Date ? now : new Date(now)
  const nowMs = nowDate.getTime()
  const nowIso = nowDate.toISOString()
  alertSchedulerState.lastRunAt = nowIso

  const summary = {
    alertsScanned: 0,
    jobsScanned: 0,
    newMatchesFound: 0,
    notificationsCreated: 0,
    emailsQueued: 0,
    errorsCount: 0
  }

  try {
    const loadJobsFn = jobLoader || (() => listCollection(Job, 'jobs', { newest: true }))
    const loadAlertsFn = alertLoader || (() => listCollection(JobAlert, 'jobAlerts', { newest: true }))

    const [rawJobs, rawAlerts, persistedSweepState] = await Promise.all([
      loadJobsFn(),
      loadAlertsFn(),
      getSetting(Setting, SWEEP_STATE_KEY, null)
    ])

    const sweepEnabledAt = persistedSweepState?.enabledAt || nowIso
    if (!persistedSweepState?.enabledAt) {
      await setSetting(Setting, SWEEP_STATE_KEY, {
        enabledAt: sweepEnabledAt,
        lastSweepAt: nowIso
      })
    }
    const sweepEnabledMs = parseTimestampMs(sweepEnabledAt) ?? nowMs

    const publicActiveJobs = rawJobs
      .map((j) => withExpiryMetadata(j, nowDate))
      .filter((j) => isJobPubliclyVisible(j, nowDate))

    summary.jobsScanned = publicActiveJobs.length
    const activeAlerts = rawAlerts.filter((a) => a && a.active !== false && a.userId && a.userId !== 'guest')
    summary.alertsScanned = activeAlerts.length

    for (const alert of activeAlerts) {
      try {
        const alertId = alert.id ?? alert._id
        if (!alertId) continue

        const alertCreatedMs = parseTimestampMs(alert.createdAt) ?? sweepEnabledMs
        const alertLastNotifiedMs = parseTimestampMs(alert.lastNotifiedAt) ?? 0
        const cutoffMs = Math.max(alertCreatedMs, alertLastNotifiedMs)

        const matchedJobs = filterMatchingJobsForAlert(publicActiveJobs, alert)
        const previouslyMatched = new Set(
          Array.isArray(alert.lastMatchedJobIds) ? alert.lastMatchedJobIds.map((v) => String(v)) : []
        )

        const newMatches = []
        let highestMatchedJobMs = alertLastNotifiedMs

        for (const job of matchedJobs) {
          const jobId = String(job.id ?? job._id ?? '')
          if (!jobId || previouslyMatched.has(jobId)) continue

          const jobCreatedMs = resolveJobCreationMs(job)
          if (!jobCreatedMs || jobCreatedMs <= cutoffMs) {
            continue
          }

          const dedupKey = `alert-match:${alert.userId}:${alertId}:${jobId}`
          if (await hasNotificationDedupKey(dedupKey)) {
            previouslyMatched.add(jobId)
            continue
          }
          if (jobCreatedMs > highestMatchedJobMs) highestMatchedJobMs = jobCreatedMs
          newMatches.push({ job, jobId, dedupKey })
        }

        if (!newMatches.length) continue

        summary.newMatchesFound += newMatches.length
        const channels = Array.isArray(alert.channels) ? alert.channels.map((c) => String(c).toLowerCase()) : ['email', 'in-app']
        const wantsInApp = channels.includes('in-app') || channels.includes('inapp') || channels.length === 0
        const wantsEmail = channels.includes('email')

        if (wantsInApp) {
          for (const item of newMatches) {
            const res = await emitNotification({
              recipientUid: alert.userId,
              type: 'job_alert',
              jobId: item.job.id ?? item.job._id,
              dedupKey: item.dedupKey,
              title: `New job match (${alert.title || 'Saved Alert'}): ${item.job.title} at ${item.job.company}`
            })
            if (res.created) summary.notificationsCreated += 1
          }
        }

        if (wantsEmail) {
          let recipientEmail = ''
          let recipientName = 'Candidate'
          try {
            const userRecord = await getUserByUid(User, alert.userId)
            recipientEmail = userRecord?.email || userRecord?.emailId || ''
            recipientName = userRecord?.name || 'Candidate'
          } catch {}

          if (recipientEmail) {
            const digestKey = `alert-digest:${alert.userId}:${alertId}:${newMatches.map((m) => m.jobId).sort().join(',')}`
            const mailRes = await enqueueEmail({
              recipientUid: alert.userId,
              to: recipientEmail,
              template: 'job_alert_digest',
              category: 'job_alert',
              dedupKey: digestKey,
              data: {
                recipientName,
                alertTitle: alert.title || alert.keyword || 'Saved Job Alert',
                matches: newMatches.map((m) => m.job)
              }
            })
            if (mailRes?.delivered || mailRes?.queued) summary.emailsQueued += 1
          }
        }

        const updatedIds = [...new Set([...previouslyMatched, ...newMatches.map((m) => m.jobId)])]
        const nextLastNotifiedAt = new Date(Math.max(nowMs, highestMatchedJobMs)).toISOString()
        await updateByAnyId(JobAlert, 'jobAlerts', alertId, {
          lastMatchedJobIds: updatedIds,
          lastNotifiedAt: nextLastNotifiedAt
        })
      } catch (err) {
        summary.errorsCount += 1
        logger.error('[jobAlertScheduler] Alert item error:', err?.message || err)
      }
    }

    await setSetting(Setting, SWEEP_STATE_KEY, {
      enabledAt: sweepEnabledAt,
      lastSweepAt: nowIso
    }).catch(() => {})

    alertSchedulerState.lastSummary = { ...summary }
    alertSchedulerState.lastSuccessAt = new Date().toISOString()
    alertSchedulerState.lastError = null
    return summary
  } catch (err) {
    summary.errorsCount += 1
    alertSchedulerState.lastSummary = { ...summary }
    alertSchedulerState.lastError = err?.message || 'Alert sweep failed'
    logger.error('[jobAlertScheduler] Sweep failed:', alertSchedulerState.lastError)
    return summary
  } finally {
    alertSchedulerState.isRunning = false
  }
}

export function startJobAlertScheduler({ intervalMs = 15 * 60 * 1000, runOnStart = false } = {}) {
  if (alertSchedulerState.timer) return alertSchedulerState.timer
  alertSchedulerState.intervalMs = intervalMs
  if (runOnStart) {
    runJobAlertSweep().catch(() => {})
  }
  alertSchedulerState.timer = setInterval(() => {
    runJobAlertSweep().catch(() => {})
  }, intervalMs)
  if (typeof alertSchedulerState.timer.unref === 'function') {
    alertSchedulerState.timer.unref()
  }
  return alertSchedulerState.timer
}

export function stopJobAlertScheduler() {
  if (alertSchedulerState.timer) {
    clearInterval(alertSchedulerState.timer)
    alertSchedulerState.timer = null
  }
}
