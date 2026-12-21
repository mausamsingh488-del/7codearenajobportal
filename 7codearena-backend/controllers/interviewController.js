import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import {
  listInterviews,
  createInterviewRecord,
  updateInterviewRecord,
  respondToInterviewRecord
} from '../services/recruiterService.js'

// GET /api/interviews
export const getInterviews = wrap(async (req, res) => {
  const list = await listInterviews(req.user, req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'interviews' })
})

// POST /api/interviews
export const createInterview = wrap(async (req, res) => {
  const created = await createInterviewRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})

// PUT/PATCH /api/interviews/:id
export const updateInterview = wrap(async (req, res) => {
  return res.json(await updateInterviewRecord(req.params.id, req.validatedBody || req.body || {}, req.user))
})

// PATCH /api/interviews/:id/respond
export const respondInterview = wrap(async (req, res) => {
  return res.json(await respondToInterviewRecord(req.params.id, req.validatedBody || req.body || {}, req.user))
})
