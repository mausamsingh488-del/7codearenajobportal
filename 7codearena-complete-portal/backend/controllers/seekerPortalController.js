import { wrap } from '../utils/response.js'
import {
  listJobAlerts,
  createJobAlertRecord,
  updateJobAlertRecord,
  deleteJobAlertRecord,
  listCompanyReviews,
  createCompanyReviewRecord,
  computeSalaryInsights,
  createJobReportRecord,
  listJobReports
} from '../services/seekerPortalService.js'

// GET /api/job-alerts
export const getJobAlerts = wrap(async (req, res) => {
  return res.json(await listJobAlerts(req.user))
})

// POST /api/job-alerts
export const createJobAlert = wrap(async (req, res) => {
  const created = await createJobAlertRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})

// PATCH /api/job-alerts/:id
export const updateJobAlert = wrap(async (req, res) => {
  const updated = await updateJobAlertRecord(req.params.id, req.body || {})
  return res.json(updated)
})

// DELETE /api/job-alerts/:id
export const deleteJobAlert = wrap(async (req, res) => {
  return res.json(await deleteJobAlertRecord(req.params.id))
})

// GET /api/reviews
export const getCompanyReviews = wrap(async (req, res) => {
  return res.json(await listCompanyReviews(req.query.company || ''))
})

// POST /api/reviews
export const createCompanyReview = wrap(async (req, res) => {
  const created = await createCompanyReviewRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})

// GET /api/salary-insights
export const getSalaryInsights = wrap(async (_req, res) => {
  return res.json(await computeSalaryInsights())
})

// POST /api/job-reports
export const createJobReport = wrap(async (req, res) => {
  const report = await createJobReportRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(report)
})

// GET /api/job-reports
export const getJobReports = wrap(async (_req, res) => {
  return res.json(await listJobReports())
})
