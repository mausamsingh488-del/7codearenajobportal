import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { User } from '../models/index.js'
import { getUserByUid, upsertUser } from '../utils/helpers.js'

/**
 * Verify Firebase ID Token from Authorization header
 * Expected format: Bearer <idToken>
 */
export const verifyFirebaseToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or malformed Authorization header. Expected: Bearer <idToken>' })
    }

    const token = authHeader.split('Bearer ')[1].trim()
    if (!token) {
      return res.status(401).json({ error: 'Empty bearer token provided' })
    }

    let decoded = null

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        decoded = await firebaseAuth.verifyIdToken(token)
      } catch (err) {
        console.error('[Auth Error] verifyIdToken failed:', err.message)
        return res.status(401).json({ error: 'Invalid or expired Firebase ID token', details: err.message })
      }
    } else {
      // Dev fallback when Firebase Admin credentials are not yet added to .env
      // Supports mock tokens formatted as: mock-token:<uid>:<email>:<role>
      // or simple base64 JSON
      try {
        if (token.startsWith('mock-')) {
          const parts = token.split(':')
          decoded = {
            uid: parts[1] || 'mock-user-123',
            email: parts[2] || 'test@7codearena.com',
            role: parts[3] || 'user'
          }
        } else {
          // If a standard JWT was passed, attempt payload parse
          const base64Url = token.split('.')[1]
          if (base64Url) {
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
            const jsonPayload = Buffer.from(base64, 'base64').toString('utf-8')
            decoded = JSON.parse(jsonPayload)
          } else {
            decoded = { uid: token, email: 'dev@7codearena.com', role: 'user' }
          }
        }
      } catch {
        decoded = { uid: token, email: 'dev@7codearena.com', role: 'user' }
      }
    }

    if (!decoded || !decoded.uid) {
      return res.status(401).json({ error: 'Could not resolve user identity from token' })
    }

    // Attach decoded Firebase payload
    req.firebaseUser = decoded

    // Query user using resilient storage helper
    let dbUser = await getUserByUid(User, decoded.uid)

    // If superadmin email matches env, ensure user gets superadmin role
    const superadminEmail = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase()
    const userEmail = (decoded.email || (dbUser && dbUser.email) || '').trim().toLowerCase()

    if (superadminEmail && userEmail === superadminEmail && dbUser && dbUser.role !== 'superadmin') {
      dbUser = await upsertUser(User, decoded.uid, { role: 'superadmin', status: 'approved' })

      if (isFirebaseConfigured && firebaseAuth) {
        try {
          await firebaseAuth.setCustomUserClaims(decoded.uid, { role: 'superadmin' })
        } catch (e) {
          console.warn('Failed to set superadmin custom claims:', e.message)
        }
      }
    }

    if (dbUser) {
      if (dbUser.status === 'suspended') {
        return res.status(403).json({ error: 'Account suspended. Please contact administrator.' })
      }
      req.user = dbUser
    } else {
      // Fallback object for users during initial registration before register-profile finishes
      req.user = {
        uid: decoded.uid,
        email: decoded.email || '',
        name: decoded.name || 'User',
        role: decoded.role || 'user',
        status: 'approved',
        emailVerified: !!decoded.email_verified
      }
    }

    next()
  } catch (error) {
    console.error('[Auth Error] verifyFirebaseToken middleware failure:', error)
    res.status(500).json({ error: 'Authentication internal error', message: error.message })
  }
}

/**
 * Role-based authorization middleware
 * @param  {...string} roles Allowed roles ('user', 'admin', 'superadmin')
 */
export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' })
    }

    // superadmin always has access across all protected role endpoints
    if (req.user.role === 'superadmin') {
      return next()
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role(s): [${roles.join(', ')}]. Current role: ${req.user.role}`
      })
    }

    next()
  }
}

/**
 * Checks that the company admin has been approved by a superadmin.
 * Superadmin is always allowed.
 */
export const requireApprovedAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  if (req.user.role === 'superadmin') {
    return next()
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Recruiter or Superadmin permissions required' })
  }

  if (req.user.status === 'pending') {
    return res.status(403).json({
      error: 'Your company profile is pending approval by our administrators. You cannot post or modify jobs until approved.',
      status: 'pending'
    })
  }

  if (req.user.status === 'rejected') {
    return res.status(403).json({
      error: 'Your company account application has been rejected.',
      status: 'rejected'
    })
  }

  if (req.user.status === 'suspended') {
    return res.status(403).json({
      error: 'Your company account has been suspended.',
      status: 'suspended'
    })
  }

  if (req.user.status === 'approved') {
    return next()
  }

  return res.status(403).json({ error: 'Invalid account status', status: req.user.status })
}

/**
 * Optional Auth Middleware
 * Populates req.user if a valid token is passed; otherwise passes through
 */
export const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next()
  }

  // Delegate to verifyFirebaseToken if token is supplied
  return verifyFirebaseToken(req, res, (err) => {
    // If token error occurred in optional auth, ignore and proceed unauthenticated
    if (err) req.user = null
    next()
  })
}

