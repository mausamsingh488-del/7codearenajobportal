import { wrap } from '../utils/response.js'
import {
  verifyEligibilityCode,
  generateEligibilityCodes,
  getCodesByJob,
  getCodeById,
  updateEligibilityCode,
  deleteEligibilityCode,
  setCodeStatus,
  consumeEligibilityCode
} from '../services/jobEligibilityCodeService.js'

export { consumeEligibilityCode }

// POST /jobEligibilityCode/verify
export const verifyCode = wrap(async (req, res) => {
  const { jobId, code } = req.validatedBody || req.body || {}
  const result = await verifyEligibilityCode({ jobId, code, userId: req.user?.uid || req.user?._id })
  return res.json({ success: true, ...result })
})

// POST /jobEligibilityCode/generate
export const generateCodes = wrap(async (req, res) => {
  const body = req.validatedBody || req.body || {}
  const jobId = body.jobId || body.job
  const codes = await generateEligibilityCodes({
    jobId,
    count: body.count,
    expiresAt: body.expiresAt,
    notes: body.notes,
    issuedTo: body.issuedTo,
    user: req.user
  })
  return res.status(201).json({
    success: true,
    message: `Generated ${codes.length} eligibility code(s).`,
    codes,
    code: codes[0]
  })
})

// GET /jobEligibilityCode/job/:jobId
export const getCodesByJobController = wrap(async (req, res) => {
  const codes = await getCodesByJob(req.params.jobId, req.user)
  return res.json({ success: true, codes })
})
export { getCodesByJobController as getCodesByJob }

// GET /jobEligibilityCode/:codeId
export const getCode = wrap(async (req, res) => {
  const code = await getCodeById(req.params.codeId, req.user)
  return res.json({ success: true, code })
})

// PUT /jobEligibilityCode/update/:codeId
export const updateCode = wrap(async (req, res) => {
  const code = await updateEligibilityCode(req.params.codeId, req.validatedBody || req.body || {}, req.user)
  return res.json({ success: true, message: 'Code updated successfully', code })
})

// DELETE /jobEligibilityCode/delete/:codeId
export const deleteCode = wrap(async (req, res) => {
  await deleteEligibilityCode(req.params.codeId, req.user)
  return res.json({ success: true, message: 'Eligibility code deleted' })
})

// PATCH /jobEligibilityCode/revoke/:codeId
export const revokeCode = wrap(async (req, res) => {
  const code = await setCodeStatus(req.params.codeId, 'REVOKED', req.user)
  return res.json({ success: true, message: 'Code revoked', code })
})

// PATCH /jobEligibilityCode/activate/:codeId
export const activateCode = wrap(async (req, res) => {
  const code = await setCodeStatus(req.params.codeId, 'ACTIVE', req.user)
  return res.json({ success: true, message: 'Code activated', code })
})
