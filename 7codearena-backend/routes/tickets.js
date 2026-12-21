import { Router } from 'express'
import { getTickets, createTicket } from '../controllers/ticketController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createTicketSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getTickets)
router.post('/', userMiddleware, validateBody(createTicketSchema), createTicket)

export default router
