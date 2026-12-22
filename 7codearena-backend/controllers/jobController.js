import { wrap } from '../utils/response.js'
import { getApprovalState, isAdminRole, isRecruiterOrAdminRole, isSuperAdminRole } from '../config/roles.js'
import { doesJobBelongToRecruiter, isPrivilegedAdmin } from '../utils/ownership.js'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginateItems, sendPaginatedOrArray } from '../utils/pagination.js'
import {
  loadAllJobs,
  filterAndSortJobs,
  sanitizePublicJob,
  getJobByIdAndIncrementViews,
  createJobRecord,
  updateJobRecord,
  deleteJobRecord,
  toggleJobActiveStatus,
  changeJobStatusRecord,
  renewJobRecord,
  getExpiringJobsSummary,
  getJobFilterMetadata,
  updateJobFilterMetadata,
  getFeaturedJobsList,
  getRecommendedJobsList,
  getSimilarJobsList,
  validateBattleArenaEligibility,
  getJobAnalyticsById,
  getAllJobsAnalyticsSummary
} from '../services/jobService.js'
import { getSavedJobIds, getSavedJobsExpanded, toggleSavedJobId } from '../services/seekerPortalService.js'
import { sameId } from '../services/storageService.js'

// GET /api/jobs
export const getJobs = wrap(async (req, res) => {
  const allJobs = await loadAllJobs()
  const includeInactive =
    req.query?.scope === 'recruiter' &&
    Boolean(
      req.user &&
      isRecruiterOrAdminRole(req.user.role) &&
      (isPrivilegedAdmin(req.user) || getApprovalState(req.user) === 'approved')
    )
  let list = filterAndSortJobs(allJobs, req.query, { includeInactive })
  if (includeInactive && req.user && !isAdminRole(req.user.role) && !isSuperAdminRole(req.user.role)) {
    list = list.filter((j) => doesJobBelongToRecruiter(j, req.user))
  }
  if (!includeInactive) {
    list = list.map(sanitizePublicJob)
  }
  return sendPaginatedOrArray(req, res, list, { itemKey: 'jobs' })
})

function extractVisitorKey(req) {
  if (req.user?.uid) return `u:${req.user.uid}`
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  return `ip:${forwarded || req.ip || 'anon'}`
}

// GET /api/jobs/:id
export const getJobById = wrap(async (req, res) => {
  const job = await getJobByIdAndIncrementViews(req.params.id, {
    user: req.user || null,
    visitorKey: extractVisitorKey(req)
  })
  return res.json(job)
})

// POST /api/jobs & /job/create
export const createJob = wrap(async (req, res) => {
  const payload = req.validatedBody || req.body || {}
  const created = await createJobRecord(payload, req.user)
  return res.status(201).json({ ...created, job: created, message: 'Job created successfully' })
})

// PUT/PATCH /api/jobs/:id & /job/update/:jobId
export const updateJob = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const updates = req.validatedBody || req.body || {}
  const updated = await updateJobRecord(rawId, updates, req.user)
  return res.json({ ...updated, job: updated, message: 'Job updated successfully' })
})

// DELETE /api/jobs/:id & /job/delete/:jobId
export const deleteJob = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  await deleteJobRecord(rawId, req.user)
  return res.json({ success: true, message: 'Job deleted successfully' })
})

// GET /api/jobs/filters
export const getJobFilters = wrap(async (_req, res) => {
  return res.json(await getJobFilterMetadata())
})

// PUT /api/jobs/filters
export const updateJobFilters = wrap(async (req, res) => {
  return res.json(await updateJobFilterMetadata(req.body || {}))
})

// ============================================================================
// MAIN 7CODEARENA PLATFORM HANDLERS (/job/*)
// ============================================================================

export const getAllJobsMain = wrap(async (req, res) => {
  const allJobs = await loadAllJobs()
  const activeJobs = filterAndSortJobs(allJobs, req.query, { includeInactive: false }).map(sanitizePublicJob)
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(activeJobs, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  res.setHeader('X-Total-Count', String(paged.total))
  res.setHeader('X-Page', String(paged.page))
  res.setHeader('X-Limit', String(paged.limit))
  res.setHeader('X-Total-Pages', String(paged.totalPages))
  return res.json({
    success: true,
    jobs: paged.items,
    total: activeJobs.length,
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

export const getAllJobsForAdmin = wrap(async (req, res) => {
  const rawJobs = await loadAllJobs()
  let scopedJobs = rawJobs
  if (req.user && !isPrivilegedAdmin(req.user)) {
    scopedJobs = rawJobs.filter((j) => doesJobBelongToRecruiter(j, req.user))
  }
  const filtered = req.query?.status || req.query?.search || req.query?.q
    ? filterAndSortJobs(scopedJobs, req.query, { includeInactive: true })
    : scopedJobs
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(filtered, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  res.setHeader('X-Total-Count', String(paged.total))
  res.setHeader('X-Page', String(paged.page))
  res.setHeader('X-Limit', String(paged.limit))
  res.setHeader('X-Total-Pages', String(paged.totalPages))
  return res.json({
    success: true,
    jobs: paged.items,
    total: filtered.length,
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

export const getJobDetailsMain = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const job = await getJobByIdAndIncrementViews(rawId, {
    user: req.user || null,
    visitorKey: extractVisitorKey(req)
  })
  return res.json({ success: true, job, ...job })
})

export const renewJob = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const job = await renewJobRecord(rawId, req.validatedBody || req.body || {}, req.user)
  return res.json({
    success: true,
    message: `Job renewed (${job.status}) until ${job.deadline || job.expiryDate}`,
    job,
    ...job
  })
})

export const updateJobStatus = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const job = await changeJobStatusRecord(rawId, req.validatedBody || req.body || {}, req.user)
  return res.json({
    success: true,
    message: `Job status updated to ${job.status}`,
    job,
    ...job
  })
})

export const getExpiringJobs = wrap(async (req, res) => {
  const summary = await getExpiringJobsSummary(req.user, { days: req.query.days })
  return res.json({ success: true, ...summary })
})

export const getFeaturedJobs = wrap(async (_req, res) => {
  const jobs = await getFeaturedJobsList()
  return res.json({ success: true, jobs })
})

export const getRecommendedJobs = wrap(async (req, res) => {
  const jobs = await getRecommendedJobsList(req.user)
  return res.json({ success: true, jobs })
})

export const searchJobsMain = wrap(async (req, res) => {
  const allJobs = await loadAllJobs()
  const jobs = filterAndSortJobs(allJobs, req.query, { includeInactive: false }).map(sanitizePublicJob)
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(jobs, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  res.setHeader('X-Total-Count', String(paged.total))
  res.setHeader('X-Page', String(paged.page))
  res.setHeader('X-Limit', String(paged.limit))
  res.setHeader('X-Total-Pages', String(paged.totalPages))
  return res.json({
    success: true,
    jobs: paged.items,
    total: jobs.length,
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

export const getSimilarJobs = wrap(async (req, res) => {
  const jobs = await getSimilarJobsList(req.params.id)
  return res.json({ success: true, jobs })
})

export const getSavedJobsMain = wrap(async (req, res) => {
  const jobs = await getSavedJobsExpanded(req.user)
  const savedJobIds = await getSavedJobIds(req.user)
  return res.json({ success: true, savedJobs: jobs, savedJobIds })
})

export const saveJobMain = wrap(async (req, res) => {
  const savedJobIds = await getSavedJobIds(req.user)
  const exists = savedJobIds.some((id) => sameId(id, req.params.id))
  const next = exists ? savedJobIds : await toggleSavedJobId(req.params.id, req.user)
  return res.json({ success: true, message: 'Job saved', savedJobIds: next })
})

export const unsaveJobMain = wrap(async (req, res) => {
  const savedJobIds = await getSavedJobIds(req.user)
  const exists = savedJobIds.some((id) => sameId(id, req.params.id))
  const next = exists ? await toggleSavedJobId(req.params.id, req.user) : savedJobIds
  return res.json({ success: true, message: 'Job removed from saved', savedJobIds: next })
})

export const getReferralJobs = wrap(async (req, res) => {
  const jobs = filterAndSortJobs(await loadAllJobs(), {}, { includeInactive: false }).filter(
    (job) => job.verified || job.directEmployer
  )
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(jobs, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  return res.json({ success: true, jobs: paged.items, total: jobs.length })
})

export const validateBattleArenaLevel = wrap(async (req, res) => {
  const result = await validateBattleArenaEligibility(req.params.jobId, req.user || req.result)
  return res.json({ success: true, ...result })
})

export const openJob = wrap(async (req, res) => {
  const job = await toggleJobActiveStatus(req.params.id, true, req.user)
  return res.json({ success: true, message: 'Job opened successfully', job })
})

export const closeJob = wrap(async (req, res) => {
  const job = await toggleJobActiveStatus(req.params.id, false, req.user)
  return res.json({ success: true, message: 'Job closed successfully', job })
})

export const getJobAnalytics = wrap(async (req, res) => {
  const analytics = await getJobAnalyticsById(req.params.jobId, req.user)
  return res.json({ success: true, analytics })
})

export const getAllJobsAnalytics = wrap(async (req, res) => {
  const analytics = await getAllJobsAnalyticsSummary(req.user)
  return res.json({ success: true, analytics })
})
