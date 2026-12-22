import { wrap } from '../utils/response.js'
import {
  getCompanyProfile,
  updateCompanyProfile,
  uploadCompanyLogoRecord,
  submitCompanyVerification
} from '../services/recruiterService.js'

// GET /api/company
export const getCompany = wrap(async (req, res) => {
  return res.json(await getCompanyProfile(req.user))
})

// PUT /api/company
export const updateCompany = wrap(async (req, res) => {
  return res.json(await updateCompanyProfile(req.validatedBody || req.body || {}, req.user))
})

// POST /api/company/logo
export const uploadCompanyLogo = wrap(async (req, res) => {
  const file = req.files?.logo?.[0] || null
  const updated = await uploadCompanyLogoRecord(file, req.user)
  return res.json({ success: true, company: updated, logoUrl: updated?.logoUrl || '' })
})

// POST /api/company/verify
export const verifyCompany = wrap(async (req, res) => {
  return res.json(await submitCompanyVerification(req.validatedBody || req.body || {}, req.user))
})
