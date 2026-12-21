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
router.patch('/:id(\\d+)/default', userMiddleware, setDefaultResume)
router.delete('/:id(\\d+)', userMiddleware, deleteResume)

export default router
