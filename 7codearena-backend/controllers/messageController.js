import { wrap } from '../utils/response.js'
import { listDirectMessages, createDirectMessageRecord } from '../services/recruiterService.js'

// GET /api/messages
export const getMessages = wrap(async (req, res) => {
  return res.json(await listDirectMessages(req.query.candidateId))
})

// POST /api/messages
export const createMessage = wrap(async (req, res) => {
  const created = await createDirectMessageRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})
