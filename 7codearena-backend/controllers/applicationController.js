import { Application, Job, Candidate, Notification, Setting } from '../models/index.js'
import { wrap, clean, cleanAll, getSetting, stripId, NEWEST_FIRST } from '../utils/helpers.js'

// GET /api/applications
export const getApplications = wrap(async (req, res) => {
  res.json(cleanAll(await Application.find().sort(NEWEST_FIRST).lean()))
})

// POST /api/applications  (apply to a job)
export const createApplication = wrap(async (req, res) => {
  const body = req.body || {}
  const jobId = parseInt(body.jobId, 10)
  const job = await Job.findOne({ id: jobId })
  if (!job) return res.status(404).json({ error: 'Job not found' })

  const count = await Application.countDocuments()
  const profile = await getSetting(Setting, 'profile', {})
  const newAppId = 'APP-' + (1001 + count)

  const created = await Application.create({
    id: newAppId,
    jobId: job.get('id'),
    candidateId: 1, // Default logged-in Job Seeker (Aarav Mehta)
    candidateName: profile?.name || 'Aarav Mehta',
    role: job.get('title'),
    company: job.get('company'),
    status: 'Applied',
    applied: 'Today',
    updated: 'Today',
    next: 'Wait for the employer to review',
    resume: body.resume || 'Aarav_Mehta_Resume.pdf',
    coverNote: body.coverNote || '',
    why: job.get('why') || 'Candidate application submitted'
  })

  // Increment job applicant count
  await Job.updateOne({ id: jobId }, { $inc: { apps: 1 } }, { strict: false })

  // Update candidate in recruiter's list
  await Candidate.updateOne({ id: 1 }, { $set: { status: 'New', role: job.get('title') } }, { strict: false })

  await Notification.create({
    id: Date.now(),
    title: `Application ${newAppId} submitted for ${job.get('title')} at ${job.get('company')}`,
    read: false,
    time: 'Just now'
  })

  res.status(201).json(clean(created))
})

// PUT/PATCH /api/applications/:id
export const updateApplication = wrap(async (req, res) => {
  const updated = await Application.findOneAndUpdate(
    { id: req.params.id },
    { $set: { ...stripId(req.body), updated: 'Today' } },
    { new: true, strict: false }
  ).lean()
  if (!updated) return res.status(404).json({ error: 'Application not found' })
  res.json(clean(updated))
})
