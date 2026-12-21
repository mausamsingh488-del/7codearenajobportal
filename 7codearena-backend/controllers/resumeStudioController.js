import { wrap } from '../utils/response.js'
import {
  loadResumeProfiles,
  createResumeProfileRecord,
  updateResumeProfileRecord,
  deleteResumeProfileRecord,
  synthesizeResumeContent,
  analyzeAtsAgainstJob,
  getPublicDeveloperProfile
} from '../services/resumeStudioService.js'

// GET /api/resume-profiles
export const getResumeProfiles = wrap(async (req, res) => {
  return res.json(await loadResumeProfiles(req.user?.uid))
})

// POST /api/resume-profiles
export const createResumeProfile = wrap(async (req, res) => {
  const created = await createResumeProfileRecord(req.body || {}, req.user)
  return res.status(201).json(created)
})

// PUT /api/resume-profiles/:id
export const updateResumeProfile = wrap(async (req, res) => {
  return res.json(await updateResumeProfileRecord(req.params.id, req.body || {}, req.user))
})

// DELETE /api/resume-profiles/:id
export const deleteResumeProfile = wrap(async (req, res) => {
  return res.json(await deleteResumeProfileRecord(req.params.id, req.user))
})

// POST /api/resume-profiles/ai-generate
export const aiGenerateResumeContent = wrap(async (req, res) => {
  return res.json(await synthesizeResumeContent(req.body || {}))
})

// POST /api/ats/analyze
export const analyzeAtsResume = wrap(async (req, res) => {
  return res.json(await analyzeAtsAgainstJob(req.body || {}, req.user))
})

// GET /api/public-profile/:slug
export const getPublicProfile = wrap(async (req, res) => {
  return res.json(await getPublicDeveloperProfile(req.params.slug, req.user?.uid || null))
})
