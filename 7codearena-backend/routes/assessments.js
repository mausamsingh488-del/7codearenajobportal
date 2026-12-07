import { Router } from 'express'
import { getAssessments, getQuestions, getSubmissions, submitAssessment, createAssessment } from '../controllers/assessmentController.js'

const router = Router()

router.get('/', getAssessments)
router.post('/', createAssessment)
router.get('/questions', getQuestions)
router.get('/submissions', getSubmissions)
router.post('/submit', submitAssessment)

export default router
