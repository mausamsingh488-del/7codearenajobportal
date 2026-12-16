import { Resume } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, OLDEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/resumes
export const getResumes = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Resume.find().sort(OLDEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('resumes'))
})

// POST /api/resumes
export const createResume = wrap(async (req, res) => {
  const body = req.body || {}
  const list = getLocalCollection('resumes')
  const newResume = {
    id: list.length + 1,
    name: body.name || 'Resume_v1.pdf',
    size: body.size || '1.2 MB',
    uploaded: 'Today',
    status: 'Verified'
  }

  if (isConnected) {
    try {
      const created = await Resume.create(newResume)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('resumes', [...list, newResume])
  res.status(201).json(newResume)
})
