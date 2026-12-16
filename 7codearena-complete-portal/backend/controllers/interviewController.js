import { Interview } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, stripId, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/interviews
export const getInterviews = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Interview.find().sort(NEWEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('interviews'))
})

// POST /api/interviews
export const createInterview = wrap(async (req, res) => {
  const body = req.body || {}
  const list = getLocalCollection('interviews')
  const newInt = {
    id: list.length + 1,
    candidateId: body.candidateId || 1,
    jobTitle: body.jobTitle || 'Software Engineer',
    company: body.company || '7CodeArena Partner',
    date: body.date || 'Tomorrow',
    time: body.time || '3:00 PM IST',
    round: body.round || 'Technical Round 1',
    mode: body.mode || 'Video',
    link: body.link || 'https://meet.google.com/new',
    status: 'Scheduled'
  }

  if (isConnected) {
    try {
      const created = await Interview.create(newInt)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('interviews', [newInt, ...list])
  res.status(201).json(newInt)
})

// PUT/PATCH /api/interviews/:id
export const updateInterview = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const body = stripId(req.body)

  if (isConnected) {
    try {
      const updated = await Interview.findOneAndUpdate({ id }, { $set: body }, { new: true, strict: false }).lean()
      if (updated) return res.json(clean(updated))
    } catch {}
  }

  const list = getLocalCollection('interviews')
  const idx = list.findIndex(i => i.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Interview not found' })
  list[idx] = { ...list[idx], ...body }
  saveLocalCollection('interviews', list)
  res.json(list[idx])
})
