import { Router } from 'express'
import { optionalAuth } from '../middleware/auth.js'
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

router.get('/resume-profiles', optionalAuth, getResumeProfiles)
router.post('/resume-profiles', optionalAuth, createResumeProfile)
router.put('/resume-profiles/:id(\\d+)', optionalAuth, updateResumeProfile)
router.delete('/resume-profiles/:id(\\d+)', optionalAuth, deleteResumeProfile)
router.post('/resume-profiles/ai-generate', optionalAuth, aiGenerateResumeContent)

router.post('/ats/analyze', optionalAuth, analyzeAtsResume)
router.get('/public-profile/:slug', getPublicProfile)

export default router
