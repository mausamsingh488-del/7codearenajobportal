import { Router } from 'express'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import {
  getResumeProfiles,
  createResumeProfile,
  updateResumeProfile,
  deleteResumeProfile,
  aiGenerateResumeContent,
  analyzeAtsResume,
  getPublicProfile
} from '../controllers/resumeStudioController.js'

const router = Router()

router.get('/resume-profiles', userMiddleware, getResumeProfiles)
router.post('/resume-profiles', userMiddleware, createResumeProfile)
router.put('/resume-profiles/:id', userMiddleware, updateResumeProfile)
router.delete('/resume-profiles/:id', userMiddleware, deleteResumeProfile)
router.post('/resume-profiles/ai-generate', userMiddleware, aiGenerateResumeContent)

router.post('/ats/analyze', userMiddleware, analyzeAtsResume)
router.get('/public-profile/:slug', optionalAuth, getPublicProfile)

export default router
