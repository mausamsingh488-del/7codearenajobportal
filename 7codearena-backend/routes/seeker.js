import { Router } from 'express'
import { optionalAuth, verifyFirebaseToken, requireRole } from '../middleware/auth.js'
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

// Job Alerts
router.get('/job-alerts', optionalAuth, getJobAlerts)
router.post('/job-alerts', optionalAuth, createJobAlert)
router.patch('/job-alerts/:id(\\d+)', optionalAuth, updateJobAlert)
router.delete('/job-alerts/:id(\\d+)', optionalAuth, deleteJobAlert)

// Company Reviews & Ratings
router.get('/reviews', getCompanyReviews)
router.post('/reviews', optionalAuth, createCompanyReview)

// Salary & Stipend Insights
router.get('/salary-insights', getSalaryInsights)

// Job Scam / Fraud Reporting
router.post('/job-reports', optionalAuth, createJobReport)
router.get('/job-reports', verifyFirebaseToken, requireRole('superadmin'), getJobReports)

export default router
