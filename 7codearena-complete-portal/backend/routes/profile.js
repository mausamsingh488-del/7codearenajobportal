import { Router } from 'express'
import { getProfile, updateProfile } from '../controllers/profileController.js'

const router = Router()

router.get('/', getProfile)
router.put('/', updateProfile)
router.post('/', updateProfile)

export default router
