import { Router } from 'express'
import { getSavedJobs, toggleSavedJob } from '../controllers/savedJobController.js'

const router = Router()

router.get('/', getSavedJobs)
router.post('/toggle', toggleSavedJob)

export default router
