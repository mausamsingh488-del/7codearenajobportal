import crypto from 'node:crypto'
import ENV from '../config/env.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import {
  ROLES,
  getApprovalState,
  isAllowedRole,
  isRecruiterOrAdminRole,
  isSuperAdminRole,
  normalizeRole
} from '../config/roles.js'
import { User } from '../models/index.js'
import { getUserByUid, upsertUser } from '../utils/helpers.js'
import { isDecodedTokenRevoked, isTokenHashRevoked } from '../utils/tokenRevocation.js'
import { redactSensitiveText } from './errorMiddleware.js'

function parseCookies(cookieHeader = '') {
  const cookies = {}
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) cookies[key] = decodeURIComponent(val)
  }
  return cookies
}

function verifyJwtHs256(token, secret) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) return null
  const [headerB64, payloadB64, sigB64] = parts
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url')
  const actualBuf = Buffer.from(sigB64)
  const expectedBuf = Buffer.from(expected)
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null
  }
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'))
  if (payload.exp && Date.now() >= payload.exp * 1000) return null
  return payload
}

async function resolveDecodedToken(bearerToken, cookieToken) {
  const activeToken = bearerToken || cookieToken
  if (isTokenHashRevoked(activeToken)) {
    return { error: 'Session has been revoked. Please sign in again.', status: 401 }
  }

  if (cookieToken && !bearerToken && ENV.JWT_SECRET_KEY) {
    const jwtPayload = verifyJwtHs256(cookieToken, ENV.JWT_SECRET_KEY)
    if (!jwtPayload) {
      return { error: 'Invalid or expired session token', status: 401 }
    }
    return {
      decoded: {
        uid: String(jwtPayload.id || jwtPayload._id || jwtPayload.uid || ''),
        email: jwtPayload.emailId || jwtPayload.email || '',
        name: jwtPayload.username || jwtPayload.name || 'User',
        role: jwtPayload.role || ROLES.JOB_SEEKER,
        email_verified: Boolean(jwtPayload.email_verified === true),
        iat: jwtPayload.iat,
        auth_time: jwtPayload.auth_time
      }
    }
  }

  const token = bearerToken || cookieToken
  if (isFirebaseConfigured && firebaseAuth) {
    try {
      const decoded = await firebaseAuth.verifyIdToken(token, true)
      return { decoded }
    } catch (err) {
      return {
        error: 'Invalid, expired, or revoked Firebase ID token',
        details: err.message,
        status: 401
      }
    }
  }

  if (!ENV.ALLOW_MOCK_AUTH) {
    return {
      error: 'Authentication provider is not configured on the server.',
      status: 503
    }
  }

  try {
    if (token.startsWith('mock-')) {
      const parts = token.split(':')
      return {
        decoded: {
          uid: parts[1] || 'mock-user-123',
          email: parts[2] || 'test@7codearena.com',
          role: parts[3] || ROLES.JOB_SEEKER,
          email_verified: parts[4] === 'verified' ? true : (parts[4] === 'unverified' ? false : undefined)
        }
      }
    }
    const base64Url = token.split('.')[1]
    if (base64Url) {
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
      const payload = JSON.parse(Buffer.from(base64, 'base64').toString('utf-8'))
      return { decoded: payload }
    }
  } catch {
    // Fall back to simple dev token identity below
  }

  return {
    decoded: { uid: token, email: 'dev@7codearena.com', role: ROLES.JOB_SEEKER }
  }
}

async function authenticateRequest(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization
  const cookies = parseCookies(req.headers.cookie)
  const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split('Bearer ')[1].trim() : null
  const cookieToken = cookies.token || null

  if (!bearerToken && !cookieToken) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Missing Authorization header or session token.'
    }
  }

  const { decoded, error, details, status } = await resolveDecodedToken(bearerToken, cookieToken)
  if (error || !decoded || !decoded.uid) {
    return {
      ok: false,
      status: status || 401,
      error: error || 'Could not resolve user identity from token',
      ...(details ? { details } : {})
    }
  }

  let dbUser = await getUserByUid(User, decoded.uid)
  if (isDecodedTokenRevoked(decoded, dbUser)) {
    return {
      ok: false,
      status: 401,
      error: 'Session has been revoked. Please sign in again.'
    }
  }

  const userEmail = String(decoded.email || dbUser?.email || dbUser?.emailId || '').trim().toLowerCase()
  const isVerifiedEmail = decoded.email_verified === true

  if (ENV.SUPERADMIN_EMAIL && userEmail === ENV.SUPERADMIN_EMAIL && isVerifiedEmail && dbUser && !isSuperAdminRole(dbUser.role)) {
    dbUser = await upsertUser(User, decoded.uid, { role: 'superadmin', status: 'approved', emailVerified: true })
    if (isFirebaseConfigured && firebaseAuth) {
      firebaseAuth.setCustomUserClaims(decoded.uid, { role: 'superadmin', status: 'approved' }).catch(() => {})
    }
  }

  if (dbUser) {
    if (dbUser.status === 'suspended') {
      return {
        ok: false,
        status: 403,
        error: 'Account suspended. Please contact administrator.'
      }
    }
    const hydrated = {
      ...dbUser,
      _id: dbUser._id || dbUser.uid,
      normalizedRole: normalizeRole(dbUser.role)
    }
    return { ok: true, firebaseUser: decoded, user: hydrated, rawToken: bearerToken || cookieToken }
  }

  const hydrated = {
    _id: decoded.uid,
    uid: decoded.uid,
    email: decoded.email || '',
    name: decoded.name || 'User',
    role: decoded.role || ROLES.JOB_SEEKER,
    normalizedRole: normalizeRole(decoded.role || ROLES.JOB_SEEKER),
    status: 'approved',
    emailVerified: Boolean(decoded.email_verified),
    battleArenaLevel: 1
  }
  return { ok: true, firebaseUser: decoded, user: hydrated, rawToken: bearerToken || cookieToken }
}

/**
 * Verifies Firebase Bearer ID tokens or Seven Code Arena HTTP-only JWT session cookies.
 * Populates `req.firebaseUser`, `req.user`, and `req.result`.
 */
export const verifyAuthToken = async (req, res, next) => {
  try {
    const authRes = await authenticateRequest(req)
    if (!authRes.ok) {
      return res.status(authRes.status || 401).json({
        success: false,
        error: authRes.error,
        ...(authRes.details ? { details: authRes.details } : {})
      })
    }

    req.firebaseUser = authRes.firebaseUser
    req.user = authRes.user
    req.result = authRes.user
    req.rawAuthToken = authRes.rawToken
    return next()
  } catch (err) {
    console.error('[Auth Error] verifyAuthToken failure:', redactSensitiveText(err?.message || err))
    return res.status(500).json({
      success: false,
      error: 'Authentication internal error',
      message: err.message
    })
  }
}

export const verifyFirebaseToken = verifyAuthToken

/**
 * Role-based authorization middleware aligned with Super Admin, Admin, Recruiter, and Job Seeker.
 */
export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' })
    }
    if (!isAllowedRole(req.user.role, roles)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Required role(s): [${roles.join(', ')}]. Current role: ${req.user.role}`
      })
    }
    return next()
  }
}

/**
 * Checks that the authenticated recruiter or admin is approved (Super Admin always bypasses).
 */
export const requireApprovedRecruiter = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' })
  }
  if (isSuperAdminRole(req.user.role)) {
    return next()
  }
  if (!isRecruiterOrAdminRole(req.user.role)) {
    return res.status(403).json({
      success: false,
      error: 'Recruiter, Admin, or Super Admin permissions required'
    })
  }

  const approvalState = getApprovalState(req.user)
  if (approvalState === 'pending') {
    return res.status(403).json({
      success: false,
      error: 'Your company profile is pending approval by our administrators. You cannot post or modify jobs until approved.',
      status: 'pending'
    })
  }
  if (approvalState === 'rejected') {
    return res.status(403).json({
      success: false,
      error: 'Your company account application has been rejected.',
      status: 'rejected'
    })
  }
  if (approvalState === 'suspended') {
    return res.status(403).json({
      success: false,
      error: 'Your company account has been suspended.',
      status: 'suspended'
    })
  }
  if (approvalState === 'approved') {
    return next()
  }

  return res.status(403).json({
    success: false,
    error: 'Invalid account status',
    status: approvalState
  })
}

export const requireApprovedAdmin = requireApprovedRecruiter

/**
 * Populates req.user if a valid token/cookie is present; continues anonymously on missing,
 * invalid, expired, revoked, or disabled tokens.
 */
export const optionalAuth = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization
    const cookies = parseCookies(req.headers.cookie)
    if ((!authHeader || !authHeader.startsWith('Bearer ')) && !cookies.token) {
      return next()
    }

    const authRes = await authenticateRequest(req)
    if (authRes.ok) {
      req.firebaseUser = authRes.firebaseUser
      req.user = authRes.user
      req.result = authRes.user
      req.rawAuthToken = authRes.rawToken
    } else {
      req.firebaseUser = null
      req.user = null
      req.result = null
      req.rawAuthToken = null
    }
  } catch {
    req.firebaseUser = null
    req.user = null
    req.result = null
    req.rawAuthToken = null
  }
  return next()
}
