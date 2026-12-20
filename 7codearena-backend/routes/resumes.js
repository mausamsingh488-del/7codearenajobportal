import { Router } from 'express'
import {
  getResumes,
  createResume,
  setDefaultResume,
  deleteResume
} from '../controllers/resumeController.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import upload from '../middlewares/uploadMiddleware.js'

const router = Router()

router.get('/', optionalAuth, getResumes)
router.post('/', optionalAuth, upload.fields([{ name: 'resume', maxCount: 1 }]), createResume)
router.patch('/:id(\\d+)/default', optionalAuth, setDefaultResume)
router.delete('/:id(\\d+)', optionalAuth, deleteResume)

export default router
