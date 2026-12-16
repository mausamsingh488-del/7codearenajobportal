import { Ticket } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/tickets
export const getTickets = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Ticket.find().sort(NEWEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('tickets'))
})

// POST /api/tickets
export const createTicket = wrap(async (req, res) => {
  const body = req.body || {}
  const list = getLocalCollection('tickets')
  const newTicket = {
    id: `TK-${200 + list.length + 1}`,
    subject: body.subject || 'Support Request',
    category: body.category || 'General',
    status: 'Open',
    date: 'Today',
    desc: body.desc || ''
  }

  if (isConnected) {
    try {
      const created = await Ticket.create(newTicket)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('tickets', [newTicket, ...list])
  res.status(201).json(newTicket)
})
