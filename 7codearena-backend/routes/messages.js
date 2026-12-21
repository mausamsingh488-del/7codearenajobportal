import { Router } from 'express'
import { getMessages, createMessage } from '../controllers/messageController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { messageLimiter } from '../middlewares/rateLimiter.js'
import { validateBody } from '../validators/validate.js'
import { createMessageSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getMessages)
router.post('/', messageLimiter, userMiddleware, validateBody(createMessageSchema), createMessage)

export default router
