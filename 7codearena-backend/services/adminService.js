import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { ADMIN_DEFAULT_PERMISSIONS, ALL_PERMISSIONS, RECRUITER_DEFAULT_PERMISSIONS } from '../config/permissions.js'
import { ROLES, isSuperAdminRole } from '../config/roles.js'
import { Application, AuditLog, Candidate, Company, Job, JobReport, Notification, Setting, Ticket, User } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { logAdminAction } from '../utils/auditLogger.js'
import { AppError } from '../utils/errors.js'
import {
  clean,
  cleanAll,
  getLocalCollection,
  getSetting,
  getUserByUid,
  queryUsers,
  removeUser,
  saveLocalCollection,
  setSetting,
  upsertUser
} from '../utils/helpers.js'
import { loadAllJobs, updateJobRecord } from './jobService.js'
import { loadAllApplicationsForAdmin, updateApplicationRecord } from './jobApplicationService.js'
import { createInCollection, findByAnyId, listCollection, sameId, updateByAnyId } from './storageService.js'
import { emitNotification } from './notificationService.js'
import { getSchedulerStatus, runJobExpirySweep } from './jobExpiryScheduler.js'
import {
  calculateExpiryDate,
  formatUtcDateOnly,
  isJobExpired,
  normalizeExpiryDuration,
  resolveEffectiveJobStatus
} from '../utils/jobExpiry.js'
import { isPrivilegedAdmin } from '../utils/ownership.js'
import { revokeUserTokens } from '../utils/tokenRevocation.js'
import { sanitizeUserPii } from '../utils/piiMasking.js'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginateItems } from '../utils/pagination.js'

function isJobPastDeadline(job) {
  return isJobExpired(job)
}

export async function getSuperAdminDashboardStats() {
  const [
    { total: totalUsers },
    { total: totalRecruiters },
    { total: totalAdmins },
    { total: totalSuperAdmins },
    { total: totalSuperAdminLegacy },
    { total: pendingCompanies },
    jobs,
    applications,
    reports,
    auditResult
  ] = await Promise.all([
    queryUsers(User, { role: 'user', limit: 1 }),
    queryUsers(User, { role: 'recruiter', limit: 1 }),
    queryUsers(User, { role: 'admin', limit: 1 }),
    queryUsers(User, { role: 'superadmin', limit: 1 }),
    queryUsers(User, { role: 'super_admin', limit: 1 }),
    queryUsers(User, { status: 'pending', limit: 1 }),
    loadAllJobs(),
    loadAllApplicationsForAdmin(),
    listCollection(JobReport, 'jobReports', { newest: true }),
    fetchAuditLogs({ page: 1, limit: 8 })
  ])

  const normalizedJobs = jobs.map((j) => ({ ...j, effectiveStatus: resolveEffectiveJobStatus(j) }))
  const activeJobs = normalizedJobs.filter((j) => j.effectiveStatus === 'Active').length
  const expiringSoonJobs = normalizedJobs.filter((j) => Boolean(j.expiringSoon)).length
  const pausedJobs = normalizedJobs.filter((j) => j.effectiveStatus === 'Paused').length
  const pendingJobApprovals = normalizedJobs.filter((j) => j.effectiveStatus === 'Pending').length
  const rejectedJobs = normalizedJobs.filter((j) => j.effectiveStatus === 'Rejected').length
  const closedJobs = normalizedJobs.filter((j) => j.effectiveStatus === 'Closed').length
  const expiredJobs = normalizedJobs.filter((j) => j.effectiveStatus === 'Expired').length
  const totalRenewals = normalizedJobs.reduce((sum, j) => sum + (Number(j.renewalCount) || 0), 0)
  const reportedApplicationsCount = applications.filter((a) => Boolean(a.reported)).length
  const reportedJobsCount = reports.filter((r) => String(r.status || 'Under Review') === 'Under Review').length

  const recentActivities = [
    ...(auditResult.data || []).slice(0, 5).map((log, idx) => ({
      id: `audit-${log._id || idx}`,
      type: 'admin_action',
      title: log.action,
      actor: log.username || log.emailId || 'System',
      detail: log.reason || (log.metadata ? JSON.stringify(log.metadata).slice(0, 90) : ''),
      time: log.createdAt
    })),
    ...applications.slice(0, 3).map((app) => ({
      id: `app-${app.id || app._id}`,
      type: 'application',
      title: `New application: ${app.fullName || app.candidateName || 'Candidate'}`,
      actor: app.company || '',
      detail: `${app.role || 'Role'} (${app.status || 'Applied'})`,
      time: app.appliedAt || app.applied || 'Recent'
    }))
  ].slice(0, 8)

  return {
    totalUsers,
    totalJobSeekers: totalUsers,
    totalRecruiters,
    totalAdmins: totalAdmins + totalRecruiters,
    totalSuperAdmins: totalSuperAdmins + totalSuperAdminLegacy,
    pendingCompanies,
    totalJobs: jobs.length,
    activeJobs,
    expiringSoonJobs,
    pausedJobs,
    pendingJobApprovals,
    rejectedJobs,
    closedJobs,
    expiredJobs,
    totalRenewals,
    schedulerStatus: getSchedulerStatus(),
    totalApplications: applications.length,
    reportedJobsCount,
    reportedApplicationsCount,
    recentActivities
  }
}

export async function fetchAuditLogs({ page = 1, limit = 20, action = '', search = '' } = {}) {
  const safePage = Math.max(1, Number(page) || 1)
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20))
  const skip = (safePage - 1) * safeLimit

  if (isConnected) {
    try {
      const query = {}
      if (action && action !== 'all') query.action = action
      if (search && search.trim()) {
        const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        query.$or = [
          { username: regex },
          { emailId: regex },
          { action: regex },
          { ip: regex }
        ]
      }
      const [logs, total] = await Promise.all([
        AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
        AuditLog.countDocuments(query)
      ])
      return {
        data: cleanAll(logs),
        pagination: { total, page: safePage, pages: Math.max(1, Math.ceil(total / safeLimit)) }
      }
    } catch (err) {
      console.warn('[adminService] AuditLog query warning:', err.message)
    }
  }

  let logs = getLocalCollection('auditLogs')
  if (action && action !== 'all') {
    logs = logs.filter((entry) => entry.action === action)
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    logs = logs.filter((entry) =>
      `${entry.username || ''} ${entry.emailId || ''} ${entry.action || ''} ${entry.ip || ''} ${entry.reason || ''}`
        .toLowerCase()
        .includes(q)
    )
  }
  const total = logs.length
  return {
    data: logs.slice(skip, skip + safeLimit),
    pagination: { total, page: safePage, pages: Math.max(1, Math.ceil(total / safeLimit)) }
  }
}

export async function listAllUsers({ search = '', role, status, page = 1, limit = DEFAULT_PAGE_SIZE } = {}) {
  const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, parseInt(limit || String(DEFAULT_PAGE_SIZE), 10) || DEFAULT_PAGE_SIZE))
  const safePage = Math.max(1, parseInt(page || '1', 10) || 1)
  const skip = (safePage - 1) * safeLimit
  const { users, total } = await queryUsers(User, { search, role, status, skip, limit: safeLimit })
  return {
    users: (users || []).map(sanitizeUserPii),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit))
  }
}

export async function listPendingRecruitersAndCompanies() {
  const [pendingAdmins, pendingRecruiters] = await Promise.all([
    queryUsers(User, { role: 'admin', status: 'pending', limit: 100 }),
    queryUsers(User, { role: 'recruiter', status: 'pending', limit: 100 })
  ])
  return [...pendingRecruiters.users, ...pendingAdmins.users].map(sanitizeUserPii)
}

export async function listAdminJobs({
  page = 1,
  limit = 10,
  search = '',
  status = 'All',
  category = 'All',
  sort = 'latest'
} = {}) {
  const safePage = Math.max(1, Number(page) || 1)
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10))
  const allJobs = await loadAllJobs()

  let enriched = allJobs.map((job) => ({
    ...job,
    effectiveStatus: resolveEffectiveJobStatus(job),
    isExpired: isJobPastDeadline(job)
  }))

  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    enriched = enriched.filter((j) =>
      `${j.title || ''} ${j.company || ''} ${j.category || ''} ${j.loc || j.location || ''} ${(j.skills || []).join(' ')}`
        .toLowerCase()
        .includes(q)
    )
  }

  if (status && status !== 'All') {
    const target = status.toLowerCase()
    if (target === 'expiring soon' || target === 'expiring_soon') {
      enriched = enriched.filter((j) => Boolean(j.expiringSoon))
    } else {
      enriched = enriched.filter((j) => j.effectiveStatus.toLowerCase() === target)
    }
  }

  if (category && category !== 'All') {
    const catTarget = category.toLowerCase()
    enriched = enriched.filter((j) => String(j.category || j.dept || '').toLowerCase().includes(catTarget))
  }

  if (sort === 'popular') {
    enriched.sort((a, b) => (Number(b.apps ?? b.totalApplications) || 0) - (Number(a.apps ?? a.totalApplications) || 0))
  } else if (sort === 'views') {
    enriched.sort((a, b) => (Number(b.views ?? b.totalViews) || 0) - (Number(a.views ?? a.totalViews) || 0))
  } else if (sort === 'oldest') {
    enriched.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0))
  } else {
    enriched.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))
  }

  const total = enriched.length
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  const start = (safePage - 1) * safeLimit
  return {
    jobs: enriched.slice(start, start + safeLimit),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages
  }
}

export async function moderateAdminJob(jobId, payload = {}, actor = null, req = null) {
  const ACTION_STATUS_MAP = {
    approve: 'Active',
    activate: 'Active',
    pause: 'Paused',
    resume: 'Active',
    reject: 'Rejected',
    deactivate: 'Closed',
    close: 'Closed',
    expire: 'Expired'
  }
  const effectiveStatus = payload.status || ACTION_STATUS_MAP[String(payload.action || '').toLowerCase()]
  const updates = {}
  const now = new Date()
  const nowIso = now.toISOString()

  if (effectiveStatus) {
    updates.status = effectiveStatus === 'Open' ? 'Active' : effectiveStatus
    if (updates.status === 'Active') {
      const duration = normalizeExpiryDuration(payload.expiryDurationDays)
      updates.isActive = true
      updates.approvalStatus = 'Approved'
      updates.rejectionReason = ''
      updates.expiredAt = null
      updates.pausedAt = null
      updates.closedAt = null
      if (!payload.preserveExpiry) {
        const expDate = calculateExpiryDate(now, duration)
        updates.publishedAt = nowIso
        updates.expiryDurationDays = duration
        updates.expiryDate = expDate.toISOString()
        updates.deadline = formatUtcDateOnly(expDate)
        updates.applicationDeadline = updates.expiryDate
      }
    } else if (updates.status === 'Pending') {
      updates.isActive = false
      updates.approvalStatus = 'Pending'
    } else if (updates.status === 'Paused') {
      updates.isActive = false
      updates.pausedAt = nowIso
    } else if (updates.status === 'Rejected') {
      updates.isActive = false
      updates.approvalStatus = 'Rejected'
      if (payload.reason) updates.rejectionReason = payload.reason
    } else if (updates.status === 'Closed' || updates.status === 'Expired') {
      updates.isActive = false
      if (updates.status === 'Expired') updates.expiredAt = nowIso
      else updates.closedAt = nowIso
    }
  }
  if (payload.isActive !== undefined) {
    updates.isActive = Boolean(payload.isActive)
    if (!updates.status) updates.status = updates.isActive ? 'Active' : 'Closed'
  }
  if (payload.deadline) {
    updates.deadline = payload.deadline
    updates.applicationDeadline = payload.deadline
  }
  if (payload.verified !== undefined) updates.verified = Boolean(payload.verified)
  if (payload.featured !== undefined) updates.featured = Boolean(payload.featured)

  updates.moderatedBy = actor?.email || actor?.name || 'Admin'
  updates.moderatedAt = new Date().toISOString()

  const updated = await updateJobRecord(jobId, updates, actor, { allowSystemFields: true })

  if (updated?.createdBy && (updated.status === 'Active' || updated.status === 'Rejected')) {
    const modVerb = updated.status === 'Active' ? 'approved and published' : 'rejected'
    await emitNotification({
      recipientUid: updated.createdBy,
      companyId: updated.companyId || null,
      type: 'job_moderation',
      jobId: updated.id ?? jobId,
      dedupKey: `job-mod:${updated.id ?? jobId}:${updated.status}:${updated.moderatedAt}`,
      title: `Job "${updated.title || 'Role'}" was ${modVerb}${payload.reason ? `: ${payload.reason}` : ''}`
    }).catch(() => {})
  }

  await logAdminAction({
    action: 'JOB_MODERATED',
    req,
    metadata: {
      jobId,
      title: updated.title,
      status: updated.status,
      reason: payload.reason || ''
    }
  })

  return {
    ...updated,
    effectiveStatus: resolveEffectiveJobStatus(updated),
    isExpired: isJobPastDeadline(updated)
  }
}

export async function listAdminRecruiters({ page = 1, limit = 10, search = '', status = 'All' } = {}) {
  const safePage = Math.max(1, Number(page) || 1)
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10))

  const [{ users: recruiters }, { users: admins }, jobs, companies] = await Promise.all([
    queryUsers(User, { role: 'recruiter', limit: 500 }),
    queryUsers(User, { role: 'admin', limit: 500 }),
    loadAllJobs(),
    listCollection(Company, 'companies', { newest: true })
  ])

  let combined = [...recruiters, ...admins].map((account) => {
    const uid = account.uid || account._id
    const companyRecord = companies.find((c) => sameId(c.ownerUid, uid)) || null
    const jobsPosted = jobs.filter(
      (j) =>
        sameId(j.createdBy, uid) ||
        (account.companyName && String(j.company || '').toLowerCase() === String(account.companyName).toLowerCase())
    )
    return {
      ...account,
      uid,
      companyRecord,
      jobsCount: jobsPosted.length,
      activeJobsCount: jobsPosted.filter((j) => resolveEffectiveJobStatus(j) === 'Active').length
    }
  })

  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    combined = combined.filter((r) =>
      `${r.name || ''} ${r.email || ''} ${r.companyName || ''}`.toLowerCase().includes(q)
    )
  }

  if (status && status !== 'All') {
    const s = status.toLowerCase()
    combined = combined.filter((r) => String(r.status || '').toLowerCase() === s)
  }

  const total = combined.length
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  const start = (safePage - 1) * safeLimit
  return {
    recruiters: combined.slice(start, start + safeLimit).map(sanitizeUserPii),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages
  }
}

export async function listAdminJobSeekers({
  page = 1,
  limit = 10,
  search = '',
  status = 'All',
  reportedOnly = false
} = {}) {
  const safePage = Math.max(1, Number(page) || 1)
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10))

  const [{ users: seekerUsers }, candidates, applications, reports] = await Promise.all([
    queryUsers(User, { role: 'user', limit: 500 }),
    listCollection(Candidate, 'candidates', { newest: false }),
    loadAllApplicationsForAdmin(),
    listCollection(JobReport, 'jobReports', { newest: true })
  ])

  let combined = seekerUsers.map((u) => {
    const uid = u.uid || u._id
    const email = String(u.email || u.emailId || '').toLowerCase()
    const candidateProfile = candidates.find(
      (c) => (c.email && String(c.email).toLowerCase() === email) || sameId(c.id, uid)
    ) || null
    const userApps = applications.filter(
      (a) =>
        sameId(a.userId, uid) ||
        sameId(a.applicant, uid) ||
        (email && String(a.email || a.candidateEmail || '').toLowerCase() === email)
    )
    const userReports = reports.filter((r) => sameId(r.userId, uid))
    const flaggedApps = userApps.filter((a) => Boolean(a.reported)).length

    return {
      ...u,
      uid,
      candidateProfile,
      applicationsCount: userApps.length,
      reportsCount: userReports.length,
      flaggedApplicationsCount: flaggedApps,
      isReported: flaggedApps > 0 || u.status === 'suspended'
    }
  })

  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    combined = combined.filter((u) =>
      `${u.name || ''} ${u.email || ''} ${u.location || ''} ${u.candidateProfile?.college || ''} ${(u.skills || []).join(' ')}`
        .toLowerCase()
        .includes(q)
    )
  }

  if (status && status !== 'All') {
    const s = status.toLowerCase()
    combined = combined.filter((u) => String(u.status || 'approved').toLowerCase() === s)
  }

  if (reportedOnly === true || reportedOnly === 'true') {
    combined = combined.filter((u) => u.isReported)
  }

  const total = combined.length
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  const start = (safePage - 1) * safeLimit
  return {
    jobSeekers: combined.slice(start, start + safeLimit).map(sanitizeUserPii),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages
  }
}

export async function moderateAdminApplication(applicationId, payload = {}, actor = null, req = null) {
  const updates = {}
  if (payload.reported !== undefined) updates.reported = Boolean(payload.reported)
  if (payload.flaggedReason !== undefined) updates.flaggedReason = String(payload.flaggedReason || '')
  if (payload.status) updates.status = payload.status
  if (payload.adminNotes !== undefined) updates.adminNotes = String(payload.adminNotes || '')
  if (payload.override !== undefined) updates.override = Boolean(isPrivilegedAdmin(actor) && payload.override)
  updates.reviewedBy = actor?.email || actor?.name || 'Admin'

  const updated = await updateApplicationRecord(applicationId, updates, actor)

  await logAdminAction({
    action: 'APPLICATION_MODERATED',
    req,
    metadata: {
      applicationId,
      reported: updated.reported,
      status: updated.status,
      reason: payload.flaggedReason || ''
    }
  })

  return updated
}

export async function moderateJobReport(reportId, payload = {}, actor = null, req = null) {
  const numericId = parseInt(reportId, 10)
  const updates = {
    status: payload.status,
    resolutionNotes: payload.resolutionNotes || '',
    reviewedBy: actor?.email || actor?.name || 'Admin',
    reviewedAt: new Date().toISOString()
  }

  let updated = null
  if (isConnected) {
    try {
      const doc = await JobReport.findOneAndUpdate(
        { id: numericId },
        { $set: updates },
        { new: true, strict: false }
      ).lean()
      if (doc) updated = clean(doc)
    } catch {}
  }

  if (!updated) {
    const reports = getLocalCollection('jobReports')
    const idx = reports.findIndex((r) => sameId(r.id, reportId) || sameId(r._id, reportId))
    if (idx === -1) throw new AppError('Job report not found', 404)
    reports[idx] = { ...reports[idx], ...updates }
    saveLocalCollection('jobReports', reports)
    updated = reports[idx]
  }

  await logAdminAction({
    action: 'JOB_REPORT_MODERATED',
    req,
    metadata: { reportId, status: updated.status, jobId: updated.jobId }
  })

  return updated
}

export async function getPlatformAnalytics() {
  const [jobs, applications, usersRes, reports] = await Promise.all([
    loadAllJobs(),
    loadAllApplicationsForAdmin(),
    queryUsers(User, { limit: 1000 }),
    listCollection(JobReport, 'jobReports', { newest: true })
  ])

  const users = usersRes.users || []
  const normalizedJobs = jobs.map((j) => ({ ...j, effectiveStatus: resolveEffectiveJobStatus(j) }))

  const jobStats = {
    total: normalizedJobs.length,
    active: normalizedJobs.filter((j) => j.effectiveStatus === 'Active').length,
    pending: normalizedJobs.filter((j) => j.effectiveStatus === 'Pending').length,
    rejected: normalizedJobs.filter((j) => j.effectiveStatus === 'Rejected').length,
    closed: normalizedJobs.filter((j) => j.effectiveStatus === 'Closed').length,
    expired: normalizedJobs.filter((j) => j.effectiveStatus === 'Expired').length,
    totalViews: normalizedJobs.reduce((sum, j) => sum + (Number(j.views ?? j.totalViews) || 0), 0)
  }

  const appsByStatus = {}
  for (const app of applications) {
    const st = app.status || 'Applied'
    appsByStatus[st] = (appsByStatus[st] || 0) + 1
  }
  const applicationStats = {
    total: applications.length,
    reported: applications.filter((a) => Boolean(a.reported)).length,
    byStatus: appsByStatus
  }

  const recruiterAccounts = users.filter((u) => ['recruiter', 'admin'].includes(u.role))
  const recruiterActivity = recruiterAccounts
    .map((rec) => {
      const uid = rec.uid || rec._id
      const posted = normalizedJobs.filter(
        (j) =>
          sameId(j.createdBy, uid) ||
          (rec.companyName && String(j.company || '').toLowerCase() === String(rec.companyName).toLowerCase())
      )
      return {
        uid,
        name: rec.companyName || rec.name || rec.email,
        email: rec.email,
        status: rec.status,
        jobsPosted: posted.length,
        activeJobs: posted.filter((j) => j.effectiveStatus === 'Active').length,
        totalApplicants: posted.reduce((sum, j) => sum + (Number(j.apps ?? j.totalApplications) || 0), 0),
        totalViews: posted.reduce((sum, j) => sum + (Number(j.views ?? j.totalViews) || 0), 0)
      }
    })
    .sort((a, b) => b.jobsPosted - a.jobsPosted || b.totalApplicants - a.totalApplicants)
    .slice(0, 10)

  const monthMap = new Map()
  for (const u of users) {
    const dt = u.createdAt ? new Date(u.createdAt) : new Date()
    const key = Number.isNaN(dt.getTime())
      ? 'Current'
      : dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    if (!monthMap.has(key)) monthMap.set(key, { period: key, seekers: 0, recruiters: 0, total: 0 })
    const entry = monthMap.get(key)
    if (['recruiter', 'admin'].includes(u.role)) entry.recruiters += 1
    else if (u.role === 'user') entry.seekers += 1
    entry.total += 1
  }

  const categoryMap = new Map()
  for (const job of normalizedJobs) {
    const cat = job.category || job.dept || 'Engineering'
    if (!categoryMap.has(cat)) {
      categoryMap.set(cat, { category: cat, jobsCount: 0, activeJobs: 0, applicationsCount: 0 })
    }
    const bucket = categoryMap.get(cat)
    bucket.jobsCount += 1
    if (job.effectiveStatus === 'Active') bucket.activeJobs += 1
    bucket.applicationsCount += Number(job.apps ?? job.totalApplications) || 0
  }

  return {
    jobStats,
    applicationStats,
    recruiterActivity,
    userGrowth: Array.from(monthMap.values()),
    categoryAnalytics: Array.from(categoryMap.values()).sort((a, b) => b.jobsCount - a.jobsCount),
    fraudReportsCount: reports.length,
    openFraudReports: reports.filter((r) => String(r.status || 'Under Review') === 'Under Review').length
  }
}

async function assertNotLastApprovedSuperAdmin(existing, { nextRole = null, nextStatus = null, deleting = false } = {}) {
  const currentlyApprovedSuperAdmin =
    isSuperAdminRole(existing?.role) && (existing?.status || 'approved') === 'approved'
  if (!currentlyApprovedSuperAdmin) return

  const removesSuperAdminPower =
    deleting ||
    (nextRole !== null && !isSuperAdminRole(nextRole)) ||
    (nextStatus !== null && nextStatus !== 'approved')
  if (!removesSuperAdminPower) return

  const { users = [] } = await queryUsers(User, { limit: 1000 })
  const otherApprovedSuperAdmins = users.filter(
    (u) =>
      String(u.uid || u._id) !== String(existing.uid || existing._id) &&
      isSuperAdminRole(u.role) &&
      (u.status || 'approved') === 'approved'
  )
  if (otherApprovedSuperAdmins.length === 0) {
    throw new AppError('Cannot demote, suspend, or delete the last approved Super Admin account.', 400)
  }
}

export async function changeUserRole(targetUid, nextRole, actor, req = null) {
  const existing = await getUserByUid(User, targetUid)
  if (!existing) throw new AppError('User not found', 404)

  if (existing.uid === actor?.uid && !isSuperAdminRole(nextRole)) {
    throw new AppError('Cannot demote your own Super Admin account', 400)
  }
  await assertNotLastApprovedSuperAdmin(existing, { nextRole })

  const updates = { role: nextRole }
  if (nextRole === ROLES.RECRUITER) {
    updates.recruiterStatus = existing.status === 'pending' ? 'pending' : 'approved'
    if (!Array.isArray(existing.permissions) || existing.permissions.length === 0) {
      updates.permissions = [...RECRUITER_DEFAULT_PERMISSIONS]
    }
  } else if (nextRole === ROLES.ADMIN) {
    updates.recruiterStatus = existing.status === 'pending' ? 'pending' : 'approved'
    if (!Array.isArray(existing.permissions) || existing.permissions.length === 0) {
      updates.permissions = [...ADMIN_DEFAULT_PERMISSIONS]
    }
  } else {
    updates.permissions = []
    updates.recruiterStatus = isSuperAdminRole(nextRole) ? 'approved' : 'none'
  }

  const updated = await upsertUser(User, existing.uid || targetUid, updates)
  await revokeUserTokens(existing.uid || targetUid)

  if (isFirebaseConfigured && firebaseAuth && existing.uid) {
    firebaseAuth
      .setCustomUserClaims(existing.uid, { role: nextRole, status: updated.status })
      .catch((err) => console.warn('Firebase claims notice:', err.message))
  }

  await logAdminAction({
    action: 'USER_ROLE_CHANGED',
    req,
    metadata: {
      targetUid: existing.uid || targetUid,
      targetEmail: existing.email,
      previousRole: existing.role,
      newRole: nextRole
    }
  })

  return updated
}

export async function updateAdminOrRecruiterPermissions(targetUid, permissions = [], req = null) {
  const invalid = permissions.filter((item) => !ALL_PERMISSIONS.includes(item))
  if (invalid.length > 0) {
    throw new AppError('Invalid permissions', 400, { invalidPermissions: invalid })
  }

  const existing = await getUserByUid(User, targetUid)
  if (!existing) throw new AppError('User not found', 404)

  if (!['admin', 'recruiter'].includes(existing.role)) {
    throw new AppError('Permissions can only be managed for admins and recruiters', 400)
  }

  const updated = await upsertUser(User, existing.uid || targetUid, { permissions })

  await logAdminAction({
    action: 'ADMIN_PERMISSIONS_UPDATED',
    req,
    metadata: { targetUid: existing.uid || targetUid, permissions }
  })

  return updated
}

export async function updateUserApprovalStatus(targetUid, status, actor, req = null) {
  const existing = await getUserByUid(User, targetUid)
  if (!existing) throw new AppError('User not found', 404)

  if (existing.uid === actor?.uid && status !== 'approved') {
    throw new AppError('Cannot suspend or reject your own Super Admin account', 400)
  }
  await assertNotLastApprovedSuperAdmin(existing, { nextStatus: status })

  const updates = { status }
  if (existing.role === 'recruiter' || existing.role === 'admin') {
    updates.recruiterStatus = status
  }

  const updated = await upsertUser(User, existing.uid || targetUid, updates)
  if (status !== 'approved') {
    await revokeUserTokens(existing.uid || targetUid)
  }

  if (existing.role === 'recruiter' || existing.role === 'admin') {
    const companyStatus =
      status === 'approved' ? 'Verified' : status === 'rejected' ? 'Rejected' : status === 'suspended' ? 'Suspended' : 'Pending'
    if (isConnected) {
      await Company.updateMany(
        { ownerUid: existing.uid },
        { $set: { status: companyStatus, verified: status === 'approved' } }
      ).catch(() => {})
    }
    const companySetting = await getSetting(Setting, `company_${existing.uid}`, null)
    if (companySetting) {
      await setSetting(Setting, `company_${existing.uid}`, {
        ...companySetting,
        status: companyStatus,
        verified: status === 'approved'
      })
    }
  }

  if (isFirebaseConfigured && firebaseAuth && existing.uid) {
    firebaseAuth
      .setCustomUserClaims(existing.uid, { role: updated.role, status })
      .catch((err) => console.warn('Firebase claims notice:', err.message))
  }

  await logAdminAction({
    action: 'USER_STATUS_CHANGED',
    req,
    metadata: { targetUid: existing.uid || targetUid, targetEmail: existing.email, newStatus: status }
  })

  return updated
}

export async function removeUserAccount(targetUid, actor, req = null) {
  const existing = await getUserByUid(User, targetUid)
  if (!existing) throw new AppError('User not found', 404)

  if (existing.uid === actor?.uid) {
    throw new AppError('Cannot delete your own account', 400)
  }
  await assertNotLastApprovedSuperAdmin(existing, { deleting: true })

  await revokeUserTokens(existing.uid || targetUid)
  await removeUser(User, existing.uid || targetUid)

  if (isFirebaseConfigured && firebaseAuth && existing.uid) {
    firebaseAuth.deleteUser(existing.uid).catch((err) => console.warn('Firebase delete notice:', err.message))
  }

  await logAdminAction({
    action: 'USER_DELETED',
    req,
    metadata: { targetUid: existing.uid || targetUid, targetEmail: existing.email }
  })

  return { deletedUid: existing.uid || targetUid }
}

const DEFAULT_PLATFORM_SETTINGS = {
  requireJobApproval: false,
  requireRecruiterApproval: true,
  defaultJobExpiryDays: 30,
  maxActiveJobsPerRecruiter: 25,
  allowPublicRegistration: true,
  maintenanceBanner: ''
}

export async function listAdminTickets({ page = 1, limit = DEFAULT_PAGE_SIZE, status = 'All', category = 'All', search = '' } = {}) {
  let all = await listCollection(Ticket, 'tickets', { newest: true })
  if (status && status !== 'All') {
    const s = status.toLowerCase()
    all = all.filter((t) => String(t.status || 'Open').toLowerCase() === s)
  }
  if (category && category !== 'All') {
    const c = category.toLowerCase()
    all = all.filter((t) => String(t.category || 'General').toLowerCase() === c)
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    all = all.filter((t) =>
      `${t.id || ''} ${t.subject || ''} ${t.userEmail || ''} ${t.category || ''} ${t.desc || ''}`
        .toLowerCase()
        .includes(q)
    )
  }
  const paged = paginateItems(all, { page, limit }, { defaultLimit: DEFAULT_PAGE_SIZE, maxLimit: MAX_PAGE_SIZE })
  return {
    tickets: paged.items,
    total: paged.total,
    page: paged.page,
    limit: paged.limit,
    totalPages: paged.totalPages
  }
}

export async function updateAdminTicket(ticketId, payload = {}, actor = null, req = null) {
  const existing = await findByAnyId(Ticket, 'tickets', ticketId)
  if (!existing) throw new AppError('Support ticket not found', 404)

  const updates = {
    status: payload.status,
    adminNotes: payload.adminNotes !== undefined ? String(payload.adminNotes) : (existing.adminNotes || ''),
    reviewedBy: actor?.email || actor?.name || 'Admin',
    updatedAt: new Date().toISOString()
  }
  if (payload.status === 'Resolved' || payload.status === 'Closed') {
    updates.resolvedAt = updates.updatedAt
  }

  const updated = await updateByAnyId(Ticket, 'tickets', ticketId, updates)

  if (existing.ownerUid) {
    await emitNotification({
      recipientUid: existing.ownerUid,
      companyId: existing.companyId || null,
      type: 'ticket',
      dedupKey: `ticket-status:${existing.id || ticketId}:${payload.status}:${updates.updatedAt}`,
      title: `Support ticket ${existing.id || ticketId} updated to "${payload.status}"`,
      email: existing.userEmail
        ? {
            to: existing.userEmail,
            template: 'status_update',
            data: {
              entityLabel: `Support Ticket ${existing.id || ticketId}`,
              status: payload.status,
              details: updates.adminNotes || ''
            }
          }
        : null
    }).catch(() => {})
  }

  await logAdminAction({
    action: 'TICKET_UPDATED',
    req,
    metadata: { ticketId: existing.id || ticketId, status: payload.status }
  })

  return updated
}

export async function listAdminReports({ page = 1, limit = DEFAULT_PAGE_SIZE, status = 'All', search = '' } = {}) {
  let reports = await listCollection(JobReport, 'jobReports', { newest: true })
  if (status && status !== 'All') {
    const s = status.toLowerCase()
    reports = reports.filter((r) => String(r.status || 'Under Review').toLowerCase() === s)
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    reports = reports.filter((r) =>
      `${r.jobTitle || ''} ${r.company || ''} ${r.reason || ''} ${r.details || ''}`
        .toLowerCase()
        .includes(q)
    )
  }
  const paged = paginateItems(reports, { page, limit }, { defaultLimit: DEFAULT_PAGE_SIZE, maxLimit: MAX_PAGE_SIZE })
  return {
    reports: paged.items,
    total: paged.total,
    page: paged.page,
    limit: paged.limit,
    totalPages: paged.totalPages
  }
}

export async function getPlatformSettings() {
  const saved = await getSetting(Setting, 'platform_settings', {})
  return { ...DEFAULT_PLATFORM_SETTINGS, ...(saved || {}) }
}

export async function updatePlatformSettings(payload = {}, actor = null, req = null) {
  const current = await getPlatformSettings()
  const next = {
    ...current,
    ...payload,
    updatedAt: new Date().toISOString(),
    updatedBy: actor?.email || actor?.uid || 'SuperAdmin'
  }
  await setSetting(Setting, 'platform_settings', next)

  await logAdminAction({
    action: 'PLATFORM_SETTINGS_UPDATED',
    req,
    metadata: {
      requireJobApproval: next.requireJobApproval,
      requireRecruiterApproval: next.requireRecruiterApproval,
      defaultJobExpiryDays: next.defaultJobExpiryDays
    }
  })

  return next
}

export async function listAdminSubscriptions({ page = 1, limit = DEFAULT_PAGE_SIZE, search = '' } = {}) {
  const [{ users: recruiters }, { users: admins }, companies] = await Promise.all([
    queryUsers(User, { role: 'recruiter', limit: 500 }),
    queryUsers(User, { role: 'admin', limit: 500 }),
    listCollection(Company, 'companies', { newest: true })
  ])

  let rows = await Promise.all(
    [...recruiters, ...admins].map(async (account) => {
      const uid = account.uid || account._id
      const compDoc = companies.find((c) => sameId(c.ownerUid, uid))
      const compSetting = compDoc ? null : await getSetting(Setting, `company_${uid}`, null)
      const sub = compDoc?.subscription || compSetting?.subscription || { plan: 'Starter', status: 'Active', updatedAt: null }
      return {
        uid,
        name: account.name,
        email: account.email,
        companyName: account.companyName || compDoc?.name || compSetting?.name || account.name,
        role: account.role,
        accountStatus: account.status,
        plan: sub.plan || 'Starter',
        subscriptionStatus: sub.status || 'Active',
        updatedAt: sub.updatedAt || null
      }
    })
  )

  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    rows = rows.filter((r) =>
      `${r.name || ''} ${r.email || ''} ${r.companyName || ''} ${r.plan || ''}`.toLowerCase().includes(q)
    )
  }

  const paged = paginateItems(rows, { page, limit }, { defaultLimit: DEFAULT_PAGE_SIZE, maxLimit: MAX_PAGE_SIZE })
  return {
    subscriptions: paged.items,
    total: paged.total,
    page: paged.page,
    limit: paged.limit,
    totalPages: paged.totalPages
  }
}
