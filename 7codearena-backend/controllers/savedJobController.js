import { Setting } from '../models/index.js'
import { wrap, getSetting, setSetting } from '../utils/helpers.js'

// GET /api/saved-jobs
export const getSavedJobs = wrap(async (req, res) => {
  res.json(await getSetting(Setting, 'savedJobs', []))
})

// POST /api/saved-jobs/toggle
export const toggleSavedJob = wrap(async (req, res) => {
  const jobId = parseInt((req.body || {}).jobId, 10)
  let saved = await getSetting(Setting, 'savedJobs', [])
  saved = saved.includes(jobId) ? saved.filter(id => id !== jobId) : [...saved, jobId]
  await setSetting(Setting, 'savedJobs', saved)
  res.json({ saved })
})
