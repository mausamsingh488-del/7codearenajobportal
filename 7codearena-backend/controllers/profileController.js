import { Setting, Candidate } from '../models/index.js'
import { wrap, getSetting, setSetting, stripId } from '../utils/helpers.js'

// GET /api/profile
export const getProfile = wrap(async (req, res) => {
  res.json(await getSetting(Setting, 'profile', {}))
})

// PUT/POST /api/profile
export const updateProfile = wrap(async (req, res) => {
  const body = stripId(req.body)
  const current = await getSetting(Setting, 'profile', {})
  const profile = await setSetting(Setting, 'profile', { ...current, ...body })

  // Sync candidate 1 with profile updates
  const set = {}
  if (body.name) set.name = body.name
  if (body.headline) set.role = body.headline
  if (body.education?.cgpa) set.cgpa = parseFloat(body.education.cgpa)
  if (body.education?.college) set.college = body.education.college
  if (Object.keys(set).length) await Candidate.updateOne({ id: 1 }, { $set: set }, { strict: false })

  res.json(profile)
})
