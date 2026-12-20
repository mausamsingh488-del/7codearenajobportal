import { wrap } from '../utils/response.js'
import { listTickets, createTicketRecord } from '../services/recruiterService.js'

// GET /api/tickets
export const getTickets = wrap(async (_req, res) => {
  return res.json(await listTickets())
})

// POST /api/tickets
export const createTicket = wrap(async (req, res) => {
  const created = await createTicketRecord(req.body || {})
  return res.status(201).json(created)
})
