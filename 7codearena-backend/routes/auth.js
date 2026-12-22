import { Router } from 'express'
import {
  registerProfile,
  getMe,
  updateProfile,
  logout,
  verificationResend,
  passwordReset
} from '../controllers/authController.js'
import { getPreferences, updatePreferences } from '../controllers/platformExtrasController.js'
import { verifyAuthToken } from '../middlewares/authMiddleware.js'
import {
  authWriteLimiter,
  passwordResetLimiter,
  verificationResendLimiter
} from '../middlewares/rateLimiter.js'
import {
  passwordResetRequestSchema,
  registerProfileSchema,
  updateAuthProfileSchema
} from '../validators/authValidator.js'
import { updatePreferencesSchema } from '../validators/portalValidator.js'
import { validateBody } from '../validators/validate.js'

const router = Router()

router.post('/register-profile', authWriteLimiter, verifyAuthToken, validateBody(registerProfileSchema), registerProfile)
router.post('/logout', verifyAuthToken, logout)
router.post('/verification-resend', verificationResendLimiter, verifyAuthToken, verificationResend)
router.post('/password-reset', passwordResetLimiter, validateBody(passwordResetRequestSchema), passwordReset)
router.get('/me', verifyAuthToken, getMe)
router.patch('/profile', verifyAuthToken, validateBody(updateAuthProfileSchema), updateProfile)
router.get('/preferences', verifyAuthToken, getPreferences)
router.patch('/preferences', verifyAuthToken, validateBody(updatePreferencesSchema), updatePreferences)

export default router
