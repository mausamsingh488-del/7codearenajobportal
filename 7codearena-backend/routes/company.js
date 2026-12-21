import { Router } from 'express'
import { getCompany, updateCompany, uploadCompanyLogo, verifyCompany } from '../controllers/companyController.js'
import upload from '../middlewares/uploadMiddleware.js'
import {
  getTeamMembers,
  inviteTeamMember,
  updateTeamMember,
  deleteTeamMember,
  getSettings,
  updateSettings,
  getSubscription,
  updateSubscription
} from '../controllers/platformExtrasController.js'
import { PERMISSIONS } from '../config/permissions.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import { adminOnlyMiddleware } from '../middlewares/adminMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import {
  updateCompanySchema,
  verifyCompanySchema,
  createTeamMemberSchema,
  updateTeamMemberSchema,
  updateCompanySettingsSchema,
  updateSubscriptionSchema
} from '../validators/portalValidator.js'

const router = Router()

router.get('/', recruiterMiddleware, getCompany)
router.put('/', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), validateBody(updateCompanySchema), updateCompany)
router.post('/logo', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), upload.fields([{ name: 'logo', maxCount: 1 }]), uploadCompanyLogo)
router.post('/verify', recruiterMiddleware, validateBody(verifyCompanySchema), verifyCompany)

router.get('/team', recruiterMiddleware, getTeamMembers)
router.post('/team', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), validateBody(createTeamMemberSchema), inviteTeamMember)
router.patch('/team/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), validateBody(updateTeamMemberSchema), updateTeamMember)
router.put('/team/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), validateBody(updateTeamMemberSchema), updateTeamMember)
router.delete('/team/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), deleteTeamMember)

router.get('/settings', recruiterMiddleware, getSettings)
router.put('/settings', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), validateBody(updateCompanySettingsSchema), updateSettings)
router.patch('/settings', recruiterMiddleware, requirePermission(PERMISSIONS.COMPANY_UPDATE), validateBody(updateCompanySettingsSchema), updateSettings)

router.get('/subscription', recruiterMiddleware, getSubscription)
router.put('/subscription', adminOnlyMiddleware, validateBody(updateSubscriptionSchema), updateSubscription)
router.patch('/subscription', adminOnlyMiddleware, validateBody(updateSubscriptionSchema), updateSubscription)

export default router
