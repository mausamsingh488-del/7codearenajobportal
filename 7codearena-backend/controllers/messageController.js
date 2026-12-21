import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import { listDirectMessages, createDirectMessageRecord } from '../services/recruiterService.js'

// GET /api/messages
export const getMessages = wrap(async (req, res) => {
  const list = await listDirectMessages(req.query, req.user)
  return sendPaginatedOrArray(req, res, list, { itemKey: 'messages' })
})

// POST /api/messages
export const createMessage = wrap(async (req, res) => {
  const created = await createDirectMessageRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})
