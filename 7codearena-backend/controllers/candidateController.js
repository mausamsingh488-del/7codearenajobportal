import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import { listCandidates, getCandidateDetails, updateCandidateDetails } from '../services/recruiterService.js'

// GET /api/candidates?status=
export const getCandidates = wrap(async (req, res) => {
  const list = await listCandidates(req.query, req.user)
  return sendPaginatedOrArray(req, res, list, { itemKey: 'candidates' })
})

// GET /api/candidates/:id
export const getCandidateById = wrap(async (req, res) => {
  return res.json(await getCandidateDetails(req.params.id, req.user))
})

// PUT/PATCH /api/candidates/:id
export const updateCandidate = wrap(async (req, res) => {
  return res.json(await updateCandidateDetails(req.params.id, req.validatedBody || req.body || {}, req.user))
})
