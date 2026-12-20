import { Router } from 'express'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import { adminOnlyMiddleware } from '../middlewares/adminMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createJobAlertSchema, createJobReportSchema, createReviewSchema } from '../validators/portalValidator.js'
import {
  getJobAlerts,
  createJobAlert,
  updateJobAlert,
  deleteJobAlert,
  getCompanyReviews,
  createCompanyReview,
  getSalaryInsights,
  createJobReport,
  getJobReports
} from '../controllers/seekerPortalController.js'

const router = Router()

// Job Alerts (Job Seeker)
router.get('/job-alerts', optionalAuth, getJobAlerts)
router.post('/job-alerts', optionalAuth, validateBody(createJobAlertSchema), createJobAlert)
router.patch('/job-alerts/:id(\\d+)', optionalAuth, updateJobAlert)
router.delete('/job-alerts/:id(\\d+)', optionalAuth, deleteJobAlert)

// Company Reviews & Ratings
router.get('/reviews', getCompanyReviews)
router.post('/reviews', optionalAuth, validateBody(createReviewSchema), createCompanyReview)

// Salary & Stipend Insights
router.get('/salary-insights', getSalaryInsights)

// Job Scam / Fraud Reporting (Seeker submit, Super Admin review)
router.post('/job-reports', optionalAuth, validateBody(createJobReportSchema), createJobReport)
router.get('/job-reports', adminOnlyMiddleware, getJobReports)

export default router
