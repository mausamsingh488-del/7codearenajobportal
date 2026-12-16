import { Candidate, Application, Notification } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, stripId, OLDEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/candidates?status=
export const getCandidates = wrap(async (req, res) => {
  let list = []
  if (isConnected) {
    try {
      list = cleanAll(await Candidate.find().sort(OLDEST_FIRST).lean())
    } catch {
      list = getLocalCollection('candidates')
    }
  } else {
    list = getLocalCollection('candidates')
  }

  const { status } = req.query
  if (status && status !== 'All') {
    list = list.filter(c => String(c.status).toLowerCase() === String(status).toLowerCase())
  }
  res.json(list)
})

// GET /api/candidates/:id
export const getCandidateById = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (isConnected) {
    try {
      const cand = await Candidate.findOne({ id }).lean()
      if (cand) return res.json(clean(cand))
    } catch {}
  }

  const list = getLocalCollection('candidates')
  const cand = list.find(c => c.id === id)
  if (!cand) return res.status(404).json({ error: 'Candidate not found' })
  res.json(cand)
})

// PUT/PATCH /api/candidates/:id
export const updateCandidate = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const body = stripId(req.body)

  if (isConnected) {
    try {
      const updated = await Candidate.findOneAndUpdate({ id }, { $set: body }, { new: true, strict: false }).lean()
      if (updated) {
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
        return res.json(clean(updated))
      }
    } catch {}
  }

  const list = getLocalCollection('candidates')
  const idx = list.findIndex(c => c.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Candidate not found' })
  list[idx] = { ...list[idx], ...body }
  saveLocalCollection('candidates', list)
  res.json(list[idx])
})
