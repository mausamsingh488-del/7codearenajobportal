import { Router } from 'express'
import { getSavedJobs, toggleSavedJob } from '../controllers/savedJobController.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'

const router = Router()

router.get('/', optionalAuth, getSavedJobs)
router.post('/toggle', optionalAuth, toggleSavedJob)

export default router
