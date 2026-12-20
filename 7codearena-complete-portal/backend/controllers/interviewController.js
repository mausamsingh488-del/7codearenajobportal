import { wrap } from '../utils/response.js'
import {
  listInterviews,
  createInterviewRecord,
  updateInterviewRecord,
  respondToInterviewRecord
} from '../services/recruiterService.js'

// GET /api/interviews
export const getInterviews = wrap(async (_req, res) => {
  return res.json(await listInterviews())
})

// POST /api/interviews
export const createInterview = wrap(async (req, res) => {
  const created = await createInterviewRecord(req.validatedBody || req.body || {})
  return res.status(201).json(created)
})

// PUT/PATCH /api/interviews/:id
export const updateInterview = wrap(async (req, res) => {
  return res.json(await updateInterviewRecord(req.params.id, req.body || {}))
})

// PATCH /api/interviews/:id/respond
export const respondInterview = wrap(async (req, res) => {
  return res.json(await respondToInterviewRecord(req.params.id, req.body || {}))
})
