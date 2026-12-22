import express from 'express'
import * as jobEligibilityCodeController from '../controllers/jobEligibilityCodeController.js'
import { PERMISSIONS } from '../config/permissions.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { generateCodesSchema, updateCodeSchema, verifyCodeSchema } from '../validators/adminValidator.js'

const jobEligibilityCodeRouter = express.Router()

// Job Seeker Route
jobEligibilityCodeRouter.post('/verify', userMiddleware, validateBody(verifyCodeSchema), jobEligibilityCodeController.verifyCode)

// Recruiter / Admin / Super Admin Routes
jobEligibilityCodeRouter.post('/generate', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), validateBody(generateCodesSchema), jobEligibilityCodeController.generateCodes)
jobEligibilityCodeRouter.get('/job/:jobId', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), jobEligibilityCodeController.getCodesByJob)
jobEligibilityCodeRouter.put('/update/:codeId', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), validateBody(updateCodeSchema), jobEligibilityCodeController.updateCode)
jobEligibilityCodeRouter.delete('/delete/:codeId', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), jobEligibilityCodeController.deleteCode)
jobEligibilityCodeRouter.patch('/revoke/:codeId', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), jobEligibilityCodeController.revokeCode)
jobEligibilityCodeRouter.patch('/activate/:codeId', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), jobEligibilityCodeController.activateCode)
jobEligibilityCodeRouter.get('/:codeId', recruiterMiddleware, requirePermission(PERMISSIONS.ELIGIBILITY_CODE_MANAGE), jobEligibilityCodeController.getCode)

export default jobEligibilityCodeRouter
