import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import {
  listLegacyApplications,
  submitJobApplication,
  updateApplicationRecord
} from '../services/jobApplicationService.js'

// GET /api/applications
export const getApplications = wrap(async (req, res) => {
  const list = await listLegacyApplications(req.user)
  return sendPaginatedOrArray(req, res, list, { itemKey: 'applications' })
})

// POST /api/applications
export const createApplication = wrap(async (req, res) => {
  const body = req.validatedBody || req.body || {}
  const created = await submitJobApplication({
    body,
    files: req.files || {},
    user: req.user,
    strictDuplicateCheck: true
  })
  return res.status(201).json(created)
})

// PUT/PATCH /api/applications/:id
export const updateApplication = wrap(async (req, res) => {
  const updated = await updateApplicationRecord(req.params.id, req.validatedBody || req.body || {}, req.user)
  return res.json(updated)
})
