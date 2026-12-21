import { Router } from 'express'
import {
  getResumes,
  createResume,
  setDefaultResume,
  deleteResume
} from '../controllers/resumeController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import upload from '../middlewares/uploadMiddleware.js'

const router = Router()

router.get('/', userMiddleware, getResumes)
router.post('/', userMiddleware, upload.fields([{ name: 'resume', maxCount: 1 }]), createResume)
router.patch('/:id/default', userMiddleware, setDefaultResume)
router.delete('/:id', userMiddleware, deleteResume)

export default router
