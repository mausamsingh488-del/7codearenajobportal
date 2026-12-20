import { Router } from 'express'
import { getMessages, createMessage } from '../controllers/messageController.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createMessageSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', optionalAuth, getMessages)
router.post('/', optionalAuth, validateBody(createMessageSchema), createMessage)

export default router
