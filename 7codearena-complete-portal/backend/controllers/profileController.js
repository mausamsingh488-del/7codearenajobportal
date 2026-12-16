import { Setting, Candidate } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, getSetting, setSetting, stripId, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

function toSlug(name = 'candidate') {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'candidate'
}

// GET /api/profile
export const getProfile = wrap(async (req, res) => {
  const profile = await getSetting(Setting, 'profile', {})
  if (profile && !profile.publicSlug && profile.name) {
    profile.publicSlug = toSlug(profile.name)
  }
  res.json(profile)
})

// PUT/POST /api/profile
export const updateProfile = wrap(async (req, res) => {
  const body = stripId(req.body)
  const current = await getSetting(Setting, 'profile', {})
  const mergedName = body.name || current.name || 'Aarav Mehta'
  const publicSlug = body.publicSlug ? toSlug(body.publicSlug) : (current.publicSlug || toSlug(mergedName))

  const profile = await setSetting(Setting, 'profile', {
    ...current,
    ...body,
    publicSlug
  })

  // Sync candidate 1 with profile updates (MongoDB + local fallback)
  const set = {}
  if (body.name) set.name = body.name
  if (body.headline) set.role = body.headline
  if (body.education?.cgpa) set.cgpa = parseFloat(body.education.cgpa)
  if (body.education?.college) set.college = body.education.college
  if (Array.isArray(body.skills)) set.skills = body.skills
  if (body.links) set.links = body.links
  if (body.projects) set.projects = body.projects
  if (body.experience) set.experienceList = body.experience

  if (Object.keys(set).length) {
    if (isConnected) {
      try {
        await Candidate.updateOne({ id: 1 }, { $set: set }, { strict: false })
      } catch {}
    }
    const cands = getLocalCollection('candidates')
    const idx = cands.findIndex(c => c.id === 1)
    if (idx >= 0) {
      cands[idx] = { ...cands[idx], ...set }
      saveLocalCollection('candidates', cands)
    }
  }

  res.json(profile)
})
