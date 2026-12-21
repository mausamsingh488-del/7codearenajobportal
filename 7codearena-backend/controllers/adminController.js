import { wrap } from '../utils/response.js'
import {
  getSuperAdminDashboardStats,
  fetchAuditLogs,
  listAllUsers,
  listPendingRecruitersAndCompanies,
  listAdminJobs,
  moderateAdminJob,
  listAdminRecruiters,
  listAdminJobSeekers,
  moderateAdminApplication,
  moderateJobReport,
  getPlatformAnalytics,
  changeUserRole,
  updateAdminOrRecruiterPermissions,
  updateUserApprovalStatus,
  removeUserAccount,
  listAdminTickets,
  updateAdminTicket,
  listAdminReports,
  getPlatformSettings,
  updatePlatformSettings,
  listAdminSubscriptions
} from '../services/adminService.js'
import { getSchedulerStatus, runJobExpirySweep } from '../services/jobExpiryScheduler.js'
import { getJobAlertSchedulerStatus, runJobAlertSweep } from '../services/jobAlertScheduler.js'
import { logAdminAction } from '../utils/auditLogger.js'

// GET /api/admin/dashboard
export const getAdminDashboard = wrap(async (_req, res) => {
  const data = await getSuperAdminDashboardStats()
  return res.json({ success: true, data })
})

// GET /api/admin/audit-logs
export const getAdminAuditLogs = wrap(async (req, res) => {
  const { page, limit, action, search } = req.query
  const result = await fetchAuditLogs({ page, limit, action, search })
  res.setHeader('X-Total-Count', String(result.pagination?.total ?? 0))
  res.setHeader('X-Page', String(result.pagination?.page ?? 1))
  res.setHeader('X-Total-Pages', String(result.pagination?.pages ?? 1))
  return res.json({ success: true, ...result })
})

// GET /api/admin/users
export const listUsers = wrap(async (req, res) => {
  const { search, role, status, page, limit } = req.query
  const result = await listAllUsers({ search, role, status, page, limit })
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 20))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({
    success: true,
    ...result
  })
})

// GET /api/admin/pending-companies
export const getPendingCompanies = wrap(async (_req, res) => {
  const pendingCompanies = await listPendingRecruitersAndCompanies()
  return res.json({ success: true, pendingCompanies })
})

// GET /api/admin/jobs
export const getAdminJobs = wrap(async (req, res) => {
  const result = await listAdminJobs(req.query)
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 10))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({ success: true, ...result })
})

// PATCH /api/admin/jobs/:jobId/moderate
export const moderateJob = wrap(async (req, res) => {
  const job = await moderateAdminJob(req.params.jobId, req.validatedBody || req.body || {}, req.user, req)
  return res.json({ success: true, message: `Job status updated to ${job.status}`, job })
})

// GET /api/admin/recruiters
export const getAdminRecruiters = wrap(async (req, res) => {
  const result = await listAdminRecruiters(req.query)
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 10))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({ success: true, ...result })
})

// GET /api/admin/job-seekers
export const getAdminJobSeekers = wrap(async (req, res) => {
  const result = await listAdminJobSeekers(req.query)
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 10))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({ success: true, ...result })
})

// PATCH /api/admin/applications/:applicationId/moderate
export const moderateApplication = wrap(async (req, res) => {
  const application = await moderateAdminApplication(
    req.params.applicationId,
    req.validatedBody || req.body || {},
    req.user,
    req
  )
  return res.json({ success: true, message: 'Application moderated successfully', application })
})

// PATCH /api/admin/reports/:reportId
export const updateReportStatus = wrap(async (req, res) => {
  const report = await moderateJobReport(
    req.params.reportId,
    req.validatedBody || req.body || {},
    req.user,
    req
  )
  return res.json({ success: true, message: `Report marked as ${report.status}`, report })
})

// GET /api/admin/analytics
export const getAnalytics = wrap(async (_req, res) => {
  const data = await getPlatformAnalytics()
  return res.json({ success: true, data })
})

// PATCH /api/admin/users/:uid/role (Super Admin only)
export const updateUserRole = wrap(async (req, res) => {
  const { uid } = req.params
  const { role } = req.validatedBody || req.body || {}
  const user = await changeUserRole(uid, role, req.user, req)
  return res.json({ success: true, message: `User role updated to ${role}`, user })
})

// PATCH /api/admin/users/:uid/permissions (Super Admin only)
export const updateUserPermissions = wrap(async (req, res) => {
  const { uid } = req.params
  const { permissions = [] } = req.validatedBody || req.body || {}
  const user = await updateAdminOrRecruiterPermissions(uid, permissions, req)
  return res.json({ success: true, message: 'Permissions updated', user })
})

// PATCH /api/admin/users/:uid/status
export const updateUserStatus = wrap(async (req, res) => {
  const { uid } = req.params
  const { status } = req.validatedBody || req.body || {}
  const user = await updateUserApprovalStatus(uid, status, req.user, req)
  return res.json({ success: true, message: `User status updated to ${status}`, user })
})

// DELETE /api/admin/users/:uid (Super Admin only)
export const deleteUser = wrap(async (req, res) => {
  const { uid } = req.params
  await removeUserAccount(uid, req.user, req)
  return res.json({ success: true, message: 'User deleted permanently' })
})

// POST /api/admin/jobs/run-expiry-sweep
export const triggerJobExpirySweep = wrap(async (req, res) => {
  const summary = await runJobExpirySweep()
  await logAdminAction({
    action: 'JOB_EXPIRY_SWEEP',
    req,
    metadata: summary
  }).catch(() => {})
  return res.json({ success: true, summary, schedulerStatus: getSchedulerStatus() })
})

// GET /api/admin/jobs/scheduler-status
export const getExpirySchedulerHealth = wrap(async (_req, res) => {
  return res.json({ success: true, schedulerStatus: getSchedulerStatus() })
})

// POST /api/admin/alerts/run-sweep
export const triggerJobAlertSweep = wrap(async (req, res) => {
  const summary = await runJobAlertSweep()
  await logAdminAction({
    action: 'JOB_ALERT_SWEEP',
    req,
    metadata: summary
  }).catch(() => {})
  return res.json({ success: true, summary, schedulerStatus: getJobAlertSchedulerStatus() })
})

// GET /api/admin/alerts/scheduler-status
export const getAlertSchedulerHealth = wrap(async (_req, res) => {
  return res.json({ success: true, schedulerStatus: getJobAlertSchedulerStatus() })
})

// GET /api/admin/tickets
export const getAdminTickets = wrap(async (req, res) => {
  const result = await listAdminTickets(req.query)
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 20))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({ success: true, ...result })
})

// PATCH /api/admin/tickets/:ticketId
export const updateTicketAdmin = wrap(async (req, res) => {
  const ticket = await updateAdminTicket(
    req.params.ticketId,
    req.validatedBody || req.body || {},
    req.user,
    req
  )
  return res.json({ success: true, message: `Ticket updated to ${ticket.status}`, ticket })
})

// GET /api/admin/reports
export const getAdminReports = wrap(async (req, res) => {
  const result = await listAdminReports(req.query)
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 20))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({ success: true, ...result })
})

// GET /api/admin/settings
export const getAdminPlatformSettings = wrap(async (_req, res) => {
  const settings = await getPlatformSettings()
  return res.json({ success: true, settings })
})

// PUT /api/admin/settings (Super Admin only)
export const updateAdminPlatformSettings = wrap(async (req, res) => {
  const settings = await updatePlatformSettings(req.validatedBody || req.body || {}, req.user, req)
  return res.json({ success: true, message: 'Platform settings updated', settings })
})

// GET /api/admin/subscriptions
export const getAdminSubscriptions = wrap(async (req, res) => {
  const result = await listAdminSubscriptions(req.query)
  res.setHeader('X-Total-Count', String(result.total ?? 0))
  res.setHeader('X-Page', String(result.page ?? 1))
  res.setHeader('X-Limit', String(result.limit ?? 20))
  res.setHeader('X-Total-Pages', String(result.totalPages ?? 1))
  return res.json({ success: true, ...result })
})
