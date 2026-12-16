import { Router } from 'express'
import { getResumes, createResume } from '../controllers/resumeController.js'

const router = Router()

router.get('/', getResumes)
router.post('/', createResume)

export default router
