import { Router } from 'express'
import { getCompany, updateCompany, verifyCompany } from '../controllers/companyController.js'
import { PERMISSIONS } from '../config/permissions.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'

const router = Router()

router.get('/', optionalAuth, getCompany)
router.put('/', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), updateCompany)
router.post('/verify', recruiterMiddleware, verifyCompany)

export default router
