import { wrap } from '../utils/response.js'
import { getSavedJobIds, toggleSavedJobId } from '../services/seekerPortalService.js'

// GET /api/saved-jobs
export const getSavedJobs = wrap(async (req, res) => {
  return res.json(await getSavedJobIds(req.user))
})

// POST /api/saved-jobs/toggle
export const toggleSavedJob = wrap(async (req, res) => {
  const { jobId } = req.validatedBody || req.body || {}
  const saved = await toggleSavedJobId(jobId, req.user)
  return res.json({ saved })
})
