import { Setting } from '../models/index.js'
import { wrap, getSetting, setSetting } from '../utils/helpers.js'

// GET /api/saved-jobs
export const getSavedJobs = wrap(async (req, res) => {
  const key = req.user?.uid ? `savedJobs_${req.user.uid}` : 'savedJobs'
  res.json(await getSetting(Setting, key, []))
})

// POST /api/saved-jobs/toggle
export const toggleSavedJob = wrap(async (req, res) => {
  const key = req.user?.uid ? `savedJobs_${req.user.uid}` : 'savedJobs'
  const jobId = parseInt((req.body || {}).jobId, 10)
  let saved = await getSetting(Setting, key, [])
  saved = saved.includes(jobId) ? saved.filter(id => id !== jobId) : [...saved, jobId]
  await setSetting(Setting, key, saved)
  res.json({ saved })
})
