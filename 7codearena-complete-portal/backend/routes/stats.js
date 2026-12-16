import { Router } from 'express'
import { optionalAuth } from '../middleware/auth.js'
import {
  getJobseekerStats,
  getRecruiterStats,
  getRecruiterOverview,
  getSeekerOverview
} from '../controllers/statsController.js'

const router = Router()

router.get('/jobseeker', getJobseekerStats)
router.get('/seeker-overview', optionalAuth, getSeekerOverview)
router.get('/recruiter', getRecruiterStats)
router.get('/recruiter-overview', getRecruiterOverview)

export default router
