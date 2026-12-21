import { Router } from 'express'
import { askHiringAssistant, getAiEngineStatus, getSeekerAtsSummary } from '../controllers/aiAssistantController.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { aiLimiter } from '../middlewares/rateLimiter.js'
import { validateBody } from '../validators/validate.js'
import { aiPromptSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/status', userMiddleware, getAiEngineStatus)
router.get('/seeker-ats', userMiddleware, getSeekerAtsSummary)
router.post('/hiring-assistant', aiLimiter, recruiterMiddleware, validateBody(aiPromptSchema), askHiringAssistant)

export default router
