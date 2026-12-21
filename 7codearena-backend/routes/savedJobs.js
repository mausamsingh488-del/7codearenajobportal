import { Router } from 'express'
import { getSavedJobs, toggleSavedJob } from '../controllers/savedJobController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { toggleSavedJobSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getSavedJobs)
router.post('/toggle', userMiddleware, validateBody(toggleSavedJobSchema), toggleSavedJob)

export default router
