import { Router } from 'express'
import { getProfile, updateProfile } from '../controllers/profileController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { updateProfileSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getProfile)
router.put('/', userMiddleware, validateBody(updateProfileSchema), updateProfile)
router.post('/', userMiddleware, validateBody(updateProfileSchema), updateProfile)

export default router
