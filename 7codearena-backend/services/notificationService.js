import { Notification, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { getSetting } from '../utils/helpers.js'
import { createInCollection, listCollection } from './storageService.js'
import { enqueueEmail } from './email/emailService.js'

const DEFAULT_PREFS = {
  emailAlerts: true,
  inAppUpdates: true,
  interviewReminders: true
}

/**
 * Checks whether a notification with the same dedupKey already exists in MongoDB or local fallback.
 */
export async function hasNotificationDedupKey(dedupKey) {
  if (!dedupKey) return false
  if (isConnected) {
    try {
      const existing = await Notification.findOne({ dedupKey }).lean()
      if (existing) return true
    } catch {}
  }
  const all = await listCollection(Notification, 'notifications', { newest: true })
  return all.some((n) => n.dedupKey && n.dedupKey === dedupKey)
}

/**
 * Unified event-driven notification emitter.
 * - Enforces dedupKey idempotency across MongoDB and local JSON fallback
 * - Respects user preference toggles (inAppUpdates, interviewReminders, emailAlerts)
 * - Optionally queues an email via the provider-agnostic email adapter
 */
export async function emitNotification({
  recipientUid,
  companyId = null,
  targetRole = null,
  type = 'general',
  category = 'general',
  jobId = null,
  title,
  dedupKey = null,
  time = 'Just now',
  email = null
} = {}) {
  if (!title) return { created: false, reason: 'missing_title' }

  if (dedupKey && (await hasNotificationDedupKey(dedupKey))) {
    return { created: false, duplicate: true, dedupKey }
  }

  let inAppAllowed = true
  if (recipientUid) {
    const prefs = await getSetting(Setting, `prefs_${recipientUid}`, DEFAULT_PREFS)
    if (prefs?.inAppUpdates === false) inAppAllowed = false
    if (category === 'interview' && prefs?.interviewReminders === false) inAppAllowed = false
  }

  let createdNotification = null
  if (inAppAllowed && (recipientUid || companyId)) {
    const existing = await listCollection(Notification, 'notifications', { newest: true })
    const maxId = existing.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0)
    const record = {
      id: maxId + 1,
      recipientUid: recipientUid || null,
      companyId: companyId || null,
      targetRole: targetRole || null,
      type,
      jobId: jobId ?? null,
      dedupKey: dedupKey || null,
      title: String(title),
      read: false,
      time,
      createdAt: new Date().toISOString()
    }
    createdNotification = await createInCollection(Notification, 'notifications', record, { prepend: true })
  }

  let emailResult = null
  if (email?.to) {
    emailResult = await enqueueEmail({
      recipientUid,
      to: email.to,
      template: email.template || 'status_update',
      data: email.data || {},
      category: email.category || category,
      dedupKey: email.dedupKey || (dedupKey ? `email:${dedupKey}` : null),
      unsubscribeOverride: Boolean(email.unsubscribeOverride)
    })
  }

  return {
    created: Boolean(createdNotification),
    skippedInApp: !inAppAllowed,
    notification: createdNotification,
    emailResult
  }
}
