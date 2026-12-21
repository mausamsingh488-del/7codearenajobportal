import { Router } from 'express'
import userMiddleware from '../middlewares/userMiddleware.js'
import { adminOnlyMiddleware } from '../middlewares/adminMiddleware.js'
import { validateBody } from '../validators/validate.js'
import {
  createJobAlertSchema,
  createJobReportSchema,
  createReviewSchema,
  updateJobAlertSchema
} from '../validators/portalValidator.js'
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
router.get('/job-alerts', userMiddleware, getJobAlerts)
router.post('/job-alerts', userMiddleware, validateBody(createJobAlertSchema), createJobAlert)
router.patch('/job-alerts/:id(\\d+)', userMiddleware, validateBody(updateJobAlertSchema), updateJobAlert)
router.delete('/job-alerts/:id(\\d+)', userMiddleware, deleteJobAlert)

// Company Reviews & Ratings
router.get('/reviews', getCompanyReviews)
router.post('/reviews', userMiddleware, validateBody(createReviewSchema), createCompanyReview)

// Salary & Stipend Insights
router.get('/salary-insights', getSalaryInsights)

// Job Scam / Fraud Reporting (Seeker submit, Admin/Super Admin review)
router.post('/job-reports', userMiddleware, validateBody(createJobReportSchema), createJobReport)
router.get('/job-reports', adminOnlyMiddleware, getJobReports)

export default router
