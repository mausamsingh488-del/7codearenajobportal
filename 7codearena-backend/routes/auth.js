import { Router } from 'express'
import { registerProfile, getMe, updateProfile } from '../controllers/authController.js'
import { verifyFirebaseToken } from '../middleware/auth.js'

const router = Router()

// Register profile after Firebase signup (can be called with bearer token)
router.post('/register-profile', verifyFirebaseToken, registerProfile)

// Get current authenticated user profile
router.get('/me', verifyFirebaseToken, getMe)

// Update user profile
router.patch('/profile', verifyFirebaseToken, updateProfile)

export default router

