import { Router } from 'express'
import {
  getInterviews,
  createInterview,
  updateInterview,
  respondInterview
} from '../controllers/interviewController.js'
import { PERMISSIONS } from '../config/permissions.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import {
  createInterviewSchema,
  respondInterviewSchema,
  updateInterviewSchema
} from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getInterviews)
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.INTERVIEW_MANAGE), validateBody(createInterviewSchema), createInterview)
router.patch('/:id(\\d+)/respond', userMiddleware, validateBody(respondInterviewSchema), respondInterview)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.INTERVIEW_MANAGE), validateBody(updateInterviewSchema), updateInterview)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.INTERVIEW_MANAGE), validateBody(updateInterviewSchema), updateInterview)

export default router
