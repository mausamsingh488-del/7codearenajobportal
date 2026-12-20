import { Router } from 'express'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import {
  getJobseekerStats,
  getRecruiterStats,
  getRecruiterOverview,
  getSeekerOverview
} from '../controllers/statsController.js'

const router = Router()

router.get('/jobseeker', optionalAuth, getJobseekerStats)
router.get('/seeker-overview', optionalAuth, getSeekerOverview)
router.get('/recruiter', recruiterMiddleware, getRecruiterStats)
router.get('/recruiter-overview', optionalAuth, getRecruiterOverview)

export default router
