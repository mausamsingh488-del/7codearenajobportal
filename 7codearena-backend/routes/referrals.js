import { Router } from 'express'
import userMiddleware from '../middlewares/userMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createReferralSchema } from '../validators/portalValidator.js'
import { getReferrals, createReferral, deleteReferral } from '../controllers/platformExtrasController.js'

const router = Router()

router.get('/', userMiddleware, getReferrals)
router.post('/', userMiddleware, validateBody(createReferralSchema), createReferral)
router.delete('/:id(\\d+)', userMiddleware, deleteReferral)

export default router
