import { Router } from 'express'
import {
  getAssessments,
  getQuestions,
  getSubmissions,
  submitAssessment,
  createAssessment
} from '../controllers/assessmentController.js'
import { PERMISSIONS } from '../config/permissions.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createAssessmentSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', optionalAuth, getAssessments)
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.ASSESSMENT_MANAGE), validateBody(createAssessmentSchema), createAssessment)
router.get('/questions', optionalAuth, getQuestions)
router.get('/submissions', recruiterMiddleware, requirePermission(PERMISSIONS.ASSESSMENT_MANAGE), getSubmissions)
router.post('/submit', optionalAuth, submitAssessment)

export default router
