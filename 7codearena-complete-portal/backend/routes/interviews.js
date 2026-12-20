import { Router } from 'express'
import {
  getInterviews,
  createInterview,
  updateInterview,
  respondInterview
} from '../controllers/interviewController.js'
import { PERMISSIONS } from '../config/permissions.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createInterviewSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', optionalAuth, getInterviews)
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.INTERVIEW_MANAGE), validateBody(createInterviewSchema), createInterview)
router.patch('/:id(\\d+)/respond', userMiddleware, respondInterview)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.INTERVIEW_MANAGE), updateInterview)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.INTERVIEW_MANAGE), updateInterview)

export default router
