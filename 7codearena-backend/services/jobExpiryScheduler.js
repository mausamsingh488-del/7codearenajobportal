import { Job, Notification } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { getLocalCollection, saveLocalCollection } from '../utils/helpers.js'
import { createInCollection, listCollection, updateByAnyId } from './storageService.js'
import {
  MS_PER_DAY,
  formatUtcDateOnly,
  getJobExpiryTimestamp,
  normalizeJobStatus,
  resolveEffectiveJobStatus
} from '../utils/jobExpiry.js'

const schedulerState = {
  timer: null,
  isRunning: false,
  intervalMs: 15 * 60 * 1000,
  lastRunAt: null,
  lastSuccessAt: null,
  lastError: null,
  runsCount: 0,
  lastSummary: {
    scanned: 0,
    expiredCount: 0,
    threeDayRemindersSent: 0,
    expiryDayRemindersSent: 0,
    errorsCount: 0
  }
}

export function getSchedulerStatus() {
  return {
    active: Boolean(schedulerState.timer),
    isRunning: schedulerState.isRunning,
    intervalMs: schedulerState.intervalMs,
    lastRunAt: schedulerState.lastRunAt,
    lastSuccessAt: schedulerState.lastSuccessAt,
    lastError: schedulerState.lastError,
    runsCount: schedulerState.runsCount,
    lastSummary: { ...schedulerState.lastSummary }
  }
}

async function createUniqueNotification(existingNotifications, payload) {
  const { dedupKey } = payload
  if (dedupKey && existingNotifications.some((n) => n.dedupKey === dedupKey)) {
    return false
  }
  const maxId = existingNotifications.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0)
  const record = {
    id: maxId + 1,
    read: false,
    time: 'Just now',
    createdAt: new Date().toISOString(),
    ...payload
  }
  const created = await createInCollection(Notification, 'notifications', record, { prepend: true })
  existingNotifications.unshift(created)
  return true
}

/**
 * Idempotent sweep across all jobs:
 * 1. Sends 3-day pre-expiry reminders (no duplicates via expiryRemindersSent + dedupKey).
 * 2. Marks jobs past UTC expiryDate as Expired (isActive=false, expiredAt=UTC) without deleting records.
 * 3. Sends on-expiry notification once per expiry cycle.
 */
export async function runJobExpirySweep({ now = new Date(), logger = console, jobLoader = null, jobUpdater = null } = {}) {
  if (schedulerState.isRunning) {
    return { skipped: true, reason: 'Sweep already in progress', ...schedulerState.lastSummary }
  }

  schedulerState.isRunning = true
  schedulerState.runsCount += 1
  const nowDate = now instanceof Date ? now : new Date(now)
  const nowMs = nowDate.getTime()
  const nowIso = nowDate.toISOString()
  schedulerState.lastRunAt = nowIso

  const summary = {
    scanned: 0,
    expiredCount: 0,
    threeDayRemindersSent: 0,
    expiryDayRemindersSent: 0,
    errorsCount: 0
  }

  try {
    const loadJobsFn = jobLoader || (() => listCollection(Job, 'jobs', { newest: true }))
    const updateJobFn = jobUpdater || ((id, updates) => updateByAnyId(Job, 'jobs', id, updates))

    const [jobs, existingNotifications] = await Promise.all([
      loadJobsFn(),
      listCollection(Notification, 'notifications', { newest: true })
    ])

    summary.scanned = jobs.length

    for (const job of jobs) {
      try {
        const jobKey = job.id ?? job._id
        if (!jobKey) continue

        const rawStatus = normalizeJobStatus(job.status, job.isActive === false ? 'Closed' : 'Active')
        if (['Draft', 'Pending', 'Closed', 'Rejected'].includes(rawStatus)) {
          continue
        }

        const expMs = getJobExpiryTimestamp(job)
        if (expMs === null) continue

        const reminders = job.expiryRemindersSent || {}
        const cycleKey = `${jobKey}-${job.renewalCount || 0}-${formatUtcDateOnly(expMs)}`
        const remainingMs = expMs - nowMs
        const daysLeft = Math.ceil(remainingMs / MS_PER_DAY)

        // 1. Check expiration first (strict UTC comparison)
        if (remainingMs <= 0 && rawStatus !== 'Expired') {
          const updatedFields = {
            status: 'Expired',
            isActive: false,
            expiredAt: job.expiredAt || nowIso
          }

          const threeDayKey = `expiry-0d-${cycleKey}`
          let reminderSent = false
          if (!reminders.expiryDayReminderAt) {
            reminderSent = await createUniqueNotification(existingNotifications, {
              dedupKey: threeDayKey,
              type: 'job_expired',
              jobId: jobKey,
              recipientUid: job.createdBy || null,
              title: `Job Expired: "${job.title}" (${job.company}) expired on ${formatUtcDateOnly(expMs)}. Renew to repost.`
            })
            if (reminderSent) summary.expiryDayRemindersSent += 1
          }

          updatedFields.expiryRemindersSent = {
            threeDayReminderAt: reminders.threeDayReminderAt || null,
            expiryDayReminderAt: reminders.expiryDayReminderAt || nowIso
          }

          await updateJobFn(jobKey, updatedFields)
          summary.expiredCount += 1
          continue
        }

        // 2. If already marked Expired manually/previously, ensure expiry-day reminder wasn't missed
        if (rawStatus === 'Expired') {
          if (!reminders.expiryDayReminderAt) {
            const expiryDayKey = `expiry-0d-${cycleKey}`
            const sent = await createUniqueNotification(existingNotifications, {
              dedupKey: expiryDayKey,
              type: 'job_expired',
              jobId: jobKey,
              recipientUid: job.createdBy || null,
              title: `Job Expired: "${job.title}" (${job.company}) expired on ${formatUtcDateOnly(expMs)}. Renew to repost.`
            })
            if (sent) summary.expiryDayRemindersSent += 1
            await updateJobFn(jobKey, {
              isActive: false,
              expiredAt: job.expiredAt || nowIso,
              expiryRemindersSent: {
                threeDayReminderAt: reminders.threeDayReminderAt || null,
                expiryDayReminderAt: nowIso
              }
            })
          }
          continue
        }

        // 3. 3-day pre-expiry reminder for Active jobs (within 0 < remaining <= 3 days)
        if (rawStatus === 'Active' && remainingMs > 0 && remainingMs <= 3 * MS_PER_DAY) {
          if (!reminders.threeDayReminderAt) {
            const reminderKey = `expiry-3d-${cycleKey}`
            const sent = await createUniqueNotification(existingNotifications, {
              dedupKey: reminderKey,
              type: 'job_expiry_reminder',
              jobId: jobKey,
              recipientUid: job.createdBy || null,
              title: `Expiry Reminder (${daysLeft}d left): "${job.title}" (${job.company}) expires on ${formatUtcDateOnly(expMs)}.`
            })
            if (sent) summary.threeDayRemindersSent += 1
            await updateJobFn(jobKey, {
              expiryRemindersSent: {
                threeDayReminderAt: nowIso,
                expiryDayReminderAt: reminders.expiryDayReminderAt || null
              }
            })
          }
        }
      } catch (jobErr) {
        summary.errorsCount += 1
        logger.warn?.('[jobExpiryScheduler] Failed processing job:', job?.id || job?._id, jobErr.message)
      }
    }

    schedulerState.lastSuccessAt = nowIso
    schedulerState.lastError = null
    schedulerState.lastSummary = summary
    return summary
  } catch (err) {
    schedulerState.lastError = err.message || 'Expiry sweep failed'
    summary.errorsCount += 1
    schedulerState.lastSummary = summary
    logger.error?.('[jobExpiryScheduler] Sweep failed:', err)
    throw err
  } finally {
    schedulerState.isRunning = false
  }
}

export function startJobExpiryScheduler({ intervalMs } = {}) {
  if (schedulerState.timer) return schedulerState.timer
  const configured = Number(intervalMs || process.env.JOB_EXPIRY_SWEEP_INTERVAL_MS || 15 * 60 * 1000)
  schedulerState.intervalMs = Number.isFinite(configured) && configured >= 5000 ? configured : 15 * 60 * 1000

  // Run initial sweep safely on startup
  runJobExpirySweep().catch((err) => {
    console.warn('[jobExpiryScheduler] Startup sweep notice:', err.message)
  })

  schedulerState.timer = setInterval(() => {
    runJobExpirySweep().catch((err) => {
      console.warn('[jobExpiryScheduler] Scheduled sweep notice:', err.message)
    })
  }, schedulerState.intervalMs)

  // Prevent timer from keeping Node alive during graceful shutdown
  schedulerState.timer.unref?.()
  return schedulerState.timer
}

export function stopJobExpiryScheduler() {
  if (schedulerState.timer) {
    clearInterval(schedulerState.timer)
    schedulerState.timer = null
  }
}

export function _resetSchedulerStateForTest() {
  stopJobExpiryScheduler()
  schedulerState.isRunning = false
  schedulerState.lastRunAt = null
  schedulerState.lastSuccessAt = null
  schedulerState.lastError = null
  schedulerState.runsCount = 0
}
