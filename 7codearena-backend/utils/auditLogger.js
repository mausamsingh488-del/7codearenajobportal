import { AuditLog } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { getLocalCollection, saveLocalCollection } from './helpers.js'

/**
 * Extract clean client IP address supporting reverse proxies
 * (Aligned with 7CodeArena-Backend-main/Src/utils/auditLogger.js)
 */
export const getClientIp = (req) => {
  if (!req) return ''
  const forwarded = req.headers?.['x-forwarded-for']
  if (forwarded) {
    return String(forwarded).split(',')[0].trim()
  }
  return req.ip || req.socket?.remoteAddress || ''
}

export async function baseLog({
  action,
  req = null,
  user = null,
  success = true,
  emailId = null,
  username = null,
  reason = null,
  metadata = {}
}) {
  const entry = {
    user: user || req?.user?._id || req?.user?.uid || null,
    action,
    emailId: emailId || req?.user?.email || req?.user?.emailId || '',
    username: username || req?.user?.username || req?.user?.name || '',
    ip: getClientIp(req),
    userAgent: req?.headers ? req.headers['user-agent'] || '' : '',
    success,
    reason,
    metadata,
    createdAt: new Date().toISOString()
  }

  try {
    if (isConnected) {
      await AuditLog.create(entry)
      return entry
    }
  } catch (err) {
    console.warn('AuditLog DB warning:', err.message)
  }

  const logs = getLocalCollection('auditLogs')
  saveLocalCollection('auditLogs', [entry, ...logs.slice(0, 499)])
  return entry
}

export const logAuthEvent = (data) => baseLog(data)
export const logAdminAction = (data) => baseLog(data)
