import { Candidate, Application, Notification } from '../models/index.js'
import { wrap, clean, cleanAll, stripId, OLDEST_FIRST } from '../utils/helpers.js'

// GET /api/candidates?status=
export const getCandidates = wrap(async (req, res) => {
  let list = cleanAll(await Candidate.find().sort(OLDEST_FIRST).lean())
  const { status } = req.query
  if (status && status !== 'All') {
    list = list.filter(c => String(c.status).toLowerCase() === String(status).toLowerCase())
  }
  res.json(list)
})

// GET /api/candidates/:id
export const getCandidateById = wrap(async (req, res) => {
  const cand = await Candidate.findOne({ id: parseInt(req.params.id, 10) }).lean()
  if (!cand) return res.status(404).json({ error: 'Candidate not found' })
  res.json(clean(cand))
})

// PUT/PATCH /api/candidates/:id  (recruiter pipeline update, syncs linked applications)
export const updateCandidate = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const body = stripId(req.body)
  const updated = await Candidate.findOneAndUpdate({ id }, { $set: body }, { new: true, strict: false }).lean()
  if (!updated) return res.status(404).json({ error: 'Candidate not found' })

  const newStatus = body.status === 'Shortlisted' ? 'Shortlisted'
    : body.status === 'Rejected' ? 'Rejected'
    : body.status === 'Under review' ? 'Under Review'
    : null

  const set = { updated: 'Today' }
  if (newStatus) set.status = newStatus
  await Application.updateMany(
    { $or: [{ candidateId: id }, { candidateName: updated.name }] },
    { $set: set },
    { strict: false }
  )

  if (body.status) {
    await Notification.create({
      id: Date.now(),
      title: `Your status was updated to "${body.status}" by employer`,
      read: false,
      time: 'Just now'
    })
  }
  res.json(clean(updated))
})
