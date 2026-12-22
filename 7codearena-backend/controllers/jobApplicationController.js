import { wrap } from '../utils/response.js'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginateItems } from '../utils/pagination.js'
import {
  submitJobApplication,
  getUserAppliedJobs,
  checkUserApplicationStatus,
  getApplicationDetails,
  removeApplicationById,
  listApplicationsByJob,
  updateApplicationRecord,
  withdrawApplicationById,
  listAllAdminApplications,
  getApplicationSummaryStats
} from '../services/jobApplicationService.js'

// POST /job/application/apply
export const applyForJob = wrap(async (req, res) => {
  const body = req.validatedBody || req.body || {}
  const application = await submitJobApplication({
    body,
    files: req.files || {},
    user: req.user,
    strictDuplicateCheck: true
  })

  return res.status(201).json({
    success: true,
    message: 'Job application submitted successfully.',
    application,
    ...application
  })
})

// GET /job/application/applied
export const getAppliedJobs = wrap(async (req, res) => {
  const result = await getUserAppliedJobs(req.user, req.query)
  return res.json({
    success: true,
    message: 'Applied jobs fetched successfully.',
    ...result
  })
})

// GET /job/application/check/:jobId
export const checkApplication = wrap(async (req, res) => {
  const result = await checkUserApplicationStatus(req.params.jobId, req.user)
  return res.json({
    success: true,
    message: 'Application status checked successfully.',
    ...result
  })
})

// GET /job/application/:applicationId
export const getApplicationById = wrap(async (req, res) => {
  const application = await getApplicationDetails(req.params.applicationId, req.user)
  return res.json({ success: true, application, ...application })
})

// DELETE /job/application/:applicationId
export const deleteApplication = wrap(async (req, res) => {
  const result = await removeApplicationById(req.params.applicationId, req.user, { requireOwnership: true })
  return res.json({ success: true, ...result })
})

// PATCH /job/application/:applicationId/withdraw
export const withdrawApplication = wrap(async (req, res) => {
  const updated = await withdrawApplicationById(req.params.applicationId, req.user, req.body || {})
  return res.json({
    success: true,
    message: 'Application withdrawn successfully.',
    application: updated,
    ...updated
  })
})

// GET /job/application/job/:jobId & /job/application/admin/job/:jobId
export const getApplicationsByJob = wrap(async (req, res) => {
  const applications = await listApplicationsByJob(req.params.jobId, req.user)
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(applications, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  res.setHeader('X-Total-Count', String(paged.total))
  res.setHeader('X-Limit', String(paged.limit))
  return res.json({
    success: true,
    applications: paged.items,
    total: applications.length,
    pagination: {
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
      hasNextPage: paged.hasNextPage,
      hasPrevPage: paged.hasPrevPage
    }
  })
})

// PUT /job/application/:applicationId/status & /job/application/admin/:applicationId/status
export const updateApplicationStatus = wrap(async (req, res) => {
  const body = req.validatedBody || req.body || {}
  const updated = await updateApplicationRecord(req.params.applicationId, body, req.user)
  return res.json({
    success: true,
    message: `Application status updated to "${updated.status}"`,
    application: updated,
    ...updated
  })
})

// GET /job/application/admin/all
export const getAllApplications = wrap(async (req, res) => {
  const result = await listAllAdminApplications(req.query, req.user)
  return res.json({ success: true, ...result })
})

// DELETE /job/application/admin/:applicationId
export const deleteAdminApplication = wrap(async (req, res) => {
  const result = await removeApplicationById(req.params.applicationId, req.user, {
    requireOwnership: false,
    requireCompanyOwnership: true
  })
  return res.json({ success: true, ...result })
})

// GET /job/application/admin/stats
export const getApplicationStats = wrap(async (req, res) => {
  const result = await getApplicationSummaryStats(req.query.jobId, req.user)
  return res.json({ success: true, ...result })
})
