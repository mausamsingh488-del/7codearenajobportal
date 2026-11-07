import { Router } from 'express'
import { getOverview } from '../controllers/systemController.js'

const router = Router()

router.get(['/', '/api', '/api/', '/api/health'], getOverview)

export default router
