import { Router } from 'express'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import { adminOnlyMiddleware } from '../middlewares/adminMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createFaqSchema, updateFaqSchema } from '../validators/portalValidator.js'
import { getFaqs, createFaq, updateFaq, deleteFaq } from '../controllers/platformExtrasController.js'

const router = Router()

router.get('/', optionalAuth, getFaqs)
router.post('/', adminOnlyMiddleware, validateBody(createFaqSchema), createFaq)
router.patch('/:id(\\d+)', adminOnlyMiddleware, validateBody(updateFaqSchema), updateFaq)
router.delete('/:id(\\d+)', adminOnlyMiddleware, deleteFaq)

export default router
