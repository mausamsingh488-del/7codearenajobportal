import { Router } from 'express'
import { registerProfile, getMe, updateProfile } from '../controllers/authController.js'
import { verifyAuthToken } from '../middlewares/authMiddleware.js'
import { registerProfileSchema, updateAuthProfileSchema } from '../validators/authValidator.js'
import { validateBody } from '../validators/validate.js'

const router = Router()

router.post('/register-profile', verifyAuthToken, validateBody(registerProfileSchema), registerProfile)
router.get('/me', verifyAuthToken, getMe)
router.patch('/profile', verifyAuthToken, validateBody(updateAuthProfileSchema), updateProfile)

export default router
