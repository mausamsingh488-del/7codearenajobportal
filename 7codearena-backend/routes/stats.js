import { Router } from 'express'
import { getJobseekerStats, getRecruiterStats } from '../controllers/statsController.js'

const router = Router()

router.get('/jobseeker', getJobseekerStats)
router.get('/recruiter', getRecruiterStats)

export default router
