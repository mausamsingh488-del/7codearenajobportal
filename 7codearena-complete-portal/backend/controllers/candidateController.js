import { wrap } from '../utils/response.js'
import { listCandidates, getCandidateDetails, updateCandidateDetails } from '../services/recruiterService.js'

// GET /api/candidates?status=
export const getCandidates = wrap(async (req, res) => {
  return res.json(await listCandidates(req.query))
})

// GET /api/candidates/:id
export const getCandidateById = wrap(async (req, res) => {
  return res.json(await getCandidateDetails(req.params.id))
})

// PUT/PATCH /api/candidates/:id
export const updateCandidate = wrap(async (req, res) => {
  return res.json(await updateCandidateDetails(req.params.id, req.body || {}))
})
