import crypto from 'node:crypto'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { User } from '../models/index.js'
import { getUserByUid, upsertUser } from './helpers.js'

const REVOKED_BEFORE_BY_UID = new Map()
const REVOKED_TOKEN_HASHES = new Map()
const MAX_TOKEN_HASH_CACHE = 10000

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex')
}

export function revokeSpecificToken(token, ttlMs = 24 * 60 * 60 * 1000) {
  if (!token) return
  const now = Date.now()
  if (REVOKED_TOKEN_HASHES.size >= MAX_TOKEN_HASH_CACHE) {
    for (const [k, exp] of REVOKED_TOKEN_HASHES.entries()) {
      if (exp <= now) REVOKED_TOKEN_HASHES.delete(k)
    }
    if (REVOKED_TOKEN_HASHES.size >= MAX_TOKEN_HASH_CACHE) {
      const firstKey = REVOKED_TOKEN_HASHES.keys().next().value
      if (firstKey) REVOKED_TOKEN_HASHES.delete(firstKey)
    }
  }
  REVOKED_TOKEN_HASHES.set(hashToken(token), now + Math.max(1000, ttlMs))
}

export function isTokenHashRevoked(token) {
  if (!token) return false
  const digest = hashToken(token)
  const exp = REVOKED_TOKEN_HASHES.get(digest)
  if (!exp) return false
  if (exp <= Date.now()) {
    REVOKED_TOKEN_HASHES.delete(digest)
    return false
  }
  return true
}

export function setUserRevokedBefore(uid, timestampMs = Date.now()) {
  if (!uid) return
  REVOKED_BEFORE_BY_UID.set(String(uid), Number(timestampMs))
}

export function getUserRevokedBefore(uid) {
  if (!uid) return 0
  return Number(REVOKED_BEFORE_BY_UID.get(String(uid)) || 0)
}

export function clearTokenRevocationCaches() {
  REVOKED_BEFORE_BY_UID.clear()
  REVOKED_TOKEN_HASHES.clear()
}

export function isDecodedTokenRevoked(decoded, dbUser = null) {
  if (!decoded?.uid) return false
  const memRevokedAt = getUserRevokedBefore(decoded.uid)
  const dbRevokedAt = dbUser?.tokenRevokedAt ? new Date(dbUser.tokenRevokedAt).getTime() : 0
  const effectiveRevokedAt = Math.max(
    Number.isFinite(memRevokedAt) ? memRevokedAt : 0,
    Number.isFinite(dbRevokedAt) ? dbRevokedAt : 0
  )
  if (!effectiveRevokedAt) return false

  const issuedSec = decoded.auth_time ?? decoded.iat
  if (issuedSec === undefined || issuedSec === null || Number.isNaN(Number(issuedSec))) {
    return false
  }
  return Number(issuedSec) * 1000 < effectiveRevokedAt
}

export async function revokeUserTokens(uid, { activeToken = null } = {}) {
  const nowMs = Date.now()
  if (activeToken) {
    revokeSpecificToken(activeToken)
  }
  if (!uid) return nowMs

  setUserRevokedBefore(uid, nowMs)

  try {
    const existing = await getUserByUid(User, uid)
    if (existing) {
      await upsertUser(User, uid, { tokenRevokedAt: new Date(nowMs).toISOString() })
    }
  } catch {}

  if (isFirebaseConfigured && firebaseAuth) {
    try {
      await firebaseAuth.revokeRefreshTokens(String(uid))
    } catch (err) {
      console.warn('Firebase token revocation notice:', err.message)
    }
  }

  return nowMs
}
