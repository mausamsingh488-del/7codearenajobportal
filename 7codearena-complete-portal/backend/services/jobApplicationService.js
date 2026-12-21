import { Application, Candidate, Job, Notification } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { isRecruiterOrAdminRole } from '../config/roles.js'
import { AppError } from '../utils/errors.js'
import { clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection, stripId } from '../utils/helpers.js'
import { consumeEligibilityCode } from './jobEligibilityCodeService.js'
import { buildAnyIdFilter, normalizeIdValue, sameId } from './storageService.js'
import { normalizeJobStatus, resolveEffectiveJobStatus } from '../utils/jobExpiry.js'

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

function isApplicationOwner(appDoc, user) {
  if (!user) return false
  const userEmail = String(user.email || user.emailId || '').toLowerCase()
  const appEmail = String(appDoc.candidateEmail || appDoc.email || '').toLowerCase()
  if (user.uid && (sameId(appDoc.userId, user.uid) || sameId(appDoc.applicant, user.uid) || sameId(appDoc.candidateId, user.uid))) {
    return true
  }
  if (user._id && (sameId(appDoc.applicant, user._id) || sameId(appDoc.userId, user._id))) {
    return true
  }
  if (userEmail && appEmail && userEmail === appEmail) return true
  return false
}

async function findJobByAnyId(rawJobId) {
  const normalized = normalizeIdValue(rawJobId)
  if (normalized === null) return null

  if (isConnected) {
    try {
      const doc = await Job.findOne(buildAnyIdFilter(normalized)).lean()
      if (doc) return clean(doc)
    } catch {}
  }

  return getLocalCollection('jobs').find((job) => sameId(job.id, normalized) || sameId(job._id, normalized)) || null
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
      (app) => (sameId(app.jobId, jobId) || sameId(app.job, jobId)) && app.status !== 'Withdrawn' && isApplicationOwner(app, user)
    ) || null
  )
}

async function adjustJobApplicationCount(jobId, delta) {
  const key = normalizeIdValue(jobId)
  if (key === null) return

  if (isConnected) {
    try {
      const filter = buildAnyIdFilter(key)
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
  const index = jobs.findIndex((job) => sameId(job.id, key) || sameId(job._id, key))
  if (index !== -1) {
    const nextCount = Math.max(0, (Number(jobs[index].apps ?? jobs[index].totalApplications) || 0) + delta)
    jobs[index].apps = nextCount
    jobs[index].totalApplications = nextCount
    saveLocalCollection('jobs', jobs)
  }
}

export async function listLegacyApplications() {
  if (isConnected) {
    try {
      return cleanAll(await Application.find().sort(NEWEST_FIRST).lean())
    } catch {}
  }
  return getLocalCollection('applications')
}

export async function submitJobApplication({ body = {}, files = {}, user = null, strictDuplicateCheck = false }) {
  const rawJobId = body.jobId || body.job
  const jobId = normalizeIdValue(rawJobId)
  if (jobId === null) {
    throw new AppError('Valid jobId is required.', 400)
  }

  const job = await findJobByAnyId(jobId)
  if (!job) {
    throw new AppError('Job not found.', 404)
  }

  const effectiveStatus = resolveEffectiveJobStatus(job)
  if (effectiveStatus === 'Expired') {
    if (normalizeJobStatus(job.status, 'Active') !== 'Expired') {
      const expiredIso = new Date().toISOString()
      if (isConnected) {
        await Job.updateOne(
          buildAnyIdFilter(job.id ?? job._id),
          { $set: { status: 'Expired', isActive: false, expiredAt: expiredIso } },
          { strict: false }
        ).catch(() => {})
      } else {
        const jobs = getLocalCollection('jobs')
        const idx = jobs.findIndex((item) => sameId(item.id, job.id ?? job._id))
        if (idx !== -1) {
          jobs[idx] = { ...jobs[idx], status: 'Expired', isActive: false, expiredAt: expiredIso }
          saveLocalCollection('jobs', jobs)
        }
      }
    }
    throw new AppError('This job posting has expired and is no longer accepting applications.', 400, {
      expired: true,
      status: 'Expired'
    })
  }

  if (effectiveStatus !== 'Active' || job.isActive === false) {
    throw new AppError(`This job is currently ${effectiveStatus.toLowerCase()} and no longer accepting applications.`, 400)
  }

  if (strictDuplicateCheck && user) {
    const existing = await findUserApplicationForJob(job.id ?? job._id, user)
    if (existing) {
      throw new AppError('You have already applied for this job.', 409, { application: existing })
    }
  }

  let eligibilityCodeUsed = false
  let eligibilityBypassed = false
  const suppliedCode = String(body.eligibilityCode || '').trim().toUpperCase()
  const requiredLevel = Number(job.minimumBattleArenaLevel || 0)
  const userLevel = Number(user?.battleArenaLevel || 1)

  if (suppliedCode) {
    const codeResult = await consumeEligibilityCode({
      jobId: job.id ?? job._id,
      code: suppliedCode,
      userId: user?.uid || user?._id || null
    })
    if (!codeResult.valid) {
      throw new AppError(codeResult.message || 'Invalid eligibility code.', 400)
    }
    eligibilityCodeUsed = true
    eligibilityBypassed = true
  } else if (requiredLevel > 0 && userLevel < requiredLevel && user) {
    throw new AppError(
      `Minimum Battle Arena Level ${requiredLevel} required (yours: ${userLevel}). Please enter a valid Eligibility Code.`,
      403
    )
  }

  const localApps = getLocalCollection('applications')
  const newAppId = 'APP-' + (1001 + localApps.length)
  const applicantUid = user?.uid || user?._id || null
  const fullName = String(body.fullName || body.candidateName || user?.name || 'Aarav Mehta').trim()
  const email = String(body.email || body.candidateEmail || user?.email || user?.emailId || 'aarav@example.com')
    .trim()
    .toLowerCase()

  const uploadedResume = files?.resume?.[0]
  const uploadedPhoto = files?.currentPhoto?.[0]
  const resumeUrl = uploadedResume
    ? `/uploads/applications/${uploadedResume.filename}`
    : (body.resumeUrl || '')
  const resumeName = uploadedResume?.originalname || body.resumeName || body.resume || 'Master_Resume.pdf'
  const currentPhotoUrl = uploadedPhoto
    ? `/uploads/applications/${uploadedPhoto.filename}`
    : (body.currentPhotoUrl || '')
  const currentPhotoName = uploadedPhoto?.originalname || body.currentPhoto || ''

  const newApp = {
    id: newAppId,
    userId: applicantUid,
    applicant: applicantUid || 1,
    job: job.id ?? job._id,
    jobId: job.id ?? job._id,
    candidateId: applicantUid || 1,
    fullName,
    candidateName: fullName,
    email,
    candidateEmail: email,
    phone: String(body.phone || '').trim(),
    dateOfBirth: body.dateOfBirth || null,
    currentLocation: String(body.currentLocation || '').trim(),
    aadhaarNumber: String(body.aadhaarNumber || '').trim(),
    isAppearingStudent: body.isAppearingStudent === 'yes' ? 'yes' : 'no',
    college: String(body.college || '').trim(),
    course: String(body.course || '').trim(),
    branch: String(body.branch || '').trim(),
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
    github: String(body.github || '').trim(),
    linkedin: String(body.linkedin || '').trim(),
    portfolio: String(body.portfolio || '').trim(),
    coverLetter: String(body.coverLetter || body.coverNote || body.answer || '').trim(),
    coverNote: String(body.coverNote || body.coverLetter || body.answer || '').trim(),
    eligibilityCode: suppliedCode,
    eligibilityCodeUsed,
    eligibilityBypassed,
    instagramUsername: String(body.instagramUsername || '').trim(),
    socialLinkedin: String(body.socialLinkedin || '').trim(),
    joinedWhatsappChannel: body.joinedWhatsappChannel === true || body.joinedWhatsappChannel === 'true',
    adminNotes: '',
    rejectionReason: '',
    interviewDate: null,
    appliedAt: new Date(),
    why: job.why || 'Candidate application submitted'
  }

  let savedApp = newApp
  if (isConnected) {
    try {
      savedApp = clean(await Application.create(newApp))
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
    } catch {
      saveLocalCollection('applications', [newApp, ...localApps])
    }
  } else {
    saveLocalCollection('applications', [newApp, ...localApps])
  }

  await adjustJobApplicationCount(job.id ?? job._id, 1)
  return savedApp
}

export async function getUserAppliedJobs(user, { page = 1, limit = 20, status = '' } = {}) {
  const uid = user?.uid || user?._id
  const email = (user?.email || user?.emailId || '').toLowerCase()
  const safePage = Math.max(1, Number(page) || 1)
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20))
  const statusFilter = String(status || '').trim()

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
      list = getLocalCollection('applications').filter((app) => isApplicationOwner(app, user))
    }
  } else {
    list = getLocalCollection('applications').filter((app) => isApplicationOwner(app, user))
    if (statusFilter) {
      list = list.filter((app) => String(app.status || '').toLowerCase() === statusFilter.toLowerCase())
    }
  }

  const total = list.length
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  return {
    applications: list.slice((safePage - 1) * safeLimit, safePage * safeLimit),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages
  }
}

export async function checkUserApplicationStatus(rawJobId, user) {
  const jobId = normalizeIdValue(rawJobId)
  if (jobId === null) throw new AppError('Invalid jobId parameter.', 400)
  const application = await findUserApplicationForJob(jobId, user)
  return {
    applied: Boolean(application),
    application: application || null
  }
}

export async function getApplicationDetails(applicationId, user) {
  const filter = buildAnyIdFilter(applicationId)
  let appDoc = null

  if (isConnected) {
    try {
      const doc = await Application.findOne(filter).lean()
      if (doc) appDoc = clean(doc)
    } catch {}
  }
  if (!appDoc) {
    appDoc = getLocalCollection('applications').find(
      (app) => sameId(app.id, applicationId) || sameId(app._id, applicationId)
    ) || null
  }
  if (!appDoc) throw new AppError('Application not found.', 404)

  if (!isRecruiterOrAdminRole(user?.role) && !isApplicationOwner(appDoc, user)) {
    throw new AppError('Access denied for this application.', 403)
  }
  return appDoc
}

export async function removeApplicationById(applicationId, user, { requireOwnership = false } = {}) {
  const filter = buildAnyIdFilter(applicationId)
  let target = null

  if (isConnected) {
    try {
      const doc = await Application.findOne(filter).lean()
      if (doc) target = clean(doc)
    } catch {}
  }
  const localApps = getLocalCollection('applications')
  if (!target) {
    target = localApps.find((app) => sameId(app.id, applicationId) || sameId(app._id, applicationId)) || null
  }
  if (!target) throw new AppError('Application not found.', 404)

  if (requireOwnership && !isApplicationOwner(target, user)) {
    throw new AppError('You can only delete your own application.', 403)
  }

  if (isConnected) {
    try {
      await Application.deleteOne(filter)
    } catch {}
  }
  saveLocalCollection(
    'applications',
    localApps.filter((app) => !sameId(app.id, applicationId) && !sameId(app._id, applicationId))
  )
  await adjustJobApplicationCount(target.jobId ?? target.job, -1)

  return { deleted: true, id: target.id || applicationId }
}

export async function listApplicationsByJob(rawJobId) {
  const jobId = normalizeIdValue(rawJobId)
  if (jobId === null) throw new AppError('Invalid jobId parameter.', 400)

  if (isConnected) {
    try {
      const matches = typeof jobId === 'number' ? [jobId, String(jobId)] : [String(jobId)]
      return cleanAll(
        await Application.find({ $or: [{ jobId: { $in: matches } }, { job: { $in: matches } }] })
          .sort(NEWEST_FIRST)
          .lean()
      )
    } catch {}
  }

  return getLocalCollection('applications').filter(
    (app) => sameId(app.jobId, jobId) || sameId(app.job, jobId)
  )
}

export async function updateApplicationRecord(applicationId, body = {}) {
  const cleanBody = stripId(body)
  const filter = buildAnyIdFilter(applicationId)
  const updates = { ...cleanBody, updated: 'Today' }

  if (cleanBody.status && !cleanBody.next) {
    updates.next = STATUS_NEXT_STEP[cleanBody.status] || 'Application status updated'
  }

  if (isConnected) {
    try {
      const updated = await Application.findOneAndUpdate(
        filter,
        { $set: updates },
        { new: true, strict: false }
      ).lean()
      if (updated) {
        const cleaned = clean(updated)
        if (cleanBody.status) {
          await Notification.create({
            id: Date.now(),
            title: `Application ${cleaned.id || applicationId} status updated to "${cleanBody.status}"`,
            read: false,
            time: 'Just now'
          }).catch(() => {})
        }
        return cleaned
      }
    } catch {}
  }

  const localApps = getLocalCollection('applications')
  const index = localApps.findIndex((app) => sameId(app.id, applicationId) || sameId(app._id, applicationId))
  if (index === -1) throw new AppError('Application not found.', 404)
  localApps[index] = { ...localApps[index], ...updates }
  saveLocalCollection('applications', localApps)
  return localApps[index]
}

export async function listAllAdminApplications({ page = 1, limit = 20, status = '', search = '', jobId = '', reported = '' } = {}) {
  const safePage = Math.max(1, parseInt(page || '1', 10) || 1)
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit || '20', 10) || 20))
  const statusFilter = String(status || '').trim()
  const searchFilter = String(search || '').trim()
  const jobIdFilter = normalizeIdValue(jobId)
  const onlyReported = reported === true || reported === 'true'

  let list = []
  if (isConnected) {
    try {
      const query = {}
      if (statusFilter && statusFilter.toLowerCase() !== 'all') {
        query.status = new RegExp(`^${statusFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      }
      if (onlyReported) {
        query.reported = true
      }
      if (jobIdFilter !== null) {
        const matches = typeof jobIdFilter === 'number' ? [jobIdFilter, String(jobIdFilter)] : [String(jobIdFilter)]
        query.$or = [{ jobId: { $in: matches } }, { job: { $in: matches } }]
      }
      if (searchFilter) {
        const safeRegex = new RegExp(searchFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        query.$and = [
          {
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
          }
        ]
      }
      const total = await Application.countDocuments(query)
      const rows = cleanAll(
        await Application.find(query)
          .sort(NEWEST_FIRST)
          .skip((safePage - 1) * safeLimit)
          .limit(safeLimit)
          .lean()
      )
      return {
        applications: rows,
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit))
      }
    } catch {}
  }

  list = getLocalCollection('applications')
  if (onlyReported) {
    list = list.filter((app) => Boolean(app.reported))
  }
  if (statusFilter && statusFilter.toLowerCase() !== 'all') {
    list = list.filter((app) => String(app.status || '').toLowerCase() === statusFilter.toLowerCase())
  }
  if (jobIdFilter !== null) {
    list = list.filter((app) => sameId(app.jobId, jobIdFilter) || sameId(app.job, jobIdFilter))
  }
  if (searchFilter) {
    const q = searchFilter.toLowerCase()
    list = list.filter((app) =>
      `${app.fullName || ''} ${app.candidateName || ''} ${app.email || ''} ${app.candidateEmail || ''} ${app.college || ''} ${app.branch || ''} ${app.role || ''} ${app.company || ''} ${app.id || ''}`
        .toLowerCase()
        .includes(q)
    )
  }

  const total = list.length
  const start = (safePage - 1) * safeLimit
  return {
    applications: list.slice(start, start + safeLimit),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit))
  }
}

export async function getApplicationSummaryStats(rawJobId) {
  const jobIdFilter = normalizeIdValue(rawJobId)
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
    if (jobIdFilter !== null) {
      list = list.filter((app) => sameId(app.jobId, jobIdFilter) || sameId(app.job, jobIdFilter))
    }
  }

  const byStatus = {}
  for (const appItem of list) {
    const st = appItem.status || 'Applied'
    byStatus[st] = (byStatus[st] || 0) + 1
  }

  return { total: list.length, jobId: jobIdFilter, byStatus }
}
