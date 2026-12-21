import { Router } from 'express'
import { getTickets, createTicket } from '../controllers/ticketController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { ticketLimiter } from '../middlewares/rateLimiter.js'
import { validateBody } from '../validators/validate.js'
import { createTicketSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getTickets)
router.post('/', ticketLimiter, userMiddleware, validateBody(createTicketSchema), createTicket)

export default router
