import { isAdminRole, isSuperAdminRole } from '../config/roles.js'
import { AppError } from './errors.js'

export const MS_PER_DAY = 24 * 60 * 60 * 1000
export const VALID_EXPIRY_DURATIONS = [15, 30, 45, 60]
export const DEFAULT_EXPIRY_DURATION_DAYS = 30

export const JOB_STATUS = {
  DRAFT: 'Draft',
  PENDING: 'Pending',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  EXPIRED: 'Expired',
  CLOSED: 'Closed',
  REJECTED: 'Rejected'
}

const STATUS_MAP = new Map([
  ['draft', 'Draft'],
  ['pending', 'Pending'],
  ['active', 'Active'],
  ['open', 'Active'],
  ['paused', 'Paused'],
  ['expired', 'Expired'],
  ['closed', 'Closed'],
  ['rejected', 'Rejected']
])

/**
 * Normalize status strings (supports uppercase DRAFT/ACTIVE/EXPIRED/etc. and TitleCase).
 */
export function normalizeJobStatus(rawStatus, fallback = 'Active') {
  if (!rawStatus) return fallback
  const key = String(rawStatus).trim().toLowerCase()
  return STATUS_MAP.get(key) || fallback
}

/**
 * Validate and coerce expiry duration to 15, 30, 45, or 60 days.
 */
export function normalizeExpiryDuration(rawDuration, { strict = false } = {}) {
  if (rawDuration === undefined || rawDuration === null || rawDuration === '') {
    return DEFAULT_EXPIRY_DURATION_DAYS
  }
  const num = Number(rawDuration)
  if (!VALID_EXPIRY_DURATIONS.includes(num)) {
    if (strict) {
      throw new AppError(
        `Invalid expiry duration. Allowed values: ${VALID_EXPIRY_DURATIONS.join(', ')} days.`,
        400
      )
    }
    return DEFAULT_EXPIRY_DURATION_DAYS
  }
  return num
}

/**
 * Calculate UTC expiry Date strictly from publication UTC timestamp + durationDays.
 */
export function calculateExpiryDate(publishedAt, durationDays = DEFAULT_EXPIRY_DURATION_DAYS) {
  const pubDate = publishedAt instanceof Date ? publishedAt : new Date(publishedAt || Date.now())
  const baseMs = Number.isNaN(pubDate.getTime()) ? Date.now() : pubDate.getTime()
  const safeDays = normalizeExpiryDuration(durationDays)
  return new Date(baseMs + safeDays * MS_PER_DAY)
}

/**
 * Parse a job's effective UTC expiry timestamp (preferring explicit expiryDate over legacy deadline).
 */
export function getJobExpiryTimestamp(job) {
  if (!job) return null
  if (job.expiryDate) {
    const d = new Date(job.expiryDate)
    if (!Number.isNaN(d.getTime())) return d.getTime()
  }
  const legacyRaw = job.applicationDeadline || job.deadline
  if (!legacyRaw || legacyRaw === '—') return null
  const str = String(legacyRaw).trim()
  // Date-only YYYY-MM-DD expires at end of that UTC day (23:59:59.999Z)
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const endUtc = new Date(`${str}T23:59:59.999Z`)
    return Number.isNaN(endUtc.getTime()) ? null : endUtc.getTime()
  }
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime()
}

export function isJobExpired(job, now = new Date()) {
  if (!job) return false
  const normalized = normalizeJobStatus(job.status, 'Active')
  if (normalized === 'Expired') return true
  // Draft, Pending, Closed, and Rejected retain their non-live state rather than auto-expiring unless active/paused
  if (!['Active', 'Paused'].includes(normalized)) return false
  const expMs = getJobExpiryTimestamp(job)
  if (expMs === null) return false
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  return expMs <= nowMs
}

export function resolveEffectiveJobStatus(job, now = new Date()) {
  if (!job) return 'Closed'
  const normalized = normalizeJobStatus(job.status, job.isActive === false ? 'Closed' : 'Active')
  if (normalized === 'Rejected' || job.approvalStatus === 'Rejected') return 'Rejected'
  if (normalized === 'Draft') return 'Draft'
  if (normalized === 'Pending' || (job.approvalStatus === 'Pending' && normalized !== 'Closed')) return 'Pending'
  if (normalized === 'Expired' || isJobExpired(job, now)) return 'Expired'
  if (normalized === 'Paused') return 'Paused'
  if (normalized === 'Closed' || job.isActive === false) return 'Closed'
  return 'Active'
}

export function isJobPubliclyVisible(job, now = new Date()) {
  const effective = resolveEffectiveJobStatus(job, now)
  return effective === 'Active' && job?.isActive !== false
}

export function getRemainingDays(job, now = new Date()) {
  const expMs = getJobExpiryTimestamp(job)
  if (expMs === null) return null
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  return Math.ceil((expMs - nowMs) / MS_PER_DAY)
}

export function formatUtcDateOnly(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

/**
 * Enrich job object with live UTC remainingDays and effectiveStatus without mutating caller.
 */
export function withExpiryMetadata(job, now = new Date()) {
  if (!job) return job
  const effectiveStatus = resolveEffectiveJobStatus(job, now)
  const remainingDays = getRemainingDays(job, now)
  const expMs = getJobExpiryTimestamp(job)
  return {
    ...job,
    status: effectiveStatus,
    effectiveStatus,
    expiryDurationDays: normalizeExpiryDuration(job.expiryDurationDays),
    expiryDate: job.expiryDate || (expMs ? new Date(expMs).toISOString() : null),
    remainingDays,
    expiringSoon: effectiveStatus === 'Active' && remainingDays !== null && remainingDays >= 0 && remainingDays <= 5,
    renewalCount: Number(job.renewalCount || 0),
    renewalHistory: Array.isArray(job.renewalHistory) ? job.renewalHistory : []
  }
}

export const ALLOWED_RECRUITER_TRANSITIONS = {
  Draft: new Set(['Draft', 'Pending', 'Active', 'Closed']),
  Pending: new Set(['Pending', 'Draft', 'Closed']),
  Active: new Set(['Active', 'Paused', 'Closed', 'Expired']),
  Paused: new Set(['Paused', 'Active', 'Closed', 'Expired']),
  Expired: new Set(['Expired', 'Closed']),
  Closed: new Set(['Closed', 'Active']),
  Rejected: new Set(['Rejected', 'Draft', 'Pending'])
}

export function validateStatusTransition(fromStatus, toStatus, user = null) {
  const from = normalizeJobStatus(fromStatus, 'Active')
  const to = normalizeJobStatus(toStatus, '')
  if (!to) {
    throw new AppError('Valid target job status is required.', 400)
  }

  const isAdmin = Boolean(user && (isAdminRole(user.role) || isSuperAdminRole(user.role)))
  if (isAdmin) {
    return to
  }

  if (to === 'Rejected') {
    throw new AppError('Only admins can reject job postings.', 403)
  }
  if (from === 'Pending' && to === 'Active') {
    throw new AppError('Pending jobs require administrator approval before going Active.', 403)
  }

  const allowed = ALLOWED_RECRUITER_TRANSITIONS[from] || new Set()
  if (!allowed.has(to)) {
    throw new AppError(`Invalid status transition from ${from} to ${to}.`, 400)
  }
  return to
}
