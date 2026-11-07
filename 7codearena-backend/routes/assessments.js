import { Router } from 'express'
import { getAssessments, getQuestions, getSubmissions, submitAssessment } from '../controllers/assessmentController.js'

const router = Router()

router.get('/', getAssessments)
router.get('/questions', getQuestions)
router.get('/submissions', getSubmissions)
router.post('/submit', submitAssessment)

export default router
