import { wrap } from '../utils/response.js'
import { getCandidateProfileSetting, updateCandidateProfileSetting } from '../services/recruiterService.js'

// GET /api/profile
export const getProfile = wrap(async (_req, res) => {
  return res.json(await getCandidateProfileSetting())
})

// PUT/POST /api/profile
export const updateProfile = wrap(async (req, res) => {
  return res.json(await updateCandidateProfileSetting(req.body || {}))
})
