import { wrap } from '../utils/response.js'
import {
  getCompanyProfile,
  updateCompanyProfile,
  submitCompanyVerification
} from '../services/recruiterService.js'

// GET /api/company
export const getCompany = wrap(async (req, res) => {
  return res.json(await getCompanyProfile(req.user))
})

// PUT /api/company
export const updateCompany = wrap(async (req, res) => {
  return res.json(await updateCompanyProfile(req.body || {}, req.user))
})

// POST /api/company/verify
export const verifyCompany = wrap(async (req, res) => {
  return res.json(await submitCompanyVerification(req.body || {}, req.user))
})
