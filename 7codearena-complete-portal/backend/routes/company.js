import { Router } from 'express'
import { getCompany, updateCompany } from '../controllers/companyController.js'
import { verifyFirebaseToken, requireApprovedAdmin } from '../middleware/auth.js'

const router = Router()

router.get('/', getCompany)
router.put('/', verifyFirebaseToken, requireApprovedAdmin, updateCompany)

export default router
