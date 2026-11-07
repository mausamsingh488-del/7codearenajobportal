import { Router } from 'express'
import { getInterviews, createInterview, updateInterview } from '../controllers/interviewController.js'

const router = Router()

router.get('/', getInterviews)
router.post('/', createInterview)
router.put('/:id(\\d+)', updateInterview)
router.patch('/:id(\\d+)', updateInterview)

export default router
