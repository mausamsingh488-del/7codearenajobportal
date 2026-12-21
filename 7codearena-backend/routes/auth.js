import { Router } from 'express'
import { registerProfile, getMe, updateProfile } from '../controllers/authController.js'
import { getPreferences, updatePreferences } from '../controllers/platformExtrasController.js'
import { verifyAuthToken } from '../middlewares/authMiddleware.js'
import { authWriteLimiter } from '../middlewares/rateLimiter.js'
import { registerProfileSchema, updateAuthProfileSchema } from '../validators/authValidator.js'
import { updatePreferencesSchema } from '../validators/portalValidator.js'
import { validateBody } from '../validators/validate.js'

const router = Router()

router.post('/register-profile', authWriteLimiter, verifyAuthToken, validateBody(registerProfileSchema), registerProfile)
router.get('/me', verifyAuthToken, getMe)
router.patch('/profile', verifyAuthToken, validateBody(updateAuthProfileSchema), updateProfile)
router.get('/preferences', verifyAuthToken, getPreferences)
router.patch('/preferences', verifyAuthToken, validateBody(updatePreferencesSchema), updatePreferences)

export default router
