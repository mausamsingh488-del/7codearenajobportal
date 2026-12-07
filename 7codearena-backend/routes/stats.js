import { Router } from 'express'
import { getJobseekerStats, getRecruiterStats, getRecruiterOverview } from '../controllers/statsController.js'

const router = Router()

router.get('/jobseeker', getJobseekerStats)
router.get('/recruiter', getRecruiterStats)
router.get('/recruiter-overview', getRecruiterOverview)

export default router
