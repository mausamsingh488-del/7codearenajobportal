import ENV, { getSessionCookieOptions } from '../config/env.js'
import { wrap } from '../utils/response.js'
import {
  registerUserProfile,
  buildCurrentUserPayload,
  updateCurrentUserProfile,
  logoutCurrentSession,
  requestVerificationResend,
  requestPasswordReset
} from '../services/authService.js'

// POST /api/auth/register-profile
export const registerProfile = wrap(async (req, res) => {
  const payload = req.validatedBody || req.body || {}
  const user = await registerUserProfile(payload, req.firebaseUser, req)
  return res.status(201).json({
    success: true,
    message: 'Profile registered successfully',
    user
  })
})

// GET /api/auth/me
export const getMe = wrap(async (req, res) => {
  const user = buildCurrentUserPayload(req.user, req.firebaseUser)
  return res.json({ success: true, user })
})

// PATCH /api/auth/profile
export const updateProfile = wrap(async (req, res) => {
  const updates = req.validatedBody || req.body || {}
  const user = await updateCurrentUserProfile(req.user, updates)
  return res.json({ success: true, message: 'Profile updated', user })
})

// POST /api/auth/logout
export const logout = wrap(async (req, res) => {
  const result = await logoutCurrentSession(req.user, req)
  res.clearCookie('token', getSessionCookieOptions(ENV.NODE_ENV === 'production'))
  return res.json(result)
})

// POST /api/auth/verification-resend
export const verificationResend = wrap(async (req, res) => {
  const result = await requestVerificationResend(req.user)
  return res.json(result)
})

// POST /api/auth/password-reset
export const passwordReset = wrap(async (req, res) => {
  const { email } = req.validatedBody || req.body || {}
  const result = await requestPasswordReset(email)
  return res.json(result)
})
