import { Application, Candidate, Job, Notification } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { isRecruiterOrAdminRole } from '../config/roles.js'
import { AppError } from '../utils/errors.js'
import { clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection, stripId } from '../utils/helpers.js'
import { consumeEligibilityCode } from './jobEligibilityCodeService.js'
import { buildAnyIdFilter, normalizeIdValue, sameId } from './storageService.js'
import { normalizeJobStatus, resolveEffectiveJobStatus } from '../utils/jobExpiry.js'
import { doesJobBelongToRecruiter, isPrivilegedAdmin } from '../utils/ownership.js'
import { encryptPiiValue, maskAadhaarNumber, sanitizeApplicationPii, sanitizeApplicationsList } from '../utils/piiMasking.js'
import { assertValidApplicationTransition } from '../utils/statusTransitions.js'
import { logAdminAction } from '../utils/auditLogger.js'
import { emitNotification } from './notificationService.js'
import { saveUploadedFile } from './storage/storageAdapter.js'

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

async function loadOwnedJobsMap(user) {
  let jobs = []
  if (isConnected) {
    try {
      jobs = cleanAll(await Job.find().lean())
    } catch {
      jobs = getLocalCollection('jobs')
    }
  } else {
    jobs = getLocalCollection('jobs')
  }
  const ownedIds = new Set()
  for (const job of jobs) {
    if (doesJobBelongToRecruiter(job, user)) {
      if (job.id !== undefined && job.id !== null) ownedIds.add(String(job.id))
      if (job._id !== undefined && job._id !== null) ownedIds.add(String(job._id))
    }
  }
  return ownedIds
}

async function assertRecruiterOwnsApplication(appDoc, user) {
  if (!user) throw new AppError('Authentication required.', 401)
  if (isPrivilegedAdmin(user)) return true

  const jobId = appDoc.jobId ?? appDoc.job
  const job = await findJobByAnyId(jobId)
  if (job && doesJobBelongToRecruiter(job, user)) return true

  const userCompany = String(user.companyName || '').trim().toLowerCase()
  const appCompany = String(appDoc.company || '').trim().toLowerCase()
  if (appDoc.companyOwnerUid && String(appDoc.companyOwnerUid) === String(user.uid)) return true
  if (!job && userCompany && appCompany && userCompany === appCompany) return true

  throw new AppError('Access denied: application belongs to another company.', 403)
}

export async function loadAllApplicationsForAdmin() {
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
  return sanitizeApplicationsList(list)
}

export async function listLegacyApplications(user = null) {
  if (!user) {
    throw new AppError('Authentication required to view applications.', 401)
  }

  let list = await loadAllApplicationsForAdmin()
  if (isPrivilegedAdmin(user)) {
    return list
  }

  if (isRecruiterOrAdminRole(user.role)) {
    const ownedJobIds = await loadOwnedJobsMap(user)
    const userCompany = String(user.companyName || '').trim().toLowerCase()
    list = list.filter((app) => {
      const jid = app.jobId ?? app.job
      if (jid !== undefined && jid !== null && ownedJobIds.has(String(jid))) return true
      if (app.companyOwnerUid && String(app.companyOwnerUid) === String(user.uid)) return true
      if (userCompany && String(app.company || '').trim().toLowerCase() === userCompany) return true
      return false
    })
    return sanitizeApplicationsList(list)
  }

  return sanitizeApplicationsList(list.filter((app) => isApplicationOwner(app, user)))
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
  const fullName = String(body.fullName || body.candidateName || user?.name || 'Applicant').trim()
  const email = String(body.email || body.candidateEmail || user?.email || user?.emailId || '')
    .trim()
    .toLowerCase()

  const uploadedResume = files?.resume?.[0]
  const uploadedPhoto = files?.currentPhoto?.[0]
  const storedResume = uploadedResume
    ? await saveUploadedFile(uploadedResume, { kind: 'applicationResume', prefix: 'resume' })
    : null
  const storedPhoto = uploadedPhoto
    ? await saveUploadedFile(uploadedPhoto, { kind: 'photo', prefix: 'photo' })
    : null

  const resumeUrl = storedResume?.fileUrl || body.resumeUrl || ''
  const resumeName = uploadedResume?.originalname || body.resumeName || body.resume || 'Master_Resume.pdf'
  const currentPhotoUrl = storedPhoto?.fileUrl || body.currentPhotoUrl || ''
  const currentPhotoName = uploadedPhoto?.originalname || body.currentPhoto || ''

  const rawAadhaar = String(body.aadhaarNumber || '').trim()
  const aadhaarMasked = maskAadhaarNumber(rawAadhaar)
  const aadhaarEncrypted = rawAadhaar ? encryptPiiValue(rawAadhaar) : ''

  const newApp = {
    id: newAppId,
    userId: applicantUid,
    applicant: applicantUid || 1,
    job: job.id ?? job._id,
    jobId: job.id ?? job._id,
    companyId: job.companyId || null,
    companyOwnerUid: job.createdBy || null,
    candidateId: applicantUid || 1,
    fullName,
    candidateName: fullName,
    email,
    candidateEmail: email,
    phone: String(body.phone || '').trim(),
    dateOfBirth: body.dateOfBirth || null,
    currentLocation: String(body.currentLocation || '').trim(),
    aadhaarNumber: aadhaarMasked,
    aadhaarMasked,
    aadhaarEncrypted,
    hasAadhaar: Boolean(rawAadhaar),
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
    resumeStorageProvider: storedResume?.storageProvider || null,
    resumeStorageKey: storedResume?.storageKey || null,
    resumeFile: { public_id: storedResume?.storageKey || '', url: resumeUrl },
    currentPhoto: currentPhotoName,
    currentPhotoUrl,
    photoStorageProvider: storedPhoto?.storageProvider || null,
    photoStorageKey: storedPhoto?.storageKey || null,
    currentPhotoFile: { public_id: storedPhoto?.storageKey || '', url: currentPhotoUrl },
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
    } catch {
      saveLocalCollection('applications', [newApp, ...localApps])
    }
  } else {
    saveLocalCollection('applications', [newApp, ...localApps])
  }

  if (applicantUid) {
    await emitNotification({
      recipientUid: applicantUid,
      type: 'application',
      jobId: job.id ?? job._id,
      dedupKey: `app-apply:${newAppId}`,
      title: `Application ${newAppId} submitted for ${job.title} at ${job.company}`,
      email: email
        ? {
            to: email,
            template: 'status_update',
            data: {
              recipientName: fullName,
              entityLabel: `Application ${newAppId} (${job.title})`,
              status: 'Applied',
              details: `Your application to ${job.company} has been received.`
            }
          }
        : null
    }).catch(() => {})
  }

  if (job.createdBy && String(job.createdBy) !== String(applicantUid || '')) {
    await emitNotification({
      recipientUid: job.createdBy,
      companyId: job.companyId || null,
      type: 'application',
      jobId: job.id ?? job._id,
      dedupKey: `app-recruiter:${newAppId}`,
      title: `New application ${newAppId}: ${fullName} applied for ${job.title}`
    }).catch(() => {})
  }

  await adjustJobApplicationCount(job.id ?? job._id, 1)
  return sanitizeApplicationPii(savedApp)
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

  const sanitized = sanitizeApplicationsList(list)
  const total = sanitized.length
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  return {
    applications: sanitized.slice((safePage - 1) * safeLimit, safePage * safeLimit),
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
    application: application ? sanitizeApplicationPii(application) : null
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

  if (isPrivilegedAdmin(user)) {
    return sanitizeApplicationPii(appDoc)
  }
  if (isRecruiterOrAdminRole(user?.role)) {
    await assertRecruiterOwnsApplication(appDoc, user)
    return sanitizeApplicationPii(appDoc)
  }
  if (!isApplicationOwner(appDoc, user)) {
    throw new AppError('Access denied for this application.', 403)
  }
  return sanitizeApplicationPii(appDoc)
}

export async function removeApplicationById(
  applicationId,
  user,
  { requireOwnership = false, requireCompanyOwnership = false } = {}
) {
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
  if (requireCompanyOwnership && !isPrivilegedAdmin(user)) {
    await assertRecruiterOwnsApplication(target, user)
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

export async function listApplicationsByJob(rawJobId, user = null) {
  const jobId = normalizeIdValue(rawJobId)
  if (jobId === null) throw new AppError('Invalid jobId parameter.', 400)

  const job = await findJobByAnyId(jobId)
  if (!job) throw new AppError('Job not found.', 404)
  if (user && !isPrivilegedAdmin(user) && !doesJobBelongToRecruiter(job, user)) {
    throw new AppError('Access denied: you do not own this job posting.', 403)
  }

  let rows = []
  if (isConnected) {
    try {
      const matches = typeof jobId === 'number' ? [jobId, String(jobId)] : [String(jobId)]
      rows = cleanAll(
        await Application.find({ $or: [{ jobId: { $in: matches } }, { job: { $in: matches } }] })
          .sort(NEWEST_FIRST)
          .lean()
      )
    } catch {
      rows = getLocalCollection('applications').filter(
        (app) => sameId(app.jobId, jobId) || sameId(app.job, jobId)
      )
    }
  } else {
    rows = getLocalCollection('applications').filter(
      (app) => sameId(app.jobId, jobId) || sameId(app.job, jobId)
    )
  }
  return sanitizeApplicationsList(rows)
}

export async function updateApplicationRecord(applicationId, body = {}, user = null) {
  const cleanBody = stripId(body)
  const filter = buildAnyIdFilter(applicationId)
  let existing = null
  if (isConnected) {
    try {
      const doc = await Application.findOne(filter).lean()
      if (doc) existing = clean(doc)
    } catch {}
  }
  const localApps = getLocalCollection('applications')
  if (!existing) {
    existing = localApps.find((app) => sameId(app.id, applicationId) || sameId(app._id, applicationId)) || null
  }
  if (!existing) throw new AppError('Application not found.', 404)

  if (user) {
    await assertRecruiterOwnsApplication(existing, user)
  }

  let usedOverride = false
  if (cleanBody.status) {
    const allowOverride = Boolean(user && isPrivilegedAdmin(user) && cleanBody.override)
    assertValidApplicationTransition(existing.status || 'Applied', cleanBody.status, { allowOverride })
    usedOverride = Boolean(allowOverride && String(existing.status || 'Applied') !== String(cleanBody.status))
  }

  // Whitelist only valid mutable application workflow fields (blocks mass-assignment of userId/companyId/aadhaar)
  const updates = { updated: 'Today' }
  if (cleanBody.status !== undefined) updates.status = cleanBody.status
  if (cleanBody.next !== undefined) updates.next = cleanBody.next
  if (cleanBody.adminNotes !== undefined) updates.adminNotes = cleanBody.adminNotes
  if (cleanBody.rejectionReason !== undefined) updates.rejectionReason = cleanBody.rejectionReason
  if (cleanBody.interviewDate !== undefined) updates.interviewDate = cleanBody.interviewDate
  if (isPrivilegedAdmin(user)) {
    if (cleanBody.reported !== undefined) updates.reported = Boolean(cleanBody.reported)
    if (cleanBody.flaggedReason !== undefined) updates.flaggedReason = String(cleanBody.flaggedReason || '')
    if (cleanBody.reviewedBy !== undefined) updates.reviewedBy = String(cleanBody.reviewedBy || '')
  }
  if (cleanBody.status && !cleanBody.next) {
    updates.next = STATUS_NEXT_STEP[cleanBody.status] || 'Application status updated'
  }

  const logOverrideIfNeeded = async () => {
    if (!usedOverride) return
    await logAdminAction({
      action: 'STATUS_TRANSITION_OVERRIDE',
      user: user?.uid || user?._id,
      emailId: user?.email || user?.emailId || '',
      username: user?.name || user?.username || 'Admin',
      reason: cleanBody.adminNotes || cleanBody.reason || 'Admin override of application status transition',
      metadata: {
        entityType: 'Application',
        entityId: existing.id ?? existing._id ?? applicationId,
        fromStatus: existing.status || 'Applied',
        toStatus: cleanBody.status
      }
    }).catch(() => {})
  }

  const notifyAppStatusChange = async (appRecord) => {
    if (!cleanBody.status || !appRecord) return
    const recipientUid = appRecord.userId || (typeof appRecord.applicant === 'string' ? appRecord.applicant : null)
    const recipientEmail = appRecord.email || appRecord.candidateEmail || ''
    const transitionKey = `${existing.status || 'Applied'}->${cleanBody.status}`
    await emitNotification({
      recipientUid,
      companyId: appRecord.companyId || null,
      type: 'application_status',
      jobId: appRecord.jobId ?? appRecord.job ?? null,
      dedupKey: `app-status:${appRecord.id || applicationId}:${transitionKey}`,
      title: `Application ${appRecord.id || applicationId} status updated to "${cleanBody.status}"`,
      email: recipientEmail
        ? {
            to: recipientEmail,
            template: 'status_update',
            data: {
              recipientName: appRecord.fullName || appRecord.candidateName || 'Candidate',
              entityLabel: `Application ${appRecord.id || applicationId} (${appRecord.role || 'Role'})`,
              status: cleanBody.status,
              details: appRecord.next || updates.next || ''
            }
          }
        : null
    }).catch(() => {})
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
        await notifyAppStatusChange(cleaned)
        await logOverrideIfNeeded()
        return sanitizeApplicationPii(cleaned)
      }
    } catch {}
  }

  const index = localApps.findIndex((app) => sameId(app.id, applicationId) || sameId(app._id, applicationId))
  if (index === -1) throw new AppError('Application not found.', 404)
  localApps[index] = { ...localApps[index], ...updates }
  saveLocalCollection('applications', localApps)
  await notifyAppStatusChange(localApps[index])
  await logOverrideIfNeeded()
  return sanitizeApplicationPii(localApps[index])
}

export async function withdrawApplicationById(applicationId, user = null, body = {}) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const filter = buildAnyIdFilter(applicationId)
  let existing = null
  if (isConnected) {
    try {
      const doc = await Application.findOne(filter).lean()
      if (doc) existing = clean(doc)
    } catch {}
  }
  const localApps = getLocalCollection('applications')
  if (!existing) {
    existing = localApps.find((app) => sameId(app.id, applicationId) || sameId(app._id, applicationId)) || null
  }
  if (!existing) throw new AppError('Application not found.', 404)

  if (!isPrivilegedAdmin(user) && !isApplicationOwner(existing, user)) {
    throw new AppError('Access denied: you can only withdraw your own application.', 403)
  }

  assertValidApplicationTransition(existing.status || 'Applied', 'Withdrawn')

  const updates = {
    status: 'Withdrawn',
    next: STATUS_NEXT_STEP.Withdrawn,
    withdrawReason: String(body.reason || body.withdrawReason || '').trim() || 'Withdrawn by candidate',
    withdrawnAt: new Date().toISOString(),
    updated: 'Today'
  }

  if (isConnected) {
    try {
      const updated = await Application.findOneAndUpdate(
        filter,
        { $set: updates },
        { new: true, strict: false }
      ).lean()
      if (updated) {
        return sanitizeApplicationPii(clean(updated))
      }
    } catch {}
  }

  const index = localApps.findIndex((app) => sameId(app.id, applicationId) || sameId(app._id, applicationId))
  if (index === -1) throw new AppError('Application not found.', 404)
  localApps[index] = { ...localApps[index], ...updates }
  saveLocalCollection('applications', localApps)
  return sanitizeApplicationPii(localApps[index])
}

export async function listAllAdminApplications({ page = 1, limit = 20, status = '', search = '', jobId = '', reported = '' } = {}, user = null) {
  const safePage = Math.max(1, parseInt(page || '1', 10) || 1)
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit || '20', 10) || 20))
  const statusFilter = String(status || '').trim()
  const searchFilter = String(search || '').trim()
  const jobIdFilter = normalizeIdValue(jobId)
  const onlyReported = reported === true || reported === 'true'
  const restrictRecruiter = Boolean(user && !isPrivilegedAdmin(user))

  let list = await loadAllApplicationsForAdmin()
  if (restrictRecruiter) {
    const ownedJobIds = await loadOwnedJobsMap(user)
    const userCompany = String(user.companyName || '').trim().toLowerCase()
    list = list.filter((app) => {
      const jid = app.jobId ?? app.job
      if (jid !== undefined && jid !== null && ownedJobIds.has(String(jid))) return true
      if (app.companyOwnerUid && String(app.companyOwnerUid) === String(user.uid)) return true
      if (userCompany && String(app.company || '').trim().toLowerCase() === userCompany) return true
      return false
    })
  }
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
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  const start = (safePage - 1) * safeLimit
  return {
    applications: sanitizeApplicationsList(list.slice(start, start + safeLimit)),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
    pagination: { total, page: safePage, limit: safeLimit, totalPages }
  }
}

export async function getApplicationSummaryStats(rawJobId, user = null) {
  const jobIdFilter = normalizeIdValue(rawJobId)
  let list = await loadAllApplicationsForAdmin()

  if (user && !isPrivilegedAdmin(user)) {
    const ownedJobIds = await loadOwnedJobsMap(user)
    const userCompany = String(user.companyName || '').trim().toLowerCase()
    list = list.filter((app) => {
      const jid = app.jobId ?? app.job
      if (jid !== undefined && jid !== null && ownedJobIds.has(String(jid))) return true
      if (app.companyOwnerUid && String(app.companyOwnerUid) === String(user.uid)) return true
      if (userCompany && String(app.company || '').trim().toLowerCase() === userCompany) return true
      return false
    })
  }

  if (jobIdFilter !== null) {
    list = list.filter((app) => sameId(app.jobId, jobIdFilter) || sameId(app.job, jobIdFilter))
  }

  const byStatus = {}
  for (const appItem of list) {
    const st = appItem.status || 'Applied'
    byStatus[st] = (byStatus[st] || 0) + 1
  }

  return { total: list.length, jobId: jobIdFilter, byStatus }
}
