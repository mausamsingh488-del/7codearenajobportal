import mongoose from 'mongoose'
import { Application, Job, Candidate, Notification } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'
import { consumeEligibilityCode } from './jobEligibilityCodeController.js'

const VALID_STATUSES = [
  'Applied',
  'Under Review',
  'Screening',
  'Shortlisted',
  'Assessment',
  'Interview',
  'Interview Scheduled',
  'Selected',
  'Hired',
  'Rejected',
  'Withdrawn'
]

const STATUS_NEXT_STEP = {
  Applied: 'Wait for the employer to review',
  'Under Review': 'Application is being reviewed by the hiring team',
  Screening: 'Initial profile screening in progress',
  Shortlisted: 'You have been shortlisted for the next round',
  Assessment: 'Check Assessments for upcoming technical test',
  Interview: 'Prepare for your upcoming interview round',
  'Interview Scheduled': 'Prepare for your scheduled interview',
  Selected: 'Offer details will be shared shortly',
  Hired: 'Welcome aboard! Onboarding details will follow',
  Rejected: 'Position filled or moved forward with other candidates',
  Withdrawn: 'Withdrawn by candidate'
}

function normalizeJobId(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const num = Number(raw)
  return Number.isFinite(num) && String(num) === String(raw).trim() ? num : String(raw).trim()
}

function sameId(a, b) {
  return String(a ?? '').trim() === String(b ?? '').trim()
}

function isOwner(application, user) {
  if (!application || !user) return false
  if (user.role === 'superadmin' || user.role === 'super_admin') return true
  const uid = user._id || user.uid
  if (application.userId && uid && sameId(application.userId, uid)) return true
  if (application.applicant && uid && sameId(application.applicant, uid)) return true
  if (application.candidateId && uid && sameId(application.candidateId, uid)) return true
  const userEmail = (user.email || user.emailId || '').toLowerCase()
  const appEmail = (application.candidateEmail || application.email || '').toLowerCase()
  if (appEmail && userEmail && appEmail === userEmail) return true
  return false
}

function buildAppFilter(applicationId) {
  if (mongoose.Types.ObjectId.isValid(applicationId)) {
    return { $or: [{ id: applicationId }, { _id: applicationId }] }
  }
  return { id: applicationId }
}

async function findJobByAnyId(rawJobId) {
  const normalized = normalizeJobId(rawJobId)
  if (normalized === null) return null

  if (isConnected) {
    try {
      const candidates = typeof normalized === 'number' ? [normalized, String(normalized)] : [normalized]
      const or = [{ id: { $in: candidates } }]
      if (mongoose.Types.ObjectId.isValid(String(normalized))) {
        or.push({ _id: String(normalized) })
      }
      const doc = await Job.findOne({ $or: or }).lean()
      if (doc) return clean(doc)
    } catch {}
  }

  const localJobs = getLocalCollection('jobs')
  return localJobs.find((j) => sameId(j.id, normalized) || sameId(j._id, normalized)) || null
}

async function findUserApplicationForJob(jobId, user) {
  const userKeys = [user?.uid, user?._id].filter(Boolean).map(String)
  const email = (user?.email || user?.emailId || '').toLowerCase()

  if (isConnected) {
    try {
      const jobMatches = typeof jobId === 'number' ? [jobId, String(jobId)] : [String(jobId)]
      const orUser = []
      if (userKeys.length) {
        orUser.push(
          { userId: { $in: userKeys } },
          { applicant: { $in: userKeys } },
          { candidateId: { $in: userKeys } }
        )
      }
      if (email) {
        orUser.push({ candidateEmail: email }, { email })
      }
      if (orUser.length) {
        const doc = await Application.findOne({
          $or: [{ jobId: { $in: jobMatches } }, { job: { $in: jobMatches } }],
          status: { $ne: 'Withdrawn' },
          $and: [{ $or: orUser }]
        }).lean()
        if (doc) return clean(doc)
      }
    } catch {}
  }

  const localApps = getLocalCollection('applications')
  return (
    localApps.find(
      (a) => (sameId(a.jobId, jobId) || sameId(a.job, jobId)) && a.status !== 'Withdrawn' && isOwner(a, user)
    ) || null
  )
}

async function adjustJobAppCount(jobId, delta) {
  const numId = normalizeJobId(jobId)
  if (numId === null) return

  if (isConnected) {
    try {
      const filter = mongoose.Types.ObjectId.isValid(String(numId))
        ? { $or: [{ _id: String(numId) }, { id: numId }] }
        : { id: numId }
      const jobDoc = await Job.findOne(filter).lean()
      if (jobDoc) {
        const nextCount = Math.max(0, (Number(jobDoc.apps ?? jobDoc.totalApplications) || 0) + delta)
        await Job.updateOne(
          filter,
          { $set: { apps: nextCount, totalApplications: nextCount } },
          { strict: false }
        )
      }
    } catch {}
  }

  const jobs = getLocalCollection('jobs')
  const idx = jobs.findIndex((j) => sameId(j.id, numId) || sameId(j._id, numId))
  if (idx !== -1) {
    const nextCount = Math.max(0, (Number(jobs[idx].apps ?? jobs[idx].totalApplications) || 0) + delta)
    jobs[idx].apps = nextCount
    jobs[idx].totalApplications = nextCount
    saveLocalCollection('jobs', jobs)
  }
}

// POST /job/application/apply
export const applyForJob = wrap(async (req, res) => {
  const body = req.body || {}
  const rawJobId = body.jobId || body.job
  const jobId = normalizeJobId(rawJobId)
  if (jobId === null) {
    return res.status(400).json({ success: false, message: 'Valid jobId is required.' })
  }

  const job = await findJobByAnyId(jobId)
  if (!job) {
    return res.status(404).json({ success: false, message: 'Job not found.' })
  }
  const isClosed = job.isActive === false || ['closed', 'expired'].includes((job.status || '').toLowerCase())
  if (isClosed) {
    return res.status(400).json({ success: false, message: 'This job is no longer accepting applications.' })
  }

  const existing = await findUserApplicationForJob(job.id ?? job._id, req.user)
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'You have already applied for this job.',
      error: 'You have already applied for this job.',
      application: existing
    })
  }

  // Validate 7CodeArena academic / Aadhaar fields when supplied
  const aadhaarClean = String(body.aadhaarNumber || '').trim()
  if (aadhaarClean && !/^\d{12}$/.test(aadhaarClean)) {
    return res.status(400).json({
      success: false,
      message: 'Aadhaar number must contain exactly 12 digits.'
    })
  }
  if (body.cgpa !== undefined && body.cgpa !== '') {
    const cgpaVal = Number(body.cgpa)
    if (Number.isNaN(cgpaVal) || cgpaVal < 0 || cgpaVal > 10) {
      return res.status(400).json({
        success: false,
        message: 'CGPA must be between 0 and 10.'
      })
    }
  }
  if (body.graduationYear !== undefined && body.graduationYear !== '') {
    const gyVal = Number(body.graduationYear)
    if (Number.isNaN(gyVal) || gyVal < 2000 || gyVal > 2100) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid graduation year.'
      })
    }
  }

  // Optional 7CodeArena Eligibility Code verification & consumption
  let eligibilityCodeUsed = false
  let eligibilityBypassed = false
  const suppliedCode = String(body.eligibilityCode || '').trim().toUpperCase()
  if (suppliedCode) {
    const codeResult = await consumeEligibilityCode({
      jobId: job.id ?? job._id,
      code: suppliedCode,
      userId: req.user?.uid || req.user?._id
    })
    if (!codeResult.valid) {
      return res.status(400).json({
        success: false,
        message: codeResult.message,
        error: codeResult.message
      })
    }
    eligibilityCodeUsed = true
    eligibilityBypassed = true
  }

  const uploadedResume = req.files?.resume?.[0] || (req.file?.fieldname === 'resume' ? req.file : null)
  const uploadedPhoto = req.files?.currentPhoto?.[0] || (req.file?.fieldname === 'currentPhoto' ? req.file : null)

  const resumeName = uploadedResume?.originalname || body.resume || body.resumeName || 'Master_Resume.pdf'
  const resumeUrl = uploadedResume ? `/uploads/applications/${uploadedResume.filename}` : (body.resumeUrl || '')
  const currentPhotoName = uploadedPhoto?.originalname || body.currentPhoto || ''
  const currentPhotoUrl = uploadedPhoto ? `/uploads/applications/${uploadedPhoto.filename}` : (body.currentPhotoUrl || '')

  const localApps = getLocalCollection('applications')
  let maxNum = 1000
  for (const appItem of localApps) {
    const match = String(appItem.id || '').match(/(\d+)$/)
    if (match) maxNum = Math.max(maxNum, Number(match[1]))
  }
  if (isConnected) {
    try {
      const count = await Application.estimatedDocumentCount()
      maxNum = Math.max(maxNum, 1000 + count)
    } catch {}
  }

  const newAppId = `APP-${maxNum + 1}`
  const applicantUid = req.user?.uid || req.user?._id || null
  const fullName = (body.fullName || body.candidateName || req.user?.name || req.user?.username || '7CodeArena Candidate').trim()
  const email = (body.email || body.candidateEmail || req.user?.email || req.user?.emailId || '').toLowerCase().trim()

  const newApp = {
    id: newAppId,
    userId: applicantUid,
    applicant: applicantUid,
    job: job._id || job.id,
    jobId: job.id ?? job._id,
    candidateId: applicantUid || 1,
    fullName,
    candidateName: fullName,
    email,
    candidateEmail: email,
    phone: (body.phone || '').trim(),
    dateOfBirth: body.dateOfBirth || null,
    currentLocation: (body.currentLocation || '').trim(),
    aadhaarNumber: (body.aadhaarNumber || '').trim(),
    isAppearingStudent: body.isAppearingStudent === 'yes' ? 'yes' : 'no',
    college: (body.college || '').trim(),
    course: (body.course || '').trim(),
    branch: (body.branch || '').trim(),
    graduationYear: body.graduationYear ? Number(body.graduationYear) : null,
    cgpa: body.cgpa !== undefined && body.cgpa !== '' ? Number(body.cgpa) : null,
    role: job.title,
    company: job.company,
    status: 'Applied',
    applied: 'Today',
    updated: 'Today',
    next: STATUS_NEXT_STEP.Applied,
    resume: resumeName,
    resumeUrl,
    resumeFile: { public_id: uploadedResume?.filename || '', url: resumeUrl },
    currentPhoto: currentPhotoName,
    currentPhotoUrl,
    currentPhotoFile: { public_id: uploadedPhoto?.filename || '', url: currentPhotoUrl },
    github: (body.github || '').trim(),
    linkedin: (body.linkedin || '').trim(),
    portfolio: (body.portfolio || '').trim(),
    coverLetter: (body.coverLetter || body.coverNote || body.answer || '').trim(),
    coverNote: (body.coverNote || body.coverLetter || body.answer || '').trim(),
    eligibilityCode: suppliedCode,
    eligibilityCodeUsed,
    eligibilityBypassed,
    instagramUsername: (body.instagramUsername || '').trim(),
    socialLinkedin: (body.socialLinkedin || '').trim(),
    joinedWhatsappChannel: body.joinedWhatsappChannel === true || body.joinedWhatsappChannel === 'true',
    adminNotes: '',
    rejectionReason: '',
    interviewDate: null,
    appliedAt: new Date(),
    why: job.why || 'Candidate application submitted'
  }

  if (isConnected) {
    try {
      const created = clean(await Application.create(newApp))
      await adjustJobAppCount(job.id ?? job._id, 1)
      await Candidate.updateOne(
        { $or: [{ email }, { id: 1 }] },
        { $set: { status: 'New', role: job.title } },
        { strict: false }
      ).catch(() => {})
      await Notification.create({
        id: Date.now(),
        title: `Application ${newAppId} submitted for ${job.title} at ${job.company}`,
        read: false,
        time: 'Just now'
      }).catch(() => {})
      return res.status(201).json({
        success: true,
        message: 'Job application submitted successfully.',
        application: created,
        ...created
      })
    } catch (err) {
      console.error('Mongo applyForJob warning:', err.message)
    }
  }

  saveLocalCollection('applications', [newApp, ...localApps])
  await adjustJobAppCount(job.id ?? job._id, 1)
  return res.status(201).json({
    success: true,
    message: 'Job application submitted successfully.',
    application: newApp,
    ...newApp
  })
})

// GET /job/application/applied
export const getAppliedJobs = wrap(async (req, res) => {
  const uid = req.user?.uid || req.user?._id
  const email = (req.user?.email || req.user?.emailId || '').toLowerCase()
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  const statusFilter = (req.query.status || '').trim()

  let list = []
  if (isConnected) {
    try {
      const or = []
      if (uid) or.push({ userId: uid }, { applicant: uid }, { candidateId: uid })
      if (email) or.push({ candidateEmail: email }, { email })
      const query = or.length ? { $or: or } : {}
      if (statusFilter) {
        query.status = new RegExp(`^${statusFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      }
      list = cleanAll(await Application.find(query).sort(NEWEST_FIRST).lean())
    } catch {
      list = getLocalCollection('applications').filter((a) => isOwner(a, req.user))
    }
  } else {
    list = getLocalCollection('applications').filter((a) => isOwner(a, req.user))
  }

  if (statusFilter && !isConnected) {
    list = list.filter((a) => (a.status || '').toLowerCase() === statusFilter.toLowerCase())
  }

  const total = list.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const paginated = list.slice((page - 1) * limit, page * limit)

  res.json({
    success: true,
    message: 'Applied jobs fetched successfully.',
    applications: paginated,
    total,
    page,
    limit,
    totalPages
  })
})

// GET /job/application/check/:jobId
export const checkApplication = wrap(async (req, res) => {
  const jobId = normalizeJobId(req.params.jobId)
  if (jobId === null) {
    return res.status(400).json({ success: false, error: 'Invalid jobId parameter.' })
  }

  const application = await findUserApplicationForJob(jobId, req.user)
  res.json({
    success: true,
    message: 'Application status checked successfully.',
    applied: Boolean(application),
    application: application || null
  })
})

// GET /job/application/:applicationId
export const getApplicationById = wrap(async (req, res) => {
  const { applicationId } = req.params
  let appDoc = null

  if (isConnected) {
    try {
      const doc = await Application.findOne(buildAppFilter(applicationId)).lean()
      if (doc) appDoc = clean(doc)
    } catch {}
  }
  if (!appDoc) {
    appDoc = getLocalCollection('applications').find((a) => sameId(a.id, applicationId) || sameId(a._id, applicationId)) || null
  }
  if (!appDoc) {
    return res.status(404).json({ success: false, error: 'Application not found.' })
  }

  const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(req.user?.role)
  if (!isAdmin && !isOwner(appDoc, req.user)) {
    return res.status(403).json({ success: false, error: 'Access denied for this application.' })
  }

  res.json({ success: true, application: appDoc, ...appDoc })
})

// DELETE /job/application/:applicationId
export const deleteApplication = wrap(async (req, res) => {
  const { applicationId } = req.params
  let target = null

  if (isConnected) {
    try {
      const doc = await Application.findOne(buildAppFilter(applicationId)).lean()
      if (doc) target = clean(doc)
    } catch {}
  }
  const localApps = getLocalCollection('applications')
  if (!target) {
    target = localApps.find((a) => sameId(a.id, applicationId) || sameId(a._id, applicationId)) || null
  }
  if (!target) {
    return res.status(404).json({ success: false, error: 'Application not found.' })
  }
  if (!isOwner(target, req.user)) {
    return res.status(403).json({ success: false, error: 'You can only delete your own application.' })
  }

  if (isConnected) {
    try {
      await Application.deleteOne(buildAppFilter(applicationId))
    } catch {}
  }
  saveLocalCollection(
    'applications',
    localApps.filter((a) => !sameId(a.id, applicationId) && !sameId(a._id, applicationId))
  )
  await adjustJobAppCount(target.jobId ?? target.job, -1)

  res.json({ success: true, deleted: true, id: target.id || applicationId })
})

// GET /job/application/job/:jobId & GET /job/application/admin/job/:jobId
export const getApplicationsByJob = wrap(async (req, res) => {
  const jobId = normalizeJobId(req.params.jobId)
  if (jobId === null) {
    return res.status(400).json({ success: false, error: 'Invalid jobId parameter.' })
  }

  let list = []
  if (isConnected) {
    try {
      const matches = typeof jobId === 'number' ? [jobId, String(jobId)] : [String(jobId)]
      list = cleanAll(
        await Application.find({ $or: [{ jobId: { $in: matches } }, { job: { $in: matches } }] })
          .sort(NEWEST_FIRST)
          .lean()
      )
    } catch {
      list = getLocalCollection('applications').filter((a) => sameId(a.jobId, jobId) || sameId(a.job, jobId))
    }
  } else {
    list = getLocalCollection('applications').filter((a) => sameId(a.jobId, jobId) || sameId(a.job, jobId))
  }

  res.json({ success: true, applications: list, total: list.length })
})

// PUT /job/application/:applicationId/status & PUT /job/application/admin/:applicationId/status
export const updateApplicationStatus = wrap(async (req, res) => {
  const { applicationId } = req.params
  const { status, next, adminNotes, rejectionReason, interviewDate } = req.body || {}

  if (!status || typeof status !== 'string') {
    return res.status(400).json({ success: false, error: 'Status is required.' })
  }

  const normalizedStatus = VALID_STATUSES.find((s) => s.toLowerCase() === status.trim().toLowerCase())
  if (!normalizedStatus) {
    return res.status(400).json({
      success: false,
      error: `Invalid status "${status}". Allowed values: ${VALID_STATUSES.join(', ')}`
    })
  }

  const updateFields = {
    status: normalizedStatus,
    updated: 'Today',
    next: typeof next === 'string' && next.trim() ? next.trim() : (STATUS_NEXT_STEP[normalizedStatus] || '')
  }
  if (adminNotes !== undefined) updateFields.adminNotes = String(adminNotes)
  if (rejectionReason !== undefined) updateFields.rejectionReason = String(rejectionReason)
  if (interviewDate !== undefined) updateFields.interviewDate = interviewDate || null

  if (isConnected) {
    try {
      const updated = await Application.findOneAndUpdate(
        buildAppFilter(applicationId),
        { $set: updateFields },
        { new: true, strict: false }
      ).lean()
      if (updated) {
        const cleanDoc = clean(updated)
        await Notification.create({
          id: Date.now(),
          title: `Application ${cleanDoc.id || applicationId} status updated to ${normalizedStatus}`,
          read: false,
          time: 'Just now'
        }).catch(() => {})
        return res.json({ success: true, application: cleanDoc, ...cleanDoc })
      }
    } catch {}
  }

  const list = getLocalCollection('applications')
  const idx = list.findIndex((a) => sameId(a.id, applicationId) || sameId(a._id, applicationId))
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Application not found.' })
  }
  list[idx] = { ...list[idx], ...updateFields }
  saveLocalCollection('applications', list)
  return res.json({ success: true, application: list[idx], ...list[idx] })
})

// GET /job/application/admin/all
export const getAllApplications = wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10) || 20))
  const statusFilter = (req.query.status || '').trim()
  const searchFilter = (req.query.search || '').trim()
  const jobIdFilter = normalizeJobId(req.query.jobId)

  let list = []
  if (isConnected) {
    try {
      const query = {}
      if (statusFilter && statusFilter.toLowerCase() !== 'all') {
        query.status = new RegExp(`^${statusFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      }
      if (jobIdFilter !== null) {
        const matches = typeof jobIdFilter === 'number' ? [jobIdFilter, String(jobIdFilter)] : [String(jobIdFilter)]
        query.$or = [{ jobId: { $in: matches } }, { job: { $in: matches } }]
      }
      if (searchFilter) {
        const safeRegex = new RegExp(searchFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        query.$and = query.$and || []
        query.$and.push({
          $or: [
            { fullName: safeRegex },
            { candidateName: safeRegex },
            { email: safeRegex },
            { candidateEmail: safeRegex },
            { college: safeRegex },
            { branch: safeRegex },
            { role: safeRegex },
            { company: safeRegex },
            { id: safeRegex }
          ]
        })
      }
      const total = await Application.countDocuments(query)
      const rows = cleanAll(
        await Application.find(query)
          .sort(NEWEST_FIRST)
          .skip((page - 1) * limit)
          .limit(limit)
          .lean()
      )
      return res.json({
        success: true,
        applications: rows,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit))
      })
    } catch {}
  }

  list = getLocalCollection('applications')
  if (statusFilter && statusFilter.toLowerCase() !== 'all') {
    list = list.filter((a) => (a.status || '').toLowerCase() === statusFilter.toLowerCase())
  }
  if (jobIdFilter !== null) {
    list = list.filter((a) => sameId(a.jobId, jobIdFilter) || sameId(a.job, jobIdFilter))
  }
  if (searchFilter) {
    const q = searchFilter.toLowerCase()
    list = list.filter((a) =>
      `${a.fullName || ''} ${a.candidateName || ''} ${a.email || ''} ${a.candidateEmail || ''} ${a.college || ''} ${a.branch || ''} ${a.role || ''} ${a.company || ''} ${a.id || ''}`
        .toLowerCase()
        .includes(q)
    )
  }
  const total = list.length
  const start = (page - 1) * limit
  return res.json({
    success: true,
    applications: list.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit))
  })
})

// DELETE /job/application/admin/:applicationId
export const deleteAdminApplication = wrap(async (req, res) => {
  const { applicationId } = req.params
  let target = null

  if (isConnected) {
    try {
      const doc = await Application.findOne(buildAppFilter(applicationId)).lean()
      if (doc) target = clean(doc)
    } catch {}
  }
  const localApps = getLocalCollection('applications')
  if (!target) {
    target = localApps.find((a) => sameId(a.id, applicationId) || sameId(a._id, applicationId)) || null
  }
  if (!target) {
    return res.status(404).json({ success: false, error: 'Application not found.' })
  }

  if (isConnected) {
    try {
      await Application.deleteOne(buildAppFilter(applicationId))
    } catch {}
  }
  saveLocalCollection(
    'applications',
    localApps.filter((a) => !sameId(a.id, applicationId) && !sameId(a._id, applicationId))
  )
  await adjustJobAppCount(target.jobId ?? target.job, -1)

  res.json({ success: true, deleted: true, id: target.id || applicationId })
})

// GET /job/application/admin/stats
export const getApplicationStats = wrap(async (req, res) => {
  const jobIdFilter = normalizeJobId(req.query.jobId)

  let list = []
  if (isConnected) {
    try {
      const query = {}
      if (jobIdFilter !== null) {
        const matches = typeof jobIdFilter === 'number' ? [jobIdFilter, String(jobIdFilter)] : [String(jobIdFilter)]
        query.$or = [{ jobId: { $in: matches } }, { job: { $in: matches } }]
      }
      list = cleanAll(await Application.find(query).lean())
    } catch {
      list = getLocalCollection('applications')
    }
  } else {
    list = getLocalCollection('applications')
  }

  if (jobIdFilter !== null && !isConnected) {
    list = list.filter((a) => sameId(a.jobId, jobIdFilter) || sameId(a.job, jobIdFilter))
  }

  const byStatus = {}
  for (const appItem of list) {
    const st = appItem.status || 'Applied'
    byStatus[st] = (byStatus[st] || 0) + 1
  }

  res.json({
    success: true,
    total: list.length,
    jobId: jobIdFilter,
    byStatus
  })
})
