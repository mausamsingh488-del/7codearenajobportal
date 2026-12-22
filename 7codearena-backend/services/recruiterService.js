import {
  Application,
  Assessment,
  CampusDrive,
  Candidate,
  Company,
  Interview,
  Job,
  JobAlert,
  Message,
  Notification,
  Question,
  Resume,
  Setting,
  Submission,
  Ticket,
  User
} from '../models/index.js'
import { isConnected } from '../config/db.js'
import { AppError } from '../utils/errors.js'
import {
  clean,
  cleanAll,
  NEWEST_FIRST,
  OLDEST_FIRST,
  getLocalCollection,
  saveLocalCollection,
  getSetting,
  setSetting,
  readDbJson,
  stripId
} from '../utils/helpers.js'
import ENV from '../config/env.js'
import { isRecruiterOrAdminRole } from '../config/roles.js'
import { createInCollection, findByAnyId, listCollection, sameId, updateByAnyId, deleteByAnyId } from './storageService.js'
import { emitNotification } from './notificationService.js'
import { saveUploadedFile, deleteStoredFile } from './storage/storageAdapter.js'
import { isJobPubliclyVisible, withExpiryMetadata } from '../utils/jobExpiry.js'
import { assertValidInterviewTransition } from '../utils/statusTransitions.js'
import { logAdminAction } from '../utils/auditLogger.js'
import {
  doesJobBelongToRecruiter,
  doesRecordBelongToCompany,
  doesRecordBelongToUser,
  isPrivilegedAdmin,
  isSystemDemoOrUntaggedRecord
} from '../utils/ownership.js'
import { encryptPiiValue, maskAadhaarNumber, sanitizeApplicationsList, sanitizeUserPii } from '../utils/piiMasking.js'

const DEFAULT_DRIVES = [
  {
    id: 1,
    title: '2026 Engineering Campus Placement Drive',
    colleges: ['IIT Kharagpur', 'Jadavpur University', 'NIT Durgapur'],
    targetRoles: ['Frontend Engineer', 'Backend Developer Intern'],
    minCgpa: '7.5',
    maxBacklogs: '0',
    driveDate: '2026-12-18',
    mode: 'Hybrid',
    status: 'Active',
    registeredStudents: 142,
    currentRound: 'Coding Assessment',
    rounds: [
      { name: 'Registration', status: 'Completed', count: 142 },
      { name: 'Coding Assessment', status: 'In Progress', count: 86 },
      { name: 'Technical Interview', status: 'Upcoming', count: 24 },
      { name: 'HR & Offer', status: 'Upcoming', count: 0 }
    ],
    createdAt: '2026-11-10T09:00:00.000Z'
  },
  {
    id: 2,
    title: 'Winter Data & AI Fresher Cohort',
    colleges: ['IIEST Shibpur', 'Heritage Institute'],
    targetRoles: ['Data Analyst'],
    minCgpa: '7.0',
    maxBacklogs: '1',
    driveDate: '2026-12-28',
    mode: 'Online',
    status: 'Scheduled',
    registeredStudents: 64,
    currentRound: 'Registration',
    rounds: [
      { name: 'Registration', status: 'In Progress', count: 64 },
      { name: 'Technical MCQ', status: 'Upcoming', count: 0 },
      { name: 'Final Interview', status: 'Upcoming', count: 0 }
    ],
    createdAt: '2026-11-14T11:30:00.000Z'
  }
]

const STATUS_MESSAGES = {
  Shortlisted: 'You have been shortlisted for the technical interview!',
  Rejected: 'Position has been filled or candidate did not meet criteria.',
  Hired: 'Congratulations! An official offer letter has been dispatched.'
}

function canAccessDemoRecord(record, user) {
  if (!record || !user) return false
  if (isPrivilegedAdmin(user)) return true
  if (isSystemDemoOrUntaggedRecord(record)) {
    return ENV.ALLOW_DEMO_DATA || doesRecordBelongToCompany(record, user)
  }
  return false
}

function canRecruiterAccessCandidate(cand, user, companyEmails = new Set()) {
  if (!cand || !user) return false
  if (isPrivilegedAdmin(user)) return true
  if (doesRecordBelongToCompany(cand, user)) return true
  const candEmail = String(cand.email || '').trim().toLowerCase()
  if (candEmail && companyEmails.has(candEmail)) return true
  if (canAccessDemoRecord(cand, user)) return true
  return false
}

async function getRecruiterCompanyApplicantContext(user) {
  if (!user || isPrivilegedAdmin(user)) {
    return { ownedJobIds: null, ownedAppIds: null, candidateEmails: new Set(), candidateUids: new Set() }
  }
  const [jobs, apps] = await Promise.all([
    listCollection(Job, 'jobs'),
    listCollection(Application, 'applications')
  ])
  const ownedJobs = jobs.filter((j) => doesJobBelongToRecruiter(j, user))
  const ownedJobIds = new Set(
    ownedJobs.flatMap((j) => [j.id, j._id].filter((v) => v !== undefined && v !== null).map(String))
  )
  const userCompany = String(user.companyName || '').trim().toLowerCase()
  const companyApps = apps.filter((a) => {
    const jid = a.jobId ?? a.job
    if (jid !== undefined && jid !== null && ownedJobIds.has(String(jid))) return true
    if (a.companyOwnerUid && String(a.companyOwnerUid) === String(user.uid)) return true
    if (userCompany && String(a.company || '').trim().toLowerCase() === userCompany) return true
    return false
  })
  const ownedAppIds = new Set(
    companyApps.flatMap((a) => [a.id, a._id].filter((v) => v !== undefined && v !== null).map(String))
  )
  const candidateEmails = new Set(
    companyApps.flatMap((a) => [a.email, a.candidateEmail].filter(Boolean).map((e) => String(e).trim().toLowerCase()))
  )
  const candidateUids = new Set(
    companyApps.flatMap((a) => [a.userId, a.applicant, a.candidateId].filter(Boolean).map(String))
  )
  return { ownedJobs, ownedJobIds, companyApps, ownedAppIds, candidateEmails, candidateUids }
}

export async function listCandidates(filters = {}, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  let list = await listCollection(Candidate, 'candidates', { newest: false })
  if (!isPrivilegedAdmin(user)) {
    const { candidateEmails } = await getRecruiterCompanyApplicantContext(user)
    list = list.filter((cand) => canRecruiterAccessCandidate(cand, user, candidateEmails))
  }
  const { status, skill } = filters
  const q = filters.q || filters.search || ''
  if (status && status !== 'All') {
    list = list.filter((cand) => String(cand.status).toLowerCase() === status.toLowerCase())
  }
  if (skill && skill !== 'All') {
    const sk = String(skill).trim().toLowerCase()
    list = list.filter((cand) => {
      const names = Array.isArray(cand.skills) ? cand.skills : Object.keys(cand.skills || {})
      return names.some((s) => String(s).toLowerCase() === sk)
    })
  }
  if (q && q.trim()) {
    const query = q.toLowerCase()
    list = list.filter((cand) =>
      `${cand.name || ''} ${cand.role || ''} ${cand.college || ''} ${(Array.isArray(cand.skills) ? cand.skills : Object.keys(cand.skills || {})).join(' ')}`
        .toLowerCase()
        .includes(query)
    )
  }
  return list.map(sanitizeUserPii)
}

export async function getCandidateDetails(id, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const numericId = parseInt(id, 10)
  const cand = await findByAnyId(Candidate, 'candidates', numericId)
  if (!cand) throw new AppError('Candidate not found', 404)
  if (!isPrivilegedAdmin(user)) {
    const { candidateEmails } = await getRecruiterCompanyApplicantContext(user)
    if (!canRecruiterAccessCandidate(cand, user, candidateEmails)) {
      throw new AppError('Access denied: candidate belongs to another company.', 403)
    }
  }
  return sanitizeUserPii(cand)
}

export async function updateCandidateDetails(id, body = {}, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const numericId = parseInt(id, 10)
  const existing = await findByAnyId(Candidate, 'candidates', numericId)
  if (!existing) throw new AppError('Candidate not found', 404)

  if (!isPrivilegedAdmin(user)) {
    const { candidateEmails } = await getRecruiterCompanyApplicantContext(user)
    if (!canRecruiterAccessCandidate(existing, user, candidateEmails)) {
      throw new AppError('Access denied: candidate belongs to another company.', 403)
    }
  }

  const cleanUpdates = {}
  if (body.status !== undefined) cleanUpdates.status = body.status
  if (body.notes !== undefined) cleanUpdates.notes = body.notes
  if (body.ai !== undefined) cleanUpdates.ai = Number(body.ai)
  const updated = await updateByAnyId(Candidate, 'candidates', numericId, cleanUpdates)
  if (!updated) throw new AppError('Candidate not found', 404)

  if (cleanUpdates.status) {
    const targetRecipientUid = updated.ownerUid || updated.userId || null
    const nextStep = STATUS_MESSAGES[cleanUpdates.status] || 'Reviewing submission'
    if (isConnected) {
      try {
        if (numericId === 1) {
          await Application.updateMany({ candidateId: 1 }, { $set: { status: cleanUpdates.status, next: nextStep, updated: 'Today' } }, { strict: false })
        }
      } catch {}
    } else if (numericId === 1) {
      const apps = getLocalCollection('applications').map((app) =>
        app.candidateId === 1 ? { ...app, status: cleanUpdates.status, next: nextStep, updated: 'Today' } : app
      )
      saveLocalCollection('applications', apps)
    }
    if (targetRecipientUid) {
      await emitNotification({
        recipientUid: targetRecipientUid,
        companyId: updated.companyId || null,
        type: 'application_status',
        dedupKey: `cand-status:${numericId}:${cleanUpdates.status}`,
        title: `Application status updated: You are now ${cleanUpdates.status}`
      }).catch(() => {})
    }
  }
  return updated
}

export async function listInterviews(user = null, filters = {}) {
  if (!user) throw new AppError('Authentication required.', 401)
  let list = await listCollection(Interview, 'interviews', { newest: true })
  if (!isPrivilegedAdmin(user)) {
    if (isRecruiterOrAdminRole(user.role)) {
      const { ownedAppIds } = await getRecruiterCompanyApplicantContext(user)
      list = list.filter(
        (item) =>
          doesRecordBelongToCompany(item, user) ||
          (item.applicationId && ownedAppIds?.has(String(item.applicationId)))
      )
    } else {
      const apps = await listCollection(Application, 'applications')
      const ownedAppIds = new Set(
        apps
          .filter((a) => doesRecordBelongToUser(a, user))
          .flatMap((a) => [a.id, a._id].filter((v) => v !== undefined && v !== null).map(String))
      )
      list = list.filter(
        (item) =>
          doesRecordBelongToUser(item, user) ||
          (item.applicationId && ownedAppIds.has(String(item.applicationId)))
      )
    }
  }
  const statusFilter = String(filters.status || '').trim()
  if (statusFilter && statusFilter.toLowerCase() !== 'all') {
    list = list.filter((i) => String(i.status || 'Scheduled').toLowerCase() === statusFilter.toLowerCase())
  }
  const modeFilter = String(filters.mode || '').trim()
  if (modeFilter && modeFilter.toLowerCase() !== 'all') {
    list = list.filter((i) => String(i.mode || '').toLowerCase() === modeFilter.toLowerCase())
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((i) => `${i.name || ''} ${i.role || ''} ${i.round || ''} ${i.company || ''}`.toLowerCase().includes(q))
  }
  return list
}

export async function createInterviewRecord(body = {}, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const list = await listCollection(Interview, 'interviews', { newest: true })
  const maxId = list.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)

  let candidateUid = body.candidateUid || null
  let candidateEmail = String(body.candidateEmail || '').trim().toLowerCase()
  if (body.applicationId) {
    const apps = await listCollection(Application, 'applications')
    const matchedApp = apps.find((a) => sameId(a.id, body.applicationId) || sameId(a._id, body.applicationId))
    if (matchedApp) {
      if (!isPrivilegedAdmin(user)) {
        const { ownedAppIds } = await getRecruiterCompanyApplicantContext(user)
        if (!ownedAppIds?.has(String(matchedApp.id ?? matchedApp._id))) {
          throw new AppError('Access denied: application belongs to another company.', 403)
        }
      }
      candidateUid = candidateUid || matchedApp.userId || matchedApp.applicant || null
      candidateEmail = candidateEmail || String(matchedApp.email || matchedApp.candidateEmail || '').trim().toLowerCase()
    }
  } else if (body.candidateId) {
    const cand = await findByAnyId(Candidate, 'candidates', body.candidateId)
    if (cand) {
      candidateUid = candidateUid || cand.ownerUid || cand.userId || null
      candidateEmail = candidateEmail || String(cand.email || '').trim().toLowerCase()
    }
  }

  const newInterview = {
    id: maxId + 1,
    ownerUid: user.uid,
    companyId: user.companyId || null,
    candidateId: body.candidateId || 1,
    candidateUid,
    candidateEmail,
    applicationId: body.applicationId || null,
    name: body.name || 'Candidate',
    role: body.role || body.jobTitle || 'Software Engineer',
    jobTitle: body.jobTitle || body.role || 'Software Engineer',
    company: body.company || user.companyName || '7CodeArena Partner',
    date: body.date || 'Tomorrow',
    time: body.time || '3:00 PM IST',
    round: body.round || 'Technical Round 1',
    mode: body.mode || 'Video',
    duration: body.duration || '45 min',
    link: body.link || 'https://meet.google.com/new',
    notes: body.notes || '',
    status: 'Scheduled',
    createdAt: new Date().toISOString()
  }
  const created = await createInCollection(Interview, 'interviews', newInterview, { prepend: true })
  const interviewId = created?.id ?? created?._id ?? newInterview.id
  await emitNotification({
    recipientUid: candidateUid || user.uid,
    companyId: newInterview.companyId || null,
    type: 'interview',
    category: 'interview',
    dedupKey: `interview-scheduled:${interviewId}`,
    title: `Interview scheduled: ${newInterview.name} · ${newInterview.round} (${newInterview.date})`,
    email: candidateEmail
      ? {
          to: candidateEmail,
          template: 'interview_invite',
          category: 'interview',
          data: {
            candidateName: newInterview.name,
            company: newInterview.company,
            role: newInterview.role,
            date: newInterview.date,
            time: newInterview.time,
            mode: newInterview.mode,
            link: newInterview.link
          }
        }
      : null
  }).catch(() => {})
  return created
}

export async function updateInterviewRecord(id, body = {}, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Interview, 'interviews', parseInt(id, 10))
  if (!existing) throw new AppError('Interview not found', 404)
  if (!isPrivilegedAdmin(user) && !doesRecordBelongToCompany(existing, user)) {
    throw new AppError('Access denied: interview belongs to another company.', 403)
  }
  const cleanUpdates = {}
  for (const field of ['date', 'time', 'round', 'mode', 'duration', 'link', 'notes', 'status']) {
    if (body[field] !== undefined) cleanUpdates[field] = body[field]
  }
  let usedOverride = false
  if (cleanUpdates.status) {
    const allowOverride = Boolean(isPrivilegedAdmin(user) && body.override)
    assertValidInterviewTransition(existing.status || 'Scheduled', cleanUpdates.status, { allowOverride })
    usedOverride = Boolean(allowOverride && String(existing.status || 'Scheduled') !== String(cleanUpdates.status))
  }
  const updated = await updateByAnyId(Interview, 'interviews', parseInt(id, 10), cleanUpdates)
  if (!updated) throw new AppError('Interview not found', 404)
  if (usedOverride) {
    await logAdminAction({
      action: 'STATUS_TRANSITION_OVERRIDE',
      user: user?.uid || user?._id,
      emailId: user?.email || user?.emailId || '',
      username: user?.name || user?.username || 'Admin',
      reason: cleanUpdates.notes || 'Admin override of interview status transition',
      metadata: {
        entityType: 'Interview',
        entityId: existing.id ?? existing._id ?? id,
        fromStatus: existing.status || 'Scheduled',
        toStatus: cleanUpdates.status
      }
    }).catch(() => {})
  }
  return updated
}

export async function respondToInterviewRecord(id, body = {}, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Interview, 'interviews', id)
  if (!existing) throw new AppError('Interview not found', 404)

  let isOwner = isPrivilegedAdmin(user) || doesRecordBelongToUser(existing, user)
  if (!isOwner && existing.applicationId) {
    const apps = await listCollection(Application, 'applications')
    const matchedApp = apps.find((a) => sameId(a.id, existing.applicationId) || sameId(a._id, existing.applicationId))
    if (matchedApp && doesRecordBelongToUser(matchedApp, user)) {
      isOwner = true
    }
  }
  if (!isOwner) {
    throw new AppError('Access denied: you can only respond to your own interview.', 403)
  }

  const allowedStatuses = new Set(['Confirmed', 'Reschedule requested', 'Scheduled'])
  const updates = {}
  let usedOverride = false
  if (body.status) {
    if (!allowedStatuses.has(body.status)) {
      throw new AppError('Invalid candidate interview response status', 400)
    }
    const allowOverride = Boolean(isPrivilegedAdmin(user) && body.override)
    assertValidInterviewTransition(existing.status || 'Scheduled', body.status, { allowOverride })
    usedOverride = Boolean(allowOverride && String(existing.status || 'Scheduled') !== String(body.status))
    updates.status = body.status
  }
  if (typeof body.candidateNote === 'string') {
    updates.candidateNote = body.candidateNote.trim().slice(0, 500)
  }
  const updated = await updateByAnyId(Interview, 'interviews', id, updates)
  if (!updated) throw new AppError('Interview not found', 404)
  if (existing.ownerUid && String(existing.ownerUid) !== String(user.uid)) {
    const respStatus = updates.status || 'Responded'
    await emitNotification({
      recipientUid: existing.ownerUid,
      companyId: existing.companyId || null,
      type: 'interview_response',
      category: 'interview',
      dedupKey: `interview-resp:${existing.id ?? id}:${respStatus}:${updates.candidateNote || ''}`,
      title: `Candidate responded to interview (${existing.role || 'Role'}): ${respStatus}`
    }).catch(() => {})
  }
  if (usedOverride) {
    await logAdminAction({
      action: 'STATUS_TRANSITION_OVERRIDE',
      user: user?.uid || user?._id,
      emailId: user?.email || user?.emailId || '',
      username: user?.name || user?.username || 'Admin',
      reason: updates.candidateNote || 'Admin override of interview response transition',
      metadata: {
        entityType: 'Interview',
        entityId: existing.id ?? existing._id ?? id,
        fromStatus: existing.status || 'Scheduled',
        toStatus: body.status
      }
    }).catch(() => {})
  }
  return updated
}

export async function listAssessments(user = null, filters = {}) {
  let list = await listCollection(Assessment, 'assessments', { newest: false })
  if (user && !isPrivilegedAdmin(user) && isRecruiterOrAdminRole(user.role)) {
    list = list.filter((a) => !a.ownerUid || doesRecordBelongToCompany(a, user))
  }
  const typeFilter = String(filters.type || '').trim()
  if (typeFilter && typeFilter.toLowerCase() !== 'all') {
    list = list.filter((a) => String(a.type || '').toLowerCase() === typeFilter.toLowerCase())
  }
  const statusFilter = String(filters.status || '').trim()
  if (statusFilter && statusFilter.toLowerCase() !== 'all') {
    list = list.filter((a) => String(a.status || '').toLowerCase() === statusFilter.toLowerCase())
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((a) => `${a.title || ''} ${a.job || ''} ${a.type || ''}`.toLowerCase().includes(q))
  }
  return list
}

const ANSWER_KEY_FIELDS = [
  'a',
  'ans',
  'answer',
  'correct',
  'correctAnswer',
  'correctOption',
  'solution',
  'explanation',
  'expectedOutput'
]

function sanitizeAssessmentQuestion(question = {}) {
  const safe = { ...question }
  for (const field of ANSWER_KEY_FIELDS) {
    delete safe[field]
  }
  return safe
}

export async function listAssessmentQuestions(filters = {}) {
  let list = await listCollection(Question, 'questions', { newest: false })
  if (filters.testId !== undefined && filters.testId !== null && String(filters.testId).trim() !== '') {
    const tid = String(filters.testId).trim()
    const scoped = list.filter((q) => String(q.testId || '') === tid)
    if (scoped.length > 0) list = scoped
  }
  const search = String(filters.q || filters.search || '').trim().toLowerCase()
  if (search) {
    list = list.filter((q) => `${q.q || q.prompt || q.title || ''}`.toLowerCase().includes(search))
  }
  return list.map(sanitizeAssessmentQuestion)
}

export async function listAssessmentSubmissions(user = null, filters = {}) {
  let list = await listCollection(Submission, 'submissions', { newest: true })
  if (user && !isPrivilegedAdmin(user)) {
    list = list.filter((s) =>
      (s.companyOwnerUid && String(s.companyOwnerUid) === String(user.uid)) ||
      ((s.companyOwnerUid || s.companyId) && doesRecordBelongToCompany(s, user))
    )
  }
  const flagsFilter = String(filters.flags || '').trim()
  if (flagsFilter && flagsFilter.toLowerCase() !== 'all') {
    list = list.filter((s) => String(s.flags || '').toLowerCase() === flagsFilter.toLowerCase())
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((s) => `${s.candidateName || ''} ${s.testTitle || ''} ${s.flags || ''}`.toLowerCase().includes(q))
  }
  return list
}

export async function listMyAssessmentSubmissions(user = null, filters = {}) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const list = await listCollection(Submission, 'submissions', { newest: true })
  const userEmail = String(user.email || '').trim().toLowerCase()
  let mine = list.filter((s) => {
    if (s.candidateUid && String(s.candidateUid) === String(user.uid)) return true
    if (userEmail && s.candidateEmail && String(s.candidateEmail).trim().toLowerCase() === userEmail) return true
    return false
  })
  const testIdFilter = String(filters.testId || '').trim()
  if (testIdFilter && testIdFilter.toLowerCase() !== 'all') {
    mine = mine.filter((s) => String(s.testId || '') === testIdFilter)
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    mine = mine.filter((s) => `${s.testTitle || ''} ${s.status || ''} ${s.flags || ''}`.toLowerCase().includes(q))
  }
  return mine
}

export async function submitAssessmentAttempt(body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const [submissions, assessments, questions] = await Promise.all([
    listCollection(Submission, 'submissions', { newest: true }),
    listCollection(Assessment, 'assessments', { newest: false }),
    listCollection(Question, 'questions', { newest: false })
  ])
  const matchedAssessment = assessments.find((a) => String(a.id) === String(body.testId) || String(a._id) === String(body.testId)) || null
  const answers = body.answers && typeof body.answers === 'object' ? body.answers : {}
  const scopedQuestions = questions.filter((q) => String(q.testId || '') === String(body.testId))
  const evalQuestions = scopedQuestions.length > 0 ? scopedQuestions : questions

  const gradable = evalQuestions.filter((q) =>
    ['a', 'ans', 'correctAnswer', 'answer', 'correctOption'].some((k) => q[k] !== undefined && q[k] !== null)
  )

  let earnedScore = 0
  const maxScore = 100
  if (gradable.length > 0) {
    let correctCount = 0
    for (const qItem of gradable) {
      const qKey = String(qItem.id ?? qItem._id ?? '')
      const submittedRaw = answers[qKey] ?? answers[qItem.title]
      if (submittedRaw === undefined || submittedRaw === null || String(submittedRaw).trim() === '') continue
      const submittedVal = String(submittedRaw).trim()
      const expected = qItem.a ?? qItem.ans ?? qItem.correctAnswer ?? qItem.answer ?? qItem.correctOption
      const options = qItem.opts || qItem.options || qItem.o || []
      const expectedOptionText = (typeof expected === 'number' && Array.isArray(options) && options[expected] !== undefined)
        ? String(options[expected]).trim()
        : null
      if (submittedVal === String(expected).trim() || (expectedOptionText !== null && submittedVal === expectedOptionText)) {
        correctCount += 1
      }
    }
    const answeredCount = Object.values(answers).filter((v) => v !== undefined && v !== null && String(v).trim().length > 0).length
    const mcqScore = Math.round((correctCount / gradable.length) * 100)
    const freeformBoost = body.code && String(body.code).trim().length >= 30 ? 10 : 0
    earnedScore = Math.min(100, answeredCount > 0 ? Math.min(100, mcqScore + freeformBoost) : (freeformBoost ? 35 : 0))
  } else {
    const answerEntries = Object.values(answers).filter((v) => String(v ?? '').trim().length > 0)
    const codeLen = String(body.code || '').trim().length
    earnedScore = Math.min(100, Math.max(answerEntries.length > 0 ? 75 : 50, codeLen >= 80 ? 85 : 65))
  }

  const tabSwitches = Number(body.tabSwitches) || 0
  const maxId = submissions.reduce((m, item) => {
    const match = String(item.id || '').match(/(\d+)$/)
    return Math.max(m, match ? Number(match[1]) : 0)
  }, 100)

  const newSubmission = {
    id: `SUB-${maxId + 1}`,
    candidateUid: user.uid,
    candidateName: user.name || body.candidateName || 'Candidate',
    candidateEmail: user.email || '',
    testId: body.testId,
    testTitle: matchedAssessment?.title || body.testTitle || `Assessment #${body.testId}`,
    employer: matchedAssessment?.employer || matchedAssessment?.companyName || '7CodeArena',
    companyOwnerUid: matchedAssessment?.ownerUid || null,
    companyId: matchedAssessment?.companyId || null,
    answers,
    tabSwitches,
    flags: tabSwitches > 0 ? `${tabSwitches} Tab Switch(es)` : 'Clean',
    score: earnedScore,
    maxScore,
    submittedAt: new Date().toISOString(),
    date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    status: earnedScore >= 60 ? 'Passed' : 'Completed'
  }
  return createInCollection(Submission, 'submissions', newSubmission, { prepend: true })
}

export async function createAssessmentRecord(body = {}, user = null) {
  const list = await listAssessments()
  const maxId = list.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const newAssessment = {
    id: maxId + 1,
    ownerUid: user?.uid || null,
    companyId: user?.companyId || null,
    title: body.title || 'Coding & Technical Round',
    type: body.type || 'Coding (IDE)',
    employer: body.employer || user?.companyName || '7CodeArena Technologies Pvt. Ltd.',
    companyName: body.employer || user?.companyName || '7CodeArena Technologies Pvt. Ltd.',
    job: body.job || 'Software Engineer',
    mins: parseInt(body.mins || '60', 10),
    totalMarks: parseInt(body.totalMarks || '100', 10),
    cutoff: parseInt(body.cutoff || '40', 10),
    negativeMarking: body.negativeMarking || '0',
    deadline: body.deadline || '30 Nov 2026, 11:59 PM IST',
    attempts: body.attempts || '1 of 1',
    status: body.status || 'Assigned',
    skills: Array.isArray(body.skills) ? body.skills : ['React', 'JavaScript', 'DSA'],
    createdAt: new Date().toISOString()
  }
  return createInCollection(Assessment, 'assessments', newAssessment, { prepend: false })
}

export async function listDirectMessages(queryOrCandidateId, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const params = typeof queryOrCandidateId === 'object' && queryOrCandidateId !== null
    ? queryOrCandidateId
    : { candidateId: queryOrCandidateId }

  let msgs = await listCollection(Message, 'messages', { newest: false })

  if (!isPrivilegedAdmin(user)) {
    if (isRecruiterOrAdminRole(user.role)) {
      const { ownedAppIds } = await getRecruiterCompanyApplicantContext(user)
      msgs = msgs.filter(
        (msg) =>
          doesRecordBelongToCompany(msg, user) ||
          doesRecordBelongToUser(msg, user) ||
          (msg.applicationId && ownedAppIds?.has(String(msg.applicationId))) ||
          canAccessDemoRecord(msg, user)
      )
    } else {
      msgs = msgs.filter((msg) => doesRecordBelongToUser(msg, user))
    }
  }

  if (params.applicationId) {
    msgs = msgs.filter((msg) => sameId(msg.applicationId, params.applicationId))
  } else if (params.threadId) {
    msgs = msgs.filter((msg) => String(msg.threadId || '') === String(params.threadId))
  } else if (params.candidateId) {
    msgs = msgs.filter((msg) => sameId(msg.candidateId, params.candidateId))
  }
  const q = String(params.q || params.search || '').trim().toLowerCase()
  if (q) {
    msgs = msgs.filter((msg) => `${msg.text || ''} ${msg.senderName || ''}`.toLowerCase().includes(q))
  }
  return msgs
}

export async function createDirectMessageRecord(body = {}, user = null) {
  if (!user) throw new AppError('Authentication required.', 401)
  const existing = getLocalCollection('messages')
  const isRecruiter = isRecruiterOrAdminRole(user.role)

  const applicationId = body.applicationId || null
  if (isRecruiter && !isPrivilegedAdmin(user) && !applicationId && !body.candidateId && !body.recipientUid && !body.candidateUid) {
    throw new AppError('applicationId, candidateId, or an applicant recipientUid is required for recruiter messages.', 400)
  }

  let candidateUid = isPrivilegedAdmin(user) ? (body.candidateUid || null) : null
  let ownerUid = isPrivilegedAdmin(user)
    ? (body.ownerUid || user.uid)
    : (isRecruiter ? user.uid : null)
  let companyName = isRecruiter ? (user.companyName || '') : ''
  let companyId = isRecruiter ? (user.companyId || null) : null

  if (applicationId) {
    const apps = await listCollection(Application, 'applications')
    const matchedApp = apps.find((a) => sameId(a.id, applicationId) || sameId(a._id, applicationId))
    if (!matchedApp) throw new AppError('Referenced application not found.', 404)
    if (isRecruiter && !isPrivilegedAdmin(user)) {
      const { ownedAppIds } = await getRecruiterCompanyApplicantContext(user)
      if (!ownedAppIds?.has(String(matchedApp.id ?? matchedApp._id))) {
        throw new AppError('Access denied: cannot message applicant from another company.', 403)
      }
    }
    if (!isRecruiter && !doesRecordBelongToUser(matchedApp, user)) {
      throw new AppError('Access denied: cannot message on another user application.', 403)
    }
    candidateUid = candidateUid || matchedApp.userId || matchedApp.applicant || null
    ownerUid = ownerUid || matchedApp.companyOwnerUid || null
    companyName = companyName || matchedApp.company || ''
  } else if (body.candidateId && isRecruiter && !isPrivilegedAdmin(user)) {
    const targetCand = await findByAnyId(Candidate, 'candidates', parseInt(body.candidateId, 10))
    if (targetCand) {
      const { candidateEmails } = await getRecruiterCompanyApplicantContext(user)
      if (!canRecruiterAccessCandidate(targetCand, user, candidateEmails)) {
        throw new AppError('Access denied: cannot message candidate outside your company.', 403)
      }
      candidateUid = candidateUid || targetCand.ownerUid || targetCand.userId || null
    }
  } else if (isRecruiter && !isPrivilegedAdmin(user) && (body.recipientUid || body.candidateUid)) {
    const targetUid = String(body.recipientUid || body.candidateUid)
    const { candidateUids } = await getRecruiterCompanyApplicantContext(user)
    if (!candidateUids.has(targetUid)) {
      throw new AppError('Access denied: cannot message recipient outside your company applicants.', 403)
    }
    candidateUid = targetUid
  }

  if (!isRecruiter) {
    if (body.candidateUid && String(body.candidateUid) !== String(user.uid)) {
      throw new AppError('Access denied: cannot send messages as another candidate.', 403)
    }
    candidateUid = user.uid
  }

  const recipientUid = (isPrivilegedAdmin(user) ? body.recipientUid : null) || (isRecruiter ? candidateUid : ownerUid) || null
  const participantUids = [...new Set([user.uid, recipientUid, candidateUid, ownerUid].filter(Boolean).map(String))]

  const newMsg = {
    id: existing.length + 1,
    ownerUid,
    companyId,
    companyName,
    applicationId,
    threadId: body.threadId || (applicationId ? `app-${applicationId}` : candidateUid ? `user-${candidateUid}` : `cand-${body.candidateId || 1}`),
    senderId: user.uid,
    recipientUid,
    candidateUid,
    participantUids,
    sender: isRecruiter ? (body.sender || 'recruiter') : 'seeker',
    senderName: body.senderName || user.name || (isRecruiter ? 'Talent Team' : 'Candidate'),
    candidateId: Number(body.candidateId || 1) || body.candidateId || 1,
    text: body.text || 'Hello!',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    date: 'Today',
    read: false
  }
  const createdMsg = await createInCollection(Message, 'messages', newMsg, { prepend: false })
  const notifyTargetUid = recipientUid && String(recipientUid) !== String(user.uid)
    ? recipientUid
    : (isRecruiter ? candidateUid : ownerUid)
  if (notifyTargetUid && String(notifyTargetUid) !== String(user.uid)) {
    await emitNotification({
      recipientUid: notifyTargetUid,
      companyId: companyId || null,
      type: 'message',
      dedupKey: `msg:${createdMsg?.id ?? createdMsg?._id ?? newMsg.id}`,
      title: `New message from ${newMsg.senderName}: "${String(newMsg.text).slice(0, 72)}"`
    }).catch(() => {})
  }
  return createdMsg
}

export async function listCampusDrives(user = null, filters = {}) {
  const drives = await listCollection(CampusDrive, 'campusDrives', { newest: true })
  let list = drives.length ? drives : (ENV.ALLOW_DEMO_DATA ? DEFAULT_DRIVES : [])
  if (user && !isPrivilegedAdmin(user) && isRecruiterOrAdminRole(user.role)) {
    list = list.filter((d) => doesRecordBelongToCompany(d, user))
  }
  const modeFilter = String(filters.mode || '').trim()
  if (modeFilter && modeFilter.toLowerCase() !== 'all') {
    list = list.filter((d) => String(d.mode || '').toLowerCase() === modeFilter.toLowerCase())
  }
  const statusFilter = String(filters.status || '').trim()
  if (statusFilter && statusFilter.toLowerCase() !== 'all') {
    list = list.filter((d) => String(d.status || '').toLowerCase() === statusFilter.toLowerCase())
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((d) => `${d.title || ''} ${(d.colleges || []).join(' ')} ${(d.targetRoles || []).join(' ')}`.toLowerCase().includes(q))
  }
  return list
}

export async function createCampusDriveRecord(body = {}, user = null) {
  const list = await listCollection(CampusDrive, 'campusDrives', { newest: true })
  const maxId = list.reduce((m, drive) => Math.max(m, Number(drive.id) || 0), 0)
  const colleges = Array.isArray(body.colleges)
    ? body.colleges.filter(Boolean)
    : String(body.colleges || 'IIT Kharagpur').split(',').map((s) => s.trim()).filter(Boolean)
  const targetRoles = Array.isArray(body.targetRoles)
    ? body.targetRoles.filter(Boolean)
    : String(body.targetRoles || 'Software Engineer').split(',').map((s) => s.trim()).filter(Boolean)

  const newDrive = {
    id: maxId + 1,
    ownerUid: user?.uid || null,
    companyId: user?.companyId || null,
    companyName: user?.companyName || '',
    title: body.title || 'Campus Placement Drive',
    colleges,
    targetRoles,
    minCgpa: String(body.minCgpa || '7.0'),
    maxBacklogs: String(body.maxBacklogs || '0'),
    driveDate: body.driveDate || '2026-12-22',
    mode: body.mode || 'Online',
    status: body.status || 'Active',
    registeredStudents: parseInt(body.registeredStudents || '0', 10),
    currentRound: body.currentRound || 'Registration',
    rounds: Array.isArray(body.rounds) && body.rounds.length
      ? body.rounds
      : [
          { name: 'Registration', status: 'In Progress', count: 0 },
          { name: 'Coding Assessment', status: 'Upcoming', count: 0 },
          { name: 'Technical Interview', status: 'Upcoming', count: 0 },
          { name: 'HR & Offer', status: 'Upcoming', count: 0 }
        ],
    createdAt: new Date().toISOString()
  }
  return createInCollection(CampusDrive, 'campusDrives', newDrive, { prepend: true })
}

export async function updateCampusDriveRecord(id, body = {}, user = null) {
  const numericId = parseInt(id, 10)
  const existing = await findByAnyId(CampusDrive, 'campusDrives', numericId)
  if (!existing) throw new AppError('Campus drive not found', 404)
  if (user && !isPrivilegedAdmin(user)) {
    if ((!existing.ownerUid && !existing.companyId) || !doesRecordBelongToCompany(existing, user)) {
      throw new AppError('Access denied: campus drive belongs to another company.', 403)
    }
  }
  const allowedFields = [
    'title',
    'colleges',
    'targetRoles',
    'minCgpa',
    'maxBacklogs',
    'driveDate',
    'mode',
    'status',
    'currentRound',
    'registeredStudents',
    'rounds'
  ]
  const cleanUpdates = {}
  for (const field of allowedFields) {
    if (body[field] !== undefined) cleanUpdates[field] = body[field]
  }
  const updated = await updateByAnyId(CampusDrive, 'campusDrives', numericId, cleanUpdates)
  if (!updated) throw new AppError('Campus drive not found', 404)
  return updated
}

export async function getCompanyProfile(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  if (isConnected) {
    try {
      const ownCompany = await Company.findOne({ ownerUid: user.uid }).lean()
      if (ownCompany) return clean(ownCompany)
    } catch {}
  }
  const scoped = await getSetting(Setting, `company_${user.uid}`, null)
  if (scoped) return scoped
  return {
    ownerUid: user.uid,
    companyId: user.companyId || null,
    name: user.companyName || '',
    hrEmail: user.email || '',
    status: user.recruiterStatus === 'approved' ? 'Verified' : 'Pending',
    verified: user.recruiterStatus === 'approved'
  }
}

export async function updateCompanyProfile(body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const cleanUpdates = stripId(body)
  if (!isPrivilegedAdmin(user)) {
    delete cleanUpdates.verified
    delete cleanUpdates.status
    delete cleanUpdates.verificationSubmittedAt
    delete cleanUpdates.verificationDocName
    delete cleanUpdates.subscription
    delete cleanUpdates.companyId
    delete cleanUpdates.ownerUid
  }
  const current = await getCompanyProfile(user)
  const merged = {
    ...current,
    ...cleanUpdates,
    ownerUid: user.uid,
    companyId: current.companyId || user.companyId || null
  }

  if (isConnected) {
    try {
      await Company.findOneAndUpdate(
        { ownerUid: user.uid },
        { $set: merged },
        { new: true, upsert: true }
      )
    } catch {}
  }

  return setSetting(Setting, `company_${user.uid}`, merged)
}

export async function uploadCompanyLogoRecord(file = null, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  if (!file) throw new AppError('Logo image file is required.', 400)
  const stored = await saveUploadedFile(file, { kind: 'logo', prefix: 'logo' })
  return updateCompanyProfile(
    {
      logoUrl: stored.fileUrl,
      logoStorageProvider: stored.storageProvider,
      logoStorageKey: stored.storageKey
    },
    user
  )
}

export async function submitCompanyVerification(body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const current = await getCompanyProfile(user)
  const payload = {
    ...current,
    ownerUid: user.uid,
    companyId: current.companyId || user.companyId || null,
    name: body.name || current.name || user.companyName || 'Employer Workspace',
    website: body.website ?? current.website ?? '',
    hrEmail: body.hrEmail || current.hrEmail || user.email || '',
    registrationNumber: body.registrationNumber ?? current.registrationNumber ?? '',
    gstin: body.gstin ?? current.gstin ?? '',
    linkedin: body.linkedin ?? current.linkedin ?? '',
    verificationNotes: body.notes ?? current.verificationNotes ?? '',
    verificationDocName: body.documentName ?? current.verificationDocName ?? '',
    verified: false,
    status: 'Pending',
    verificationSubmittedAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      await Company.findOneAndUpdate(
        { ownerUid: user.uid },
        { $set: payload },
        { new: true, upsert: true }
      )
      await User.findOneAndUpdate(
        { uid: user.uid },
        { $set: { recruiterStatus: 'pending', companyName: payload.name } }
      )
    } catch {}
  }

  await emitNotification({
    recipientUid: user.uid,
    companyId: payload.companyId || null,
    type: 'verification',
    dedupKey: `company-verify:${user.uid}:${payload.verificationSubmittedAt}`,
    title: `Verification submitted for ${payload.name}`,
    email: payload.hrEmail
      ? {
          to: payload.hrEmail,
          template: 'verification',
          data: {
            recipientName: user.name || 'Recruiter',
            targetName: payload.name,
            status: 'Submitted for Review'
          }
        }
      : null
  }).catch(() => {})

  return setSetting(Setting, `company_${user.uid}`, payload)
}

export async function listNotifications(user = null, filters = {}) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(Notification, 'notifications', { newest: true })
  let list = isPrivilegedAdmin(user)
    ? all
    : all.filter((item) => item.recipientUid && String(item.recipientUid) === String(user.uid))
  const readFilter = String(filters.read || '').trim().toLowerCase()
  if (readFilter === 'unread' || readFilter === 'false') {
    list = list.filter((item) => !item.read)
  } else if (readFilter === 'read' || readFilter === 'true') {
    list = list.filter((item) => Boolean(item.read))
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((item) => `${item.title || ''} ${item.type || ''} ${item.time || ''}`.toLowerCase().includes(q))
  }
  return list
}

export async function setNotificationReadState(id, readState, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Notification, 'notifications', id)
  if (!existing) throw new AppError('Notification not found', 404)
  if (!isPrivilegedAdmin(user) && String(existing.recipientUid) !== String(user.uid)) {
    throw new AppError('Access denied: you can only modify your own notifications.', 403)
  }
  const updated = await updateByAnyId(Notification, 'notifications', id, { read: Boolean(readState) })
  if (!updated) throw new AppError('Notification not found', 404)
  return updated
}

export async function toggleNotificationRead(id, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Notification, 'notifications', id)
  if (!existing) throw new AppError('Notification not found', 404)
  if (!isPrivilegedAdmin(user) && String(existing.recipientUid) !== String(user.uid)) {
    throw new AppError('Access denied: you can only modify your own notifications.', 403)
  }
  const updated = await updateByAnyId(Notification, 'notifications', id, { read: !existing.read })
  if (!updated) throw new AppError('Notification not found', 404)
  return updated
}

export async function markAllNotificationsRead(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const filter = isPrivilegedAdmin(user) ? {} : { recipientUid: user.uid }
  if (isConnected) {
    try {
      await Notification.updateMany(filter, { $set: { read: true } }, { strict: false })
    } catch {}
  }
  const list = getLocalCollection('notifications').map((item) =>
    isPrivilegedAdmin(user) || String(item.recipientUid) === String(user.uid)
      ? { ...item, read: true }
      : item
  )
  saveLocalCollection('notifications', list)
  return listNotifications(user)
}

export async function deleteNotificationRecord(id, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Notification, 'notifications', id)
  if (!existing) throw new AppError('Notification not found', 404)
  if (!isPrivilegedAdmin(user) && String(existing.recipientUid) !== String(user.uid)) {
    throw new AppError('Access denied: you can only delete your own notifications.', 403)
  }
  return deleteByAnyId(Notification, 'notifications', id)
}

export async function listResumes(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(Resume, 'resumes', { newest: false })
  if (isPrivilegedAdmin(user)) return all
  return all.filter((r) => String(r.ownerUid) === String(user.uid))
}

export async function createResumeRecord(body = {}, file = null, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(Resume, 'resumes', { newest: false })
  const userList = all.filter((r) => String(r.ownerUid) === String(user.uid))
  const maxId = all.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const stored = file ? await saveUploadedFile(file, { kind: 'resume', prefix: 'resume' }) : null
  const sizeLabel = file
    ? `${(file.size / (1024 * 1024) >= 1 ? (file.size / (1024 * 1024)).toFixed(2) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB')}`
    : (body.size || '1.0 MB')
  const newResume = {
    id: maxId + 1,
    ownerUid: user.uid,
    name: stored?.originalName || file?.originalname || body.name || 'Resume_v1.pdf',
    size: sizeLabel,
    storageProvider: stored?.storageProvider || null,
    storageKey: stored?.storageKey || null,
    fileUrl: stored?.fileUrl || (body.fileUrl || null),
    mimeType: stored?.mimeType || file?.mimetype || 'application/pdf',
    uploaded: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    status: body.status || 'Verified',
    isDefault: Boolean(body.isDefault) || userList.length === 0,
    createdAt: new Date().toISOString()
  }
  return createInCollection(Resume, 'resumes', newResume, { prepend: false })
}

export async function setDefaultResumeRecord(id, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Resume, 'resumes', id)
  if (!existing) throw new AppError('Resume not found', 404)
  if (!isPrivilegedAdmin(user) && String(existing.ownerUid) !== String(user.uid)) {
    throw new AppError('Access denied: you can only modify your own resumes.', 403)
  }

  const targetOwnerUid = existing.ownerUid || user.uid
  if (isConnected) {
    try {
      await Resume.updateMany({ ownerUid: targetOwnerUid }, { $set: { isDefault: false } }, { strict: false })
    } catch {}
  }
  const local = getLocalCollection('resumes').map((item) => {
    if (String(item.ownerUid) !== String(targetOwnerUid)) return item
    return {
      ...item,
      isDefault: sameId(item.id, id) || sameId(item._id, id)
    }
  })
  saveLocalCollection('resumes', local)

  const updated = await updateByAnyId(Resume, 'resumes', id, { isDefault: true })
  return updated || local.find((r) => sameId(r.id, id) || sameId(r._id, id))
}

export async function deleteResumeRecord(id, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Resume, 'resumes', id)
  if (!existing) throw new AppError('Resume not found', 404)
  if (!isPrivilegedAdmin(user) && String(existing.ownerUid) !== String(user.uid)) {
    throw new AppError('Access denied: you can only delete your own resumes.', 403)
  }
  const deleted = await deleteByAnyId(Resume, 'resumes', id)
  if (!deleted) throw new AppError('Resume not found', 404)
  if (existing.storageKey) {
    await deleteStoredFile(existing.storageKey, { provider: existing.storageProvider || null }).catch(() => {})
  }
  return deleted
}

export async function listTickets(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(Ticket, 'tickets', { newest: true })
  if (isPrivilegedAdmin(user)) return all
  return all.filter((t) => t.ownerUid && String(t.ownerUid) === String(user.uid))
}

export async function createTicketRecord(body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const list = getLocalCollection('tickets')
  const detailsText = String(body.desc || body.details || '').trim()
  const newTicket = {
    id: `TK-${200 + list.length + 1}`,
    ownerUid: user.uid,
    userEmail: user.email || '',
    role: user.role || 'user',
    companyId: user.companyId || user.companyName || null,
    subject: body.subject || 'Support Request',
    category: body.category || 'General',
    status: 'Open',
    date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    desc: detailsText,
    details: detailsText
  }
  return createInCollection(Ticket, 'tickets', newTicket, { prepend: true })
}

export async function getCandidateProfileSetting(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const key = `profile_${user.uid}`
  const prof = await getSetting(Setting, key, null)
  const resolved = prof || {
    name: user.name || '',
    email: user.email || '',
    headline: user.work || '',
    city: user.location || '',
    skills: Array.isArray(user.skills) ? user.skills : [],
    education: {},
    experience: [],
    projects: [],
    links: {}
  }
  if (!resolved.publicSlug && resolved.name) {
    resolved.publicSlug = String(resolved.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  }
  return sanitizeUserPii(resolved)
}

export async function updateCandidateProfileSetting(body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const key = `profile_${user.uid}`
  const current = await getSetting(Setting, key, null) || await getCandidateProfileSetting(user)

  // Handle Aadhaar securely: only validate/encrypt when candidate supplies a new raw 12-digit number;
  // never overwrite existing encrypted Aadhaar when masked placeholder or empty string is posted.
  const incomingAadhaar = body.aadhaarNumber !== undefined ? String(body.aadhaarNumber).trim() : ''
  const nextPii = {}
  if (incomingAadhaar && !/^XXXX-XXXX-\d{4}$/i.test(incomingAadhaar)) {
    const digitsOnly = incomingAadhaar.replace(/\D/g, '')
    if (!/^\d{12}$/.test(digitsOnly)) {
      throw new AppError('Aadhaar number must be exactly 12 digits.', 400)
    }
    nextPii.aadhaarEncrypted = encryptPiiValue(digitsOnly)
    nextPii.aadhaarMasked = maskAadhaarNumber(digitsOnly)
    nextPii.aadhaarNumber = nextPii.aadhaarMasked
    nextPii.hasAadhaar = true
  }

  const allowedProfileFields = [
    'name',
    'email',
    'headline',
    'city',
    'preferredLocations',
    'mobile',
    'phone',
    'about',
    'skills',
    'education',
    'links',
    'projects',
    'experience',
    'publicSlug'
  ]
  const safeUpdates = {}
  for (const field of allowedProfileFields) {
    if (body[field] !== undefined) safeUpdates[field] = body[field]
  }

  const mergedName = safeUpdates.name || current.name || user.name || 'Candidate'
  const slugBase = safeUpdates.publicSlug || current.publicSlug || mergedName
  const publicSlug = String(slugBase).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

  const profileToSave = {
    ...current,
    ...safeUpdates,
    ...nextPii,
    ownerUid: user.uid,
    publicSlug
  }

  await setSetting(Setting, key, profileToSave)

  return sanitizeUserPii(profileToSave)
}

export async function getJobseekerSimpleStats(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const [allApps, allInterviews] = await Promise.all([
    listCollection(Application, 'applications'),
    listCollection(Interview, 'interviews')
  ])
  const apps = allApps.filter((a) => doesRecordBelongToUser(a, user))
  const interviews = allInterviews.filter((i) => doesRecordBelongToUser(i, user))
  return {
    applied: apps.length,
    underReview: apps.filter((a) => a.status === 'Applied' || a.status === 'Under Review').length,
    shortlisted: apps.filter((a) => a.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter((i) => i.status === 'Scheduled').length
  }
}

export async function getRecruiterSimpleStats(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const [allJobs, allCands, allInterviews] = await Promise.all([
    listCollection(Job, 'jobs'),
    listCollection(Candidate, 'candidates', { newest: false }),
    listCollection(Interview, 'interviews')
  ])
  const jobs = isPrivilegedAdmin(user) ? allJobs : allJobs.filter((j) => doesJobBelongToRecruiter(j, user))
  const interviews = isPrivilegedAdmin(user) ? allInterviews : allInterviews.filter((i) => doesRecordBelongToCompany(i, user))
  const cands = isPrivilegedAdmin(user)
    ? allCands
    : allCands.filter((c) => canRecruiterAccessCandidate(c, user))
  return {
    activeJobs: jobs.filter((j) => j.status === 'Active' || j.isActive).length,
    totalCandidates: cands.length,
    shortlisted: cands.filter((c) => c.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter((i) => i.status === 'Scheduled').length
  }
}

export async function buildRecruiterOverview(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const adminAll = isPrivilegedAdmin(user)
  const [rawJobs, rawCandidates, rawApplications, rawInterviews, rawAssessments, rawSubmissions, rawNotifications, rawCampusDrives] =
    await Promise.all([
      listCollection(Job, 'jobs'),
      listCollection(Candidate, 'candidates', { newest: false }),
      listCollection(Application, 'applications'),
      listCollection(Interview, 'interviews'),
      listCollection(Assessment, 'assessments', { newest: false }),
      listCollection(Submission, 'submissions'),
      listCollection(Notification, 'notifications'),
      listCampusDrives(user)
    ])

  const jobs = adminAll ? rawJobs : rawJobs.filter((j) => doesJobBelongToRecruiter(j, user))
  const ownedJobIds = new Set(jobs.flatMap((j) => [j.id, j._id].filter((v) => v !== undefined && v !== null).map(String)))
  const userCompany = String(user.companyName || '').trim().toLowerCase()
  const applications = sanitizeApplicationsList(
    adminAll
      ? rawApplications
      : rawApplications.filter((a) => {
          const jid = a.jobId ?? a.job
          return (jid !== undefined && jid !== null && ownedJobIds.has(String(jid))) ||
            (userCompany && String(a.company || '').trim().toLowerCase() === userCompany)
        })
  )
  const appEmails = new Set(applications.flatMap((a) => [a.email, a.candidateEmail].filter(Boolean).map((e) => String(e).toLowerCase())))
  const candidates = adminAll
    ? rawCandidates
    : rawCandidates.filter((c) => canRecruiterAccessCandidate(c, user, appEmails))
  const interviews = adminAll ? rawInterviews : rawInterviews.filter((i) => doesRecordBelongToCompany(i, user))
  const assessments = adminAll ? rawAssessments : rawAssessments.filter((a) => !a.ownerUid || doesRecordBelongToCompany(a, user))
  const submissions = adminAll ? rawSubmissions : rawSubmissions.filter((s) => !s.companyOwnerUid || doesRecordBelongToCompany(s, user))
  const notifications = adminAll
    ? rawNotifications
    : rawNotifications.filter((n) => n.recipientUid && String(n.recipientUid) === String(user.uid))
  const campusDrives = rawCampusDrives

  const enrichedJobs = jobs.map((j) => withExpiryMetadata(j))
  const activeJobsList = enrichedJobs.filter((j) => j.effectiveStatus === 'Active')
  const expiringSoonJobs = enrichedJobs.filter((j) => Boolean(j.expiringSoon))
  const shortlistedList = candidates.filter((c) => c.status === 'Shortlisted')
  const hiredList = candidates.filter((c) => c.status === 'Hired' || c.status === 'Selected')
  const pendingReviewList = candidates.filter((c) =>
    ['new', 'under review', 'pending'].includes((c.status || '').toLowerCase())
  )
  const scheduledInterviews = interviews.filter((i) =>
    ['scheduled', 'confirmed'].includes((i.status || 'Scheduled').toLowerCase())
  )

  const totalPortalAppsVolume = jobs.reduce((sum, j) => sum + (Number(j.apps) || 0), 0)
  const appliedCount = candidates.length
  const screeningCount = candidates.filter((c) => c.status !== 'Rejected').length
  const assessmentCount = new Set(submissions.map((s) => s.candidateId || s.candidateName).filter(Boolean)).size
  const interviewCount = new Set(interviews.map((i) => i.name || i.candidateId).filter(Boolean)).size
  const selectedCount = candidates.filter((c) => ['Shortlisted', 'Selected', 'Hired'].includes(c.status)).length
  const hiredCount = hiredList.length

  const rawStages = [
    { stage: 'Applied', filterKey: 'All', count: appliedCount },
    { stage: 'Screening', filterKey: 'Under review', count: screeningCount },
    { stage: 'Assessment', filterKey: 'All', count: assessmentCount },
    { stage: 'Interview', filterKey: 'Shortlisted', count: interviewCount },
    { stage: 'Selected', filterKey: 'Shortlisted', count: selectedCount },
    { stage: 'Hired', filterKey: 'Hired', count: hiredCount }
  ]

  const funnel = rawStages.map((item, idx) => {
    const prev = idx > 0 ? rawStages[idx - 1].count : item.count
    const conversionRate = appliedCount > 0 ? Math.round((item.count / appliedCount) * 100) : 0
    const dropOffRate = idx === 0 ? 0 : prev > 0 ? Math.max(0, Math.round(((prev - item.count) / prev) * 100)) : 0
    return { ...item, conversionRate, dropOffRate, stageProgress: conversionRate }
  })

  const statusBreakdown = {
    active: activeJobsList.length,
    expiringSoon: expiringSoonJobs.length,
    paused: enrichedJobs.filter((j) => j.effectiveStatus === 'Paused').length,
    draft: enrichedJobs.filter((j) => j.effectiveStatus === 'Draft').length,
    pending: enrichedJobs.filter((j) => j.effectiveStatus === 'Pending').length,
    expired: enrichedJobs.filter((j) => j.effectiveStatus === 'Expired').length,
    closed: enrichedJobs.filter((j) => j.effectiveStatus === 'Closed').length
  }

  const topJobs = [...jobs]
    .sort((a, b) => (Number(b.apps) || 0) - (Number(a.apps) || 0))
    .slice(0, 6)
    .map((j) => {
      const views = Number(j.views) || 0
      const apps = Number(j.apps) || 0
      const conversionRate = views > 0 ? Number(((apps / views) * 100).toFixed(1)) : null
      return {
        id: j.id,
        title: j.title,
        company: j.company,
        dept: j.dept || j.category,
        type: j.type,
        mode: j.mode,
        status: j.status,
        apps,
        views,
        conversionRate,
        deadline: j.deadline
      }
    })

  const upcomingActivities = [
    ...interviews.map((i) => ({
      id: `int-${i.id || i.name}`,
      category: 'interview',
      title: `${i.name} · ${i.round}`,
      subtitle: `${i.role || 'Candidate'} (${i.mode})`,
      date: i.date || 'Today',
      time: i.time || '10:00',
      badge: i.status || 'Scheduled',
      route: '/interviews'
    })),
    ...pendingReviewList.slice(0, 3).map((c) => ({
      id: `rev-${c.id}`,
      category: 'review',
      title: `Review application: ${c.name}`,
      subtitle: `${c.role}${c.ai ? ` · AI Match ${c.ai}%` : ''}`,
      date: 'Pending',
      time: c.status,
      badge: 'Action needed',
      route: '/applicants'
    })),
    ...assessments.slice(0, 3).map((a) => ({
      id: `ass-${a.id}`,
      category: 'assessment',
      title: `Assessment deadline: ${a.title}`,
      subtitle: `${a.job} · ${a.mins} mins`,
      date: a.deadline || 'Upcoming',
      time: a.status,
      badge: 'Assessment',
      route: '/assessments'
    })),
    ...activeJobsList
      .filter((j) => j.deadline && j.deadline !== '—')
      .slice(0, 2)
      .map((j) => ({
        id: `exp-${j.id}`,
        category: 'expiry',
        title: `Job expiry watch: ${j.title}`,
        subtitle: `${j.apps || 0} applicants · ${j.loc}`,
        date: j.deadline,
        time: j.status,
        badge: 'Deadline',
        route: '/jobs'
      }))
  ]

  return {
    kpis: {
      activeJobs: activeJobsList.length,
      totalJobs: jobs.length,
      totalApplicants: candidates.length,
      portalApplicationsCount: applications.length,
      totalJobAppsVolume: totalPortalAppsVolume,
      shortlisted: shortlistedList.length,
      interviewsScheduled: scheduledInterviews.length,
      totalInterviews: interviews.length,
      hired: hiredCount,
      selected: selectedCount,
      pendingReviews: pendingReviewList.length
    },
    funnel,
    jobPerformance: { statusBreakdown, topJobs },
    upcomingActivities,
    assessmentsSummary: {
      totalAssessments: assessments.length,
      totalSubmissions: submissions.length,
      cleanSubmissions: submissions.filter((s) => s.flags === 'Clean').length,
      flaggedSubmissions: submissions.filter((s) => s.flags && s.flags !== 'Clean').length,
      avgScore: submissions.length
        ? Math.round(submissions.reduce((sum, item) => sum + (Number(item.score) || 0), 0) / submissions.length)
        : 0
    },
    campusDrivesCount: campusDrives.length,
    unreadNotificationsCount: notifications.filter((n) => !n.read).length
  }
}

export async function buildSeekerOverview(user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const [jobs, allApps, allInterviews, assessments, allNotifs, allResumes, allAlerts] = await Promise.all([
    listCollection(Job, 'jobs'),
    listCollection(Application, 'applications'),
    listCollection(Interview, 'interviews'),
    listCollection(Assessment, 'assessments', { newest: false }),
    listCollection(Notification, 'notifications'),
    listCollection(Resume, 'resumes', { newest: false }),
    listCollection(JobAlert, 'jobAlerts')
  ])

  const applications = sanitizeApplicationsList(allApps.filter((a) => doesRecordBelongToUser(a, user)))
  const interviews = allInterviews.filter((i) => doesRecordBelongToUser(i, user))
  const notifications = allNotifs.filter((n) => n.recipientUid && String(n.recipientUid) === String(user.uid))
  const resumes = allResumes.filter((r) => String(r.ownerUid) === String(user.uid))
  const alerts = allAlerts.filter((a) => String(a.userId) === String(user.uid))

  const profile = await getCandidateProfileSetting(user)
  const savedJobsIds = await getSetting(Setting, `savedJobs_${user.uid}`, [])

  const checklist = [
    { key: 'contact', label: 'Contact & headline details', done: Boolean(profile.name && profile.email && profile.headline) },
    { key: 'education', label: 'Education & CGPA added', done: Boolean(profile.education?.college && profile.education?.degree) },
    { key: 'skills', label: 'Technical skills (3+)', done: Array.isArray(profile.skills) && profile.skills.length >= 3 },
    { key: 'experience', label: 'Work / internship experience', done: Array.isArray(profile.experience) && profile.experience.length > 0 },
    { key: 'projects', label: 'Projects & live demos', done: Array.isArray(profile.projects) && profile.projects.length > 0 },
    { key: 'links', label: 'GitHub & LinkedIn links', done: Boolean(profile.links?.github || profile.links?.linkedin) },
    { key: 'resume', label: 'Resume uploaded', done: resumes.length > 0 }
  ]
  const doneCount = checklist.filter((item) => item.done).length
  const profileCompletion = Math.round((doneCount / checklist.length) * 100)

  const hasProjects = Array.isArray(profile.projects) && profile.projects.length > 0
  const hasResumeData = resumes.length > 0 || (Array.isArray(profile.skills) && profile.skills.length > 0) || hasProjects
  let resumeScore = null
  const scoreParts = []
  if (hasResumeData) {
    let rawScore = 0
    if (resumes.length > 0) { rawScore += 35; scoreParts.push('resume uploaded') }
    if (profile.name && profile.email && profile.headline) { rawScore += 15; scoreParts.push('complete contact & headline') }
    if (Array.isArray(profile.skills) && profile.skills.length >= 4) { rawScore += 20; scoreParts.push('4+ verified skills') }
    else if (Array.isArray(profile.skills) && profile.skills.length > 0) { rawScore += 10; scoreParts.push('skills listed') }
    if (hasProjects) { rawScore += 15; scoreParts.push('projects added') }
    if (profile.links?.github || profile.links?.portfolio || profile.links?.linkedin) { rawScore += 15; scoreParts.push('portfolio links') }
    resumeScore = Math.min(100, rawScore)
  }
  const atsExplanation = hasResumeData
    ? `Rule-based ATS score computed from ${scoreParts.join(', ')}.`
    : 'Upload a resume or add skills/projects to compute your rule-based ATS score.'

  const rawProfileName = String(profile.name || '').trim()
  const rawUserName = String(user.name || '').trim()
  const resolvedDisplayName =
    (rawProfileName && rawProfileName.toLowerCase() !== 'user' ? rawProfileName : '') ||
    (rawUserName && rawUserName.toLowerCase() !== 'user' ? rawUserName : '') ||
    String(user.email || '').split('@')[0] ||
    'Member'

  const userSkills = (profile.skills || []).map((s) => String(s).toLowerCase())
  const prefLocs = String(profile.preferredLocations || profile.city || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const activeJobs = jobs.map((j) => withExpiryMetadata(j)).filter((j) => isJobPubliclyVisible(j))
  const recommendedJobs = activeJobs
    .map((j) => {
      const jobSkills = (j.skills || []).map((s) => String(s).toLowerCase())
      const matchedSkills = (j.skills || []).filter((sk) =>
        userSkills.some((us) => sk.toLowerCase().includes(us) || us.includes(sk.toLowerCase()))
      )
      const missingSkills = (j.skills || []).filter((sk) => !matchedSkills.includes(sk))
      const skillScore = jobSkills.length ? Math.round((matchedSkills.length / jobSkills.length) * 65) : 35
      const locMatch = prefLocs.some(
        (pl) =>
          (j.loc || '').toLowerCase().includes(pl) ||
          (j.mode || '').toLowerCase().includes(pl) ||
          (j.mode || '').toLowerCase() === 'remote'
      )
      const matchScore = Math.min(99, skillScore + (locMatch ? 20 : 8) + (j.verified ? 15 : 5))
      const reasons = []
      if (matchedSkills.length) reasons.push(`Matches your ${matchedSkills.slice(0, 3).join(', ')} skill(s)`)
      if ((j.mode || '').toLowerCase() === 'remote' || locMatch) reasons.push(`Fits ${j.loc} (${j.mode}) preference`)
      if (j.verified) reasons.push('Verified employer')

      return {
        ...j,
        matchScore,
        matchedSkills,
        missingSkills,
        matchReason: reasons.join(' · ') || j.why || 'Aligned with your profile'
      }
    })
    .sort((a, b) => b.matchScore - a.matchScore)

  const missingSkillFreq = new Map()
  activeJobs.forEach((j) => {
    (j.skills || []).forEach((sk) => {
      const low = sk.toLowerCase()
      if (!userSkills.some((us) => low.includes(us) || us.includes(low))) {
        missingSkillFreq.set(sk, (missingSkillFreq.get(sk) || 0) + 1)
      }
    })
  })
  const recommendedSkillsToLearn = Array.from(missingSkillFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([skill, demandCount]) => ({ skill, demandCount }))

  return {
    profileSummary: {
      name: resolvedDisplayName,
      headline: profile.headline || 'Software Engineer',
      city: profile.city || '',
      college: profile.education?.college || '',
      skills: profile.skills || [],
      completion: profileCompletion,
      checklist,
      resumeScore,
      hasResumeData,
      atsExplanation,
      aiEngine: 'rule-based',
      resumesCount: resumes.length
    },
    applicationStats: {
      total: applications.length,
      applied: applications.filter((a) => a.status === 'Applied').length,
      underReview: applications.filter((a) => a.status === 'Under Review').length,
      shortlisted: applications.filter((a) => a.status === 'Shortlisted').length,
      interview: applications.filter((a) => (a.status || '').toLowerCase().includes('interview')).length,
      selected: applications.filter((a) => ['Selected', 'Offer Released', 'Hired'].includes(a.status)).length,
      rejected: applications.filter((a) => a.status === 'Rejected').length,
      savedCount: Array.isArray(savedJobsIds) ? savedJobsIds.length : 0
    },
    recommendedJobs: recommendedJobs.slice(0, 6),
    upcomingInterviews: interviews,
    pendingAssessments: assessments.filter((a) => a.status !== 'Evaluated'),
    recommendedSkillsToLearn,
    recentActivities: [
      ...applications.slice(0, 3).map((a) => ({
        id: `app-${a.id}`,
        type: 'application',
        title: `Application ${a.status}: ${a.role}`,
        subtitle: `${a.company} · Updated ${a.updated || a.applied}`,
        time: a.applied || 'Recent'
      })),
      ...notifications.slice(0, 3).map((n) => ({
        id: `notif-${n.id}`,
        type: 'notification',
        title: n.title,
        subtitle: n.read ? 'Read' : 'Unread alert',
        time: n.time || 'Just now'
      }))
    ],
    alertsCount: alerts.length,
    unreadNotificationsCount: notifications.filter((n) => !n.read).length
  }
}
