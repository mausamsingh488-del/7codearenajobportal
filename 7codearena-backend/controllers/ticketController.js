import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import { listTickets, createTicketRecord } from '../services/recruiterService.js'

// GET /api/tickets
export const getTickets = wrap(async (req, res) => {
  const list = await listTickets(req.user)
  return sendPaginatedOrArray(req, res, list, { itemKey: 'tickets' })
})

// POST /api/tickets
export const createTicket = wrap(async (req, res) => {
  const created = await createTicketRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})
