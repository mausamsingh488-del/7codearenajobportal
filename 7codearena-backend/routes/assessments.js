import { Router } from 'express'
import {
  getAssessments,
  getQuestions,
  getSubmissions,
  getMySubmissions,
  submitAssessment,
  createAssessment
} from '../controllers/assessmentController.js'
import { PERMISSIONS } from '../config/permissions.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createAssessmentSchema, submitAssessmentSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getAssessments)
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.ASSESSMENT_MANAGE), validateBody(createAssessmentSchema), createAssessment)
router.get('/questions', userMiddleware, getQuestions)
router.get('/submissions', recruiterMiddleware, requirePermission(PERMISSIONS.ASSESSMENT_MANAGE), getSubmissions)
router.get('/my-submissions', userMiddleware, getMySubmissions)
router.post('/submit', userMiddleware, validateBody(submitAssessmentSchema), submitAssessment)

export default router
