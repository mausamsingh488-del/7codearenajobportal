import { Router } from 'express'
import { askHiringAssistant } from '../controllers/aiAssistantController.js'

const router = Router()

router.post('/hiring-assistant', askHiringAssistant)

export default router
