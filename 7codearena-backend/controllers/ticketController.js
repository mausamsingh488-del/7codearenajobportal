import { Ticket } from '../models/index.js'
import { wrap, clean, cleanAll, NEWEST_FIRST } from '../utils/helpers.js'

// GET /api/tickets
export const getTickets = wrap(async (req, res) => {
  res.json(cleanAll(await Ticket.find().sort(NEWEST_FIRST).lean()))
})

// POST /api/tickets
export const createTicket = wrap(async (req, res) => {
  const body = req.body || {}
  const count = await Ticket.countDocuments()
  const created = await Ticket.create({
    id: 'TK-' + (200 + count + 1),
    category: body.category || 'General',
    subject: body.subject || 'Support Ticket',
    relatedId: body.relatedId || '—',
    details: body.details || '',
    status: 'In Progress'
  })
  res.status(201).json(clean(created))
})
