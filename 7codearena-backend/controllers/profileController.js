import { wrap } from '../utils/response.js'
import { getCandidateProfileSetting, updateCandidateProfileSetting } from '../services/recruiterService.js'

// GET /api/profile
export const getProfile = wrap(async (req, res) => {
  return res.json(await getCandidateProfileSetting(req.user))
})

// PUT/POST /api/profile
export const updateProfile = wrap(async (req, res) => {
  return res.json(await updateCandidateProfileSetting(req.validatedBody || req.body || {}, req.user))
})
