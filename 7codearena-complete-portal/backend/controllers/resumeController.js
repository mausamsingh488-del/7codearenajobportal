import { wrap } from '../utils/response.js'
import {
  listResumes,
  createResumeRecord,
  setDefaultResumeRecord,
  deleteResumeRecord
} from '../services/recruiterService.js'

// GET /api/resumes
export const getResumes = wrap(async (_req, res) => {
  return res.json(await listResumes())
})

// POST /api/resumes
export const createResume = wrap(async (req, res) => {
  const file = req.files?.resume?.[0] || null
  const created = await createResumeRecord(req.body || {}, file, req.user)
  return res.status(201).json(created)
})

// PATCH /api/resumes/:id/default
export const setDefaultResume = wrap(async (req, res) => {
  const updated = await setDefaultResumeRecord(req.params.id)
  return res.json(updated)
})

// DELETE /api/resumes/:id
export const deleteResume = wrap(async (req, res) => {
  const deleted = await deleteResumeRecord(req.params.id)
  return res.json({ success: true, deleted })
})
