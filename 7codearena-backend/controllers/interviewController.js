import { Interview, Notification, Setting } from '../models/index.js'
import { wrap, clean, cleanAll, getSetting, stripId, NEWEST_FIRST } from '../utils/helpers.js'

// GET /api/interviews
export const getInterviews = wrap(async (req, res) => {
  res.json(cleanAll(await Interview.find().sort(NEWEST_FIRST).lean()))
})

// POST /api/interviews  (schedule)
export const createInterview = wrap(async (req, res) => {
  const body = req.body || {}
  const company = await getSetting(Setting, 'company', {})
  const count = await Interview.countDocuments()
  const created = await Interview.create({
    id: count + 1,
    time: body.time || '11:00 AM',
    date: body.date || 'Tomorrow',
    name: body.name || 'Aarav Mehta',
    role: body.role || 'Frontend Engineer',
    employer: body.employer || company.name || 'Northwind Labs',
    round: body.round || 'Round 1 · Video',
    mode: body.mode || 'Online',
    duration: body.duration || '45 min',
    status: 'Scheduled',
    details: body.details || 'Technical interview round.'
  })

  await Notification.create({
    id: Date.now(),
    title: `New interview scheduled: ${created.get('round')} with ${created.get('employer')} at ${created.get('time')}`,
    read: false,
    time: 'Just now'
  })
  res.status(201).json(clean(created))
})

// PUT/PATCH /api/interviews/:id
export const updateInterview = wrap(async (req, res) => {
  const updated = await Interview.findOneAndUpdate(
    { id: parseInt(req.params.id, 10) },
    { $set: stripId(req.body) },
    { new: true, strict: false }
  ).lean()
  if (!updated) return res.status(404).json({ error: 'Interview not found' })
  res.json(clean(updated))
})
