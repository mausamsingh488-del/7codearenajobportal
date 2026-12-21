import { Setting } from '../../models/index.js'
import { getSetting } from '../../utils/helpers.js'
import { AppError } from '../../utils/errors.js'
import { renderEmailTemplate } from './emailTemplates.js'

const emailQueue = []
const deadLetterQueue = []
const deliveredDedupKeys = new Set()

const DEFAULT_PREFS = {
  emailAlerts: true,
  inAppUpdates: true,
  interviewReminders: true,
  unsubscribed: false
}

export function getEmailProviderName() {
  return String(process.env.EMAIL_PROVIDER || 'console').trim().toLowerCase() || 'console'
}

export function isSmtpConfigured(env = process.env) {
  return Boolean(
    String(env.SMTP_HOST || '').trim() &&
    String(env.SMTP_PORT || '').trim() &&
    String(env.SMTP_USER || '').trim() &&
    String(env.SMTP_PASS || '').trim() &&
    String(env.SMTP_FROM || '').trim()
  )
}

/**
 * Provider-agnostic email delivery seam.
 * - "console" (default): logs a PII-free operational notice only.
 * - "smtp": explicit no-SDK stub that fails with a clear error unless SMTP_* vars and SDK are provided.
 */
export async function sendViaEmailAdapter({ to, template, rendered, category }, { provider = getEmailProviderName(), logger = console, smtpTransport = null } = {}) {
  if (!to || !String(to).includes('@')) {
    return { delivered: false, skipped: true, reason: 'invalid_or_missing_recipient' }
  }

  if (provider === 'console' || provider === 'log') {
    logger.info(`[Email:console] template=${template} category=${category || 'general'} status=logged_only`)
    return {
      delivered: true,
      loggedOnly: true,
      provider: 'console',
      subject: rendered.subject
    }
  }

  if (provider === 'smtp') {
    if (!isSmtpConfigured(process.env)) {
      throw new AppError(
        'SMTP email adapter is not configured: missing required SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, or SMTP_FROM environment variables.',
        503
      )
    }
    if (typeof smtpTransport === 'function') {
      await smtpTransport({ to, ...rendered })
      return { delivered: true, loggedOnly: false, provider: 'smtp', subject: rendered.subject }
    }
    throw new AppError(
      'SMTP email adapter requires an external mail SDK (e.g. nodemailer), which is intentionally not installed in this build. Use EMAIL_PROVIDER=console in dev.',
      501
    )
  }

  throw new AppError(`Unsupported EMAIL_PROVIDER "${provider}". Supported values: console, smtp.`, 400)
}

export async function canSendEmailToUser(recipientUid, category = 'general', { unsubscribeOverride = false } = {}) {
  if (unsubscribeOverride) return true
  if (!recipientUid) return true
  const prefs = await getSetting(Setting, `prefs_${recipientUid}`, DEFAULT_PREFS)
  if (prefs?.unsubscribed === true) return false
  if (prefs?.emailAlerts === false) return false
  if (category === 'interview' && prefs?.interviewReminders === false) return false
  return true
}

/**
 * Enqueues an email with preference filtering, dedup protection, retry backoff, and PII-safe logging.
 */
export async function enqueueEmail(
  {
    recipientUid = null,
    to = '',
    template = 'status_update',
    data = {},
    category = 'general',
    dedupKey = null,
    unsubscribeOverride = false
  },
  options = {}
) {
  const {
    maxRetries = 3,
    retryDelayMs = 25,
    processImmediately = true,
    logger = console,
    provider,
    smtpTransport
  } = options

  if (dedupKey && deliveredDedupKeys.has(dedupKey)) {
    return { queued: false, skipped: true, reason: 'duplicate_dedup_key', dedupKey }
  }

  const allowed = await canSendEmailToUser(recipientUid, category, { unsubscribeOverride })
  if (!allowed) {
    logger.info(`[EmailQueue] Skipped template=${template} category=${category} reason=user_preferences`)
    return { queued: false, skipped: true, reason: 'preference_disabled' }
  }

  const rendered = renderEmailTemplate(template, data)
  const job = {
    id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    recipientUid: recipientUid || null,
    to: String(to || '').trim().toLowerCase(),
    template,
    category,
    dedupKey,
    rendered,
    attempts: 0,
    maxRetries,
    retryDelayMs,
    status: 'queued',
    createdAt: new Date().toISOString()
  }

  emailQueue.push(job)
  if (processImmediately) {
    return processEmailJob(job, { logger, provider, smtpTransport })
  }
  return { queued: true, jobId: job.id, status: job.status }
}

async function sleep(ms) {
  if (!ms || ms <= 0) return
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function processEmailJob(job, { logger = console, provider, smtpTransport } = {}) {
  while (job.attempts < job.maxRetries) {
    job.attempts += 1
    try {
      const result = await sendViaEmailAdapter(
        {
          to: job.to,
          template: job.template,
          rendered: job.rendered,
          category: job.category
        },
        { provider, logger, smtpTransport }
      )
      if (result.skipped) {
        job.status = 'skipped'
        return { queued: false, skipped: true, reason: result.reason, attempts: job.attempts }
      }
      job.status = 'sent'
      job.provider = result.provider
      if (job.dedupKey) deliveredDedupKeys.add(job.dedupKey)
      return {
        queued: true,
        delivered: true,
        provider: result.provider,
        loggedOnly: Boolean(result.loggedOnly),
        attempts: job.attempts,
        rendered: job.rendered
      }
    } catch (err) {
      // Log strictly non-PII diagnostic metadata
      logger.error(
        `[EmailQueue Error] jobId=${job.id} template=${job.template} attempt=${job.attempts}/${job.maxRetries} status=${err?.statusCode || 500} reason=${err?.message || 'Send failed'}`
      )
      if (job.attempts >= job.maxRetries) {
        job.status = 'failed'
        job.lastError = err?.message || 'Delivery failed'
        deadLetterQueue.push({
          id: job.id,
          template: job.template,
          category: job.category,
          attempts: job.attempts,
          lastError: job.lastError,
          failedAt: new Date().toISOString()
        })
        return {
          queued: true,
          delivered: false,
          failed: true,
          attempts: job.attempts,
          error: job.lastError
        }
      }
      await sleep(job.retryDelayMs * job.attempts)
    }
  }
  return { queued: false, delivered: false }
}

export function getEmailQueueStats() {
  return {
    provider: getEmailProviderName(),
    totalQueued: emailQueue.length,
    sentCount: emailQueue.filter((j) => j.status === 'sent').length,
    failedCount: deadLetterQueue.length,
    deadLetters: [...deadLetterQueue]
  }
}

export function resetEmailQueueForTest() {
  emailQueue.length = 0
  deadLetterQueue.length = 0
  deliveredDedupKeys.clear()
}
