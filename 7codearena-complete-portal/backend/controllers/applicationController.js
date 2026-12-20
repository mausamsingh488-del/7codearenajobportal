import { wrap } from '../utils/response.js'
import {
  listLegacyApplications,
  submitJobApplication,
  updateApplicationRecord
} from '../services/jobApplicationService.js'

// GET /api/applications
export const getApplications = wrap(async (_req, res) => {
  return res.json(await listLegacyApplications())
})

// POST /api/applications
export const createApplication = wrap(async (req, res) => {
  const body = req.validatedBody || req.body || {}
  const created = await submitJobApplication({
    body,
    files: req.files || {},
    user: req.user,
    strictDuplicateCheck: false
  })
  return res.status(201).json(created)
})

// PUT/PATCH /api/applications/:id
export const updateApplication = wrap(async (req, res) => {
  const updated = await updateApplicationRecord(req.params.id, req.validatedBody || req.body || {})
  return res.json(updated)
})
