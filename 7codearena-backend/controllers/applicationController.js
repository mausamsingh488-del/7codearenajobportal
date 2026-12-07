import { Application, Job, Candidate, Notification, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, getSetting, stripId, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/applications
export const getApplications = wrap(async (req, res) => {
  let list = []
  if (isConnected) {
    try {
      list = cleanAll(await Application.find().sort(NEWEST_FIRST).lean())
    } catch {
      list = getLocalCollection('applications')
    }
  } else {
    list = getLocalCollection('applications')
  }
  res.json(list)
})

// POST /api/applications  (apply to a job)
export const createApplication = wrap(async (req, res) => {
  const body = req.body || {}
  const jobId = parseInt(body.jobId, 10)

  let job = null
  if (isConnected) {
    try {
      job = await Job.findOne({ id: jobId }).lean()
    } catch {}
  }
  if (!job) {
    const jobs = getLocalCollection('jobs')
    job = jobs.find(j => j.id === jobId)
  }
  if (!job) return res.status(404).json({ error: 'Job not found' })

  const applications = getLocalCollection('applications')
  const newAppId = 'APP-' + (1001 + applications.length)

  const newApp = {
    id: newAppId,
    jobId: job.id,
    candidateId: req.user?.uid || 1,
    candidateName: req.user?.name || 'Aarav Mehta',
    candidateEmail: req.user?.email || 'aarav@example.com',
    role: job.title,
    company: job.company,
    status: 'Applied',
    applied: 'Today',
    updated: 'Today',
    next: 'Wait for the employer to review',
    resume: body.resume || 'Aarav_Mehta_Resume.pdf',
    coverNote: body.coverNote || '',
    why: job.why || 'Candidate application submitted'
  }

  if (isConnected) {
    try {
      await Application.create(newApp)
      await Job.updateOne({ id: jobId }, { $inc: { apps: 1 } }, { strict: false })
      await Candidate.updateOne({ id: 1 }, { $set: { status: 'New', role: job.title } }, { strict: false })
      await Notification.create({
        id: Date.now(),
        title: `Application ${newAppId} submitted for ${job.title} at ${job.company}`,
        read: false,
        time: 'Just now'
      })
      return res.status(201).json(clean(newApp))
    } catch {}
  }

  saveLocalCollection('applications', [newApp, ...applications])
  res.status(201).json(newApp)
})

// PUT/PATCH /api/applications/:id
export const updateApplication = wrap(async (req, res) => {
  const id = req.params.id
  const body = stripId(req.body)

  if (isConnected) {
    try {
      const updated = await Application.findOneAndUpdate(
        { id },
        { $set: { ...body, updated: 'Today' } },
        { new: true, strict: false }
      ).lean()
      if (updated) return res.json(clean(updated))
    } catch {}
  }

  const list = getLocalCollection('applications')
  const idx = list.findIndex(a => a.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Application not found' })
  list[idx] = { ...list[idx], ...body, updated: 'Today' }
  saveLocalCollection('applications', list)
  res.json(list[idx])
})
