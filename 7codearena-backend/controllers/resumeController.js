import { Resume } from '../models/index.js'
import { wrap, clean, cleanAll, OLDEST_FIRST } from '../utils/helpers.js'

// GET /api/resumes
export const getResumes = wrap(async (req, res) => {
  res.json(cleanAll(await Resume.find().sort(OLDEST_FIRST).lean()))
})

// POST /api/resumes
export const createResume = wrap(async (req, res) => {
  const body = req.body || {}
  const count = await Resume.countDocuments()
  const created = await Resume.create({
    id: count + 1,
    name: body.name || 'Uploaded_Resume.pdf',
    size: body.size || '220 KB',
    uploaded: 'Today',
    isDefault: count === 0
  })
  res.status(201).json(clean(created))
})
