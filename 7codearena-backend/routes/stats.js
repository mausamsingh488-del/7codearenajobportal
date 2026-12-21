import { Router } from 'express'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import {
  getJobseekerStats,
  getRecruiterStats,
  getRecruiterOverview,
  getSeekerOverview
} from '../controllers/statsController.js'

const router = Router()

router.get('/jobseeker', userMiddleware, getJobseekerStats)
router.get('/seeker-overview', userMiddleware, getSeekerOverview)
router.get('/recruiter', recruiterMiddleware, getRecruiterStats)
router.get('/recruiter-overview', recruiterMiddleware, getRecruiterOverview)

export default router
