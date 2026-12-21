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
  stripId
} from '../utils/helpers.js'
import { createInCollection, findByAnyId, listCollection, sameId, updateByAnyId, deleteByAnyId } from './storageService.js'
import { isJobPubliclyVisible, withExpiryMetadata } from '../utils/jobExpiry.js'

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

export async function listCandidates(filters = {}) {
  let list = await listCollection(Candidate, 'candidates', { newest: false })
  const { status, q } = filters
  if (status && status !== 'All') {
    list = list.filter((cand) => String(cand.status).toLowerCase() === status.toLowerCase())
  }
  if (q && q.trim()) {
    const query = q.toLowerCase()
    list = list.filter((cand) =>
      `${cand.name || ''} ${cand.role || ''} ${cand.college || ''} ${Object.keys(cand.skills || {}).join(' ')}`
        .toLowerCase()
        .includes(query)
    )
  }
  return list
}

export async function getCandidateDetails(id) {
  const numericId = parseInt(id, 10)
  const cand = await findByAnyId(Candidate, 'candidates', numericId)
  if (!cand) throw new AppError('Candidate not found', 404)
  return cand
}

export async function updateCandidateDetails(id, body = {}) {
  const numericId = parseInt(id, 10)
  const cleanUpdates = stripId(body)
  const updated = await updateByAnyId(Candidate, 'candidates', numericId, cleanUpdates)
  if (!updated) throw new AppError('Candidate not found', 404)

  if (cleanUpdates.status && numericId === 1) {
    const nextStep = STATUS_MESSAGES[cleanUpdates.status] || 'Reviewing submission'
    if (isConnected) {
      try {
        await Application.updateMany({ candidateId: 1 }, { $set: { status: cleanUpdates.status, next: nextStep, updated: 'Today' } }, { strict: false })
        await Notification.create({
          id: Date.now(),
          title: `Application status updated: You are now ${cleanUpdates.status}`,
          read: false,
          time: 'Just now'
        })
      } catch {}
    } else {
      const apps = getLocalCollection('applications').map((app) =>
        app.candidateId === 1 ? { ...app, status: cleanUpdates.status, next: nextStep, updated: 'Today' } : app
      )
      saveLocalCollection('applications', apps)
    }
  }
  return updated
}

export async function listInterviews() {
  return listCollection(Interview, 'interviews', { newest: true })
}

export async function createInterviewRecord(body = {}) {
  const list = await listCollection(Interview, 'interviews', { newest: true })
  const maxId = list.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const newInterview = {
    id: maxId + 1,
    candidateId: body.candidateId || 1,
    applicationId: body.applicationId || null,
    name: body.name || 'Candidate',
    role: body.role || body.jobTitle || 'Software Engineer',
    jobTitle: body.jobTitle || body.role || 'Software Engineer',
    company: body.company || '7CodeArena Partner',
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
  try {
    const notifs = await listNotifications()
    const maxNotifId = notifs.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0)
    await createInCollection(Notification, 'notifications', {
      id: maxNotifId + 1,
      title: `Interview scheduled: ${newInterview.name} · ${newInterview.round} (${newInterview.date})`,
      read: false,
      time: 'Just now'
    }, { prepend: true })
  } catch {}
  return created
}

export async function updateInterviewRecord(id, body = {}) {
  const updated = await updateByAnyId(Interview, 'interviews', parseInt(id, 10), body)
  if (!updated) throw new AppError('Interview not found', 404)
  return updated
}

export async function respondToInterviewRecord(id, body = {}) {
  const allowedStatuses = new Set(['Confirmed', 'Reschedule requested', 'Scheduled'])
  const updates = {}
  if (body.status) {
    if (!allowedStatuses.has(body.status)) {
      throw new AppError('Invalid candidate interview response status', 400)
    }
    updates.status = body.status
  }
  if (typeof body.candidateNote === 'string') {
    updates.candidateNote = body.candidateNote.trim().slice(0, 500)
  }
  const updated = await updateByAnyId(Interview, 'interviews', parseInt(id, 10), updates)
  if (!updated) throw new AppError('Interview not found', 404)
  return updated
}

export async function listAssessments() {
  return listCollection(Assessment, 'assessments', { newest: false })
}

export async function listAssessmentQuestions() {
  return listCollection(Question, 'questions', { newest: false })
}

export async function listAssessmentSubmissions() {
  return listCollection(Submission, 'submissions', { newest: true })
}

export async function submitAssessmentAttempt(body = {}) {
  const submissions = getLocalCollection('submissions')
  const newSubmission = {
    id: `SUB-${100 + submissions.length + 1}`,
    testId: body.testId,
    answers: body.answers || {},
    tabSwitches: body.tabSwitches || 0,
    score: Math.floor(70 + Math.random() * 25),
    date: 'Today',
    status: 'Completed'
  }
  return createInCollection(Submission, 'submissions', newSubmission, { prepend: true })
}

export async function createAssessmentRecord(body = {}) {
  const list = await listAssessments()
  const maxId = list.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const newAssessment = {
    id: maxId + 1,
    title: body.title || 'Coding & Technical Round',
    type: body.type || 'Coding (IDE)',
    employer: body.employer || '7CodeArena Technologies Pvt. Ltd.',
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

export async function listDirectMessages(candidateId) {
  let msgs = await listCollection(Message, 'messages', { newest: false })
  if (candidateId) {
    msgs = msgs.filter((msg) => sameId(msg.candidateId, candidateId))
  }
  return msgs
}

export async function createDirectMessageRecord(body = {}, user = null) {
  const existing = getLocalCollection('messages')
  const newMsg = {
    id: existing.length + 1,
    senderId: user?.uid || user?._id || null,
    sender: body.sender || 'recruiter',
    senderName: body.senderName || user?.name || (body.sender === 'seeker' ? 'Candidate' : 'Talent Team'),
    candidateId: Number(body.candidateId || 1) || body.candidateId || 1,
    text: body.text || 'Hello!',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    date: 'Today',
    read: false
  }
  return createInCollection(Message, 'messages', newMsg, { prepend: false })
}

export async function listCampusDrives() {
  const drives = await listCollection(CampusDrive, 'campusDrives', { newest: true })
  return drives.length ? drives : DEFAULT_DRIVES
}

export async function createCampusDriveRecord(body = {}) {
  const list = await listCampusDrives()
  const maxId = list.reduce((m, drive) => Math.max(m, Number(drive.id) || 0), 0)
  const colleges = Array.isArray(body.colleges)
    ? body.colleges.filter(Boolean)
    : String(body.colleges || 'IIT Kharagpur').split(',').map((s) => s.trim()).filter(Boolean)
  const targetRoles = Array.isArray(body.targetRoles)
    ? body.targetRoles.filter(Boolean)
    : String(body.targetRoles || 'Software Engineer').split(',').map((s) => s.trim()).filter(Boolean)

  const newDrive = {
    id: maxId + 1,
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

export async function updateCampusDriveRecord(id, body = {}) {
  const updated = await updateByAnyId(CampusDrive, 'campusDrives', parseInt(id, 10), body)
  if (!updated) throw new AppError('Campus drive not found', 404)
  return updated
}

export async function getCompanyProfile(user = null) {
  if (isConnected && user?.uid) {
    try {
      const ownCompany = await Company.findOne({ ownerUid: user.uid }).lean()
      if (ownCompany) return clean(ownCompany)
    } catch {}
  }
  return getSetting(Setting, 'company', {})
}

export async function updateCompanyProfile(body = {}, user = null) {
  const cleanUpdates = stripId(body)
  const current = await getSetting(Setting, 'company', {})
  const merged = { ...current, ...cleanUpdates }

  if (isConnected && user?.uid) {
    try {
      await Company.findOneAndUpdate(
        { ownerUid: user.uid },
        { $set: { ...merged, ownerUid: user.uid } },
        { new: true, upsert: true }
      )
    } catch {}
  }

  return setSetting(Setting, 'company', merged)
}

export async function submitCompanyVerification(body = {}, user = null) {
  const current = await getCompanyProfile(user)
  const payload = {
    ...current,
    name: body.name || current.name || user?.companyName || 'Employer Workspace',
    website: body.website ?? current.website ?? '',
    hrEmail: body.hrEmail || current.hrEmail || user?.email || '',
    registrationNumber: body.registrationNumber ?? current.registrationNumber ?? '',
    gstin: body.gstin ?? current.gstin ?? '',
    linkedin: body.linkedin ?? current.linkedin ?? '',
    verificationNotes: body.notes ?? current.verificationNotes ?? '',
    verificationDocName: body.documentName ?? current.verificationDocName ?? '',
    verified: false,
    status: 'Pending',
    verificationSubmittedAt: new Date().toISOString()
  }

  if (isConnected && user?.uid) {
    try {
      await Company.findOneAndUpdate(
        { ownerUid: user.uid },
        { $set: { ...payload, ownerUid: user.uid } },
        { new: true, upsert: true }
      )
      await User.findOneAndUpdate(
        { uid: user.uid },
        { $set: { recruiterStatus: 'pending', companyName: payload.name } }
      )
    } catch {}
  }

  try {
    const notifs = await listNotifications()
    const maxNotifId = notifs.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0)
    await createInCollection(Notification, 'notifications', {
      id: maxNotifId + 1,
      title: `Verification submitted for ${payload.name}`,
      read: false,
      time: 'Just now'
    }, { prepend: true })
  } catch {}

  return setSetting(Setting, 'company', payload)
}

export async function listNotifications() {
  return listCollection(Notification, 'notifications', { newest: true })
}

export async function toggleNotificationRead(id) {
  const numericId = parseInt(id, 10)
  if (isConnected) {
    try {
      const doc = await Notification.findOne({ id: numericId })
      if (doc) {
        doc.set('read', !doc.get('read'))
        await doc.save()
        return clean(doc)
      }
    } catch {}
  }
  const list = getLocalCollection('notifications')
  const notif = list.find((item) => item.id === numericId)
  if (!notif) throw new AppError('Notification not found', 404)
  notif.read = !notif.read
  saveLocalCollection('notifications', list)
  return notif
}

export async function markAllNotificationsRead() {
  if (isConnected) {
    try {
      await Notification.updateMany({}, { $set: { read: true } }, { strict: false })
    } catch {}
  }
  const list = getLocalCollection('notifications').map((item) => ({ ...item, read: true }))
  saveLocalCollection('notifications', list)
  return list
}

export async function listResumes() {
  return listCollection(Resume, 'resumes', { newest: false })
}

export async function createResumeRecord(body = {}, file = null, user = null) {
  const list = await listResumes()
  const maxId = list.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const sizeLabel = file
    ? `${(file.size / (1024 * 1024) >= 1 ? (file.size / (1024 * 1024)).toFixed(2) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB')}`
    : (body.size || '1.0 MB')
  const newResume = {
    id: maxId + 1,
    ownerUid: user?.uid || null,
    name: file?.originalname || body.name || 'Resume_v1.pdf',
    size: sizeLabel,
    fileUrl: file ? `/uploads/applications/${file.filename}` : (body.fileUrl || null),
    mimeType: file?.mimetype || 'application/pdf',
    uploaded: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    status: body.status || 'Verified',
    isDefault: Boolean(body.isDefault) || list.length === 0,
    createdAt: new Date().toISOString()
  }
  return createInCollection(Resume, 'resumes', newResume, { prepend: false })
}

export async function setDefaultResumeRecord(id) {
  const numericId = parseInt(id, 10)
  const list = await listResumes()
  const exists = list.some((r) => Number(r.id) === numericId || sameId(r.id, id) || sameId(r._id, id))
  if (!exists) throw new AppError('Resume not found', 404)

  if (isConnected) {
    try {
      await Resume.updateMany({}, { $set: { isDefault: false } }, { strict: false })
    } catch {}
  }
  const local = getLocalCollection('resumes').map((item) => ({
    ...item,
    isDefault: Number(item.id) === numericId || sameId(item.id, id)
  }))
  saveLocalCollection('resumes', local)

  const updated = await updateByAnyId(Resume, 'resumes', numericId, { isDefault: true })
  return updated || local.find((r) => r.isDefault)
}

export async function deleteResumeRecord(id) {
  const deleted = await deleteByAnyId(Resume, 'resumes', id)
  if (!deleted) throw new AppError('Resume not found', 404)
  return deleted
}

export async function listTickets() {
  return listCollection(Ticket, 'tickets', { newest: true })
}

export async function createTicketRecord(body = {}) {
  const list = getLocalCollection('tickets')
  const newTicket = {
    id: `TK-${200 + list.length + 1}`,
    subject: body.subject || 'Support Request',
    category: body.category || 'General',
    status: 'Open',
    date: 'Today',
    desc: body.desc || ''
  }
  return createInCollection(Ticket, 'tickets', newTicket, { prepend: true })
}

export async function getCandidateProfileSetting() {
  const prof = await getSetting(Setting, 'profile', {})
  if (!prof.publicSlug && prof.name) {
    prof.publicSlug = String(prof.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  }
  return prof
}

export async function updateCandidateProfileSetting(body = {}) {
  const cleanBody = stripId(body)
  const current = await getSetting(Setting, 'profile', {})
  const mergedName = cleanBody.name || current.name || 'Aarav Mehta'
  const slugBase = cleanBody.publicSlug || current.publicSlug || mergedName
  const publicSlug = String(slugBase).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

  const profile = await setSetting(Setting, 'profile', {
    ...current,
    ...cleanBody,
    publicSlug
  })

  const candSet = {}
  if (cleanBody.name) candSet.name = cleanBody.name
  if (cleanBody.headline) candSet.role = cleanBody.headline
  if (cleanBody.education?.cgpa) candSet.cgpa = parseFloat(cleanBody.education.cgpa)
  if (cleanBody.education?.college) candSet.college = cleanBody.education.college
  if (Array.isArray(cleanBody.skills)) candSet.skills = cleanBody.skills
  if (cleanBody.links) candSet.links = cleanBody.links
  if (cleanBody.projects) candSet.projects = cleanBody.projects
  if (cleanBody.experience) candSet.experienceList = cleanBody.experience

  if (Object.keys(candSet).length) {
    await updateByAnyId(Candidate, 'candidates', 1, candSet).catch(() => {})
  }

  return profile
}

export async function getJobseekerSimpleStats() {
  const [apps, interviews] = await Promise.all([
    listCollection(Application, 'applications'),
    listCollection(Interview, 'interviews')
  ])
  return {
    applied: apps.length,
    underReview: apps.filter((a) => a.status === 'Applied' || a.status === 'Under Review').length,
    shortlisted: apps.filter((a) => a.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter((i) => i.status === 'Scheduled').length
  }
}

export async function getRecruiterSimpleStats() {
  const [jobs, cands, interviews] = await Promise.all([
    listCollection(Job, 'jobs'),
    listCollection(Candidate, 'candidates', { newest: false }),
    listCollection(Interview, 'interviews')
  ])
  return {
    activeJobs: jobs.filter((j) => j.status === 'Active' || j.isActive).length,
    totalCandidates: cands.length,
    shortlisted: cands.filter((c) => c.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter((i) => i.status === 'Scheduled').length
  }
}

export async function buildRecruiterOverview() {
  const [jobs, candidates, applications, interviews, assessments, submissions, notifications, campusDrives] =
    await Promise.all([
      listCollection(Job, 'jobs'),
      listCollection(Candidate, 'candidates', { newest: false }),
      listCollection(Application, 'applications'),
      listCollection(Interview, 'interviews'),
      listCollection(Assessment, 'assessments', { newest: false }),
      listCollection(Submission, 'submissions'),
      listCollection(Notification, 'notifications'),
      listCampusDrives()
    ])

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
  const [jobs, applications, interviews, assessments, notifications, resumes, alerts] = await Promise.all([
    listCollection(Job, 'jobs'),
    listCollection(Application, 'applications'),
    listCollection(Interview, 'interviews'),
    listCollection(Assessment, 'assessments', { newest: false }),
    listCollection(Notification, 'notifications'),
    listCollection(Resume, 'resumes', { newest: false }),
    listCollection(JobAlert, 'jobAlerts')
  ])

  const profile = await getSetting(Setting, 'profile', {})
  const savedKey = user?.uid ? `savedJobs_${user.uid}` : 'savedJobs'
  const savedJobsIds = await getSetting(Setting, savedKey, [])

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

  let resumeScore = 0
  if (resumes.length > 0) resumeScore += 35
  if (profile.name && profile.email && profile.headline) resumeScore += 15
  if (Array.isArray(profile.skills) && profile.skills.length >= 4) resumeScore += 20
  if (Array.isArray(profile.projects) && profile.projects.length > 0) resumeScore += 15
  if (profile.links?.github || profile.links?.portfolio) resumeScore += 15
  resumeScore = Math.min(100, resumeScore)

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
      name: profile.name || 'Candidate',
      headline: profile.headline || 'Software Engineer',
      city: profile.city || '',
      college: profile.education?.college || '',
      skills: profile.skills || [],
      completion: profileCompletion,
      checklist,
      resumeScore,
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
