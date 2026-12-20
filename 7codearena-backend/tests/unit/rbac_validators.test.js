import test from 'node:test'
import assert from 'node:assert/strict'
import { ROLES, normalizeRole, isSuperAdminRole, isRecruiterOrAdminRole, isAllowedRole } from '../../config/roles.js'
import { PERMISSIONS, ALL_PERMISSIONS, RECRUITER_DEFAULT_PERMISSIONS } from '../../config/permissions.js'
import { requirePermission } from '../../middlewares/requirePermissionMiddleware.js'
import { requireRole, requireApprovedRecruiter } from '../../middlewares/authMiddleware.js'
import { validateBody } from '../../validators/validate.js'
import { createJobSchema } from '../../validators/jobValidator.js'
import { createApplicationSchema, updateApplicationStatusSchema } from '../../validators/applicationValidator.js'
import { getAnnualSalaryNumber } from '../../utils/salaryHelper.js'

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    }
  }
  return res
}

test('RBAC role helpers normalize superadmin variants and check recruiter/admin hierarchy', () => {
  assert.equal(normalizeRole('superadmin'), ROLES.SUPER_ADMIN)
  assert.equal(normalizeRole('super_admin'), ROLES.SUPER_ADMIN)
  assert.equal(normalizeRole('recruiter'), ROLES.RECRUITER)
  assert.equal(normalizeRole('user'), ROLES.JOB_SEEKER)
  assert.equal(isSuperAdminRole('superadmin'), true)
  assert.equal(isRecruiterOrAdminRole('recruiter'), true)
  assert.equal(isRecruiterOrAdminRole('user'), false)
  assert.equal(isAllowedRole('super_admin', ['user']), true)
  assert.equal(isAllowedRole('recruiter', ['recruiter', 'admin']), true)
  assert.equal(isAllowedRole('user', ['recruiter', 'admin']), false)
})

test('PERMISSIONS include main platform and recruiter permissions', () => {
  assert.ok(ALL_PERMISSIONS.includes(PERMISSIONS.JOB_CREATE))
  assert.ok(ALL_PERMISSIONS.includes(PERMISSIONS.APPLICATION_UPDATE))
  assert.ok(RECRUITER_DEFAULT_PERMISSIONS.includes(PERMISSIONS.COMPANY_UPDATE))
})

test('requireApprovedRecruiter blocks pending recruiters and seekers while allowing approved recruiters & superadmin', () => {
  const pendingReq = { user: { role: 'recruiter', status: 'pending', recruiterStatus: 'pending' } }
  const pendingRes = mockRes()
  let called = false
  requireApprovedRecruiter(pendingReq, pendingRes, () => { called = true })
  assert.equal(called, false)
  assert.equal(pendingRes.statusCode, 403)

  const seekerReq = { user: { role: 'user', status: 'approved' } }
  const seekerRes = mockRes()
  requireApprovedRecruiter(seekerReq, seekerRes, () => { called = true })
  assert.equal(called, false)
  assert.equal(seekerRes.statusCode, 403)

  const approvedReq = { user: { role: 'recruiter', status: 'approved', recruiterStatus: 'approved' } }
  const approvedRes = mockRes()
  requireApprovedRecruiter(approvedReq, approvedRes, () => { called = true })
  assert.equal(called, true)

  called = false
  const superReq = { user: { role: 'super_admin', status: 'approved' } }
  requireApprovedRecruiter(superReq, mockRes(), () => { called = true })
  assert.equal(called, true)
})

test('requirePermission enforces scoped permissions for recruiters/admins and lets superadmin bypass', () => {
  const guard = requirePermission(PERMISSIONS.JOB_DELETE)
  const deniedReq = { user: { role: 'recruiter', permissions: [PERMISSIONS.JOB_READ] } }
  const deniedRes = mockRes()
  let nextCalled = false
  guard(deniedReq, deniedRes, () => { nextCalled = true })
  assert.equal(nextCalled, false)
  assert.equal(deniedRes.statusCode, 403)

  const allowedReq = { user: { role: 'super_admin', permissions: [] } }
  guard(allowedReq, mockRes(), () => { nextCalled = true })
  assert.equal(nextCalled, true)
})

test('requireRole enforces role restriction accurately', () => {
  const guard = requireRole('admin', 'recruiter')
  const res = mockRes()
  let ok = false
  guard({ user: { role: 'user' } }, res, () => { ok = true })
  assert.equal(ok, false)
  assert.equal(res.statusCode, 403)
})

test('Validators reject invalid job and application status payloads cleanly', () => {
  const validateJob = validateBody(createJobSchema)
  let err = null
  validateJob({ body: { title: 'A' } }, {}, (e) => { err = e })
  assert.ok(err)
  assert.equal(err.statusCode, 400)

  const validateStatus = validateBody(updateApplicationStatusSchema)
  let statusErr = null
  validateStatus({ body: { status: 'NotARealStatus' } }, {}, (e) => { statusErr = e })
  assert.ok(statusErr)
  assert.equal(statusErr.statusCode, 400)
})

test('Salary helper parses LPA and monthly stipends consistently', () => {
  assert.equal(getAnnualSalaryNumber({ pay: '₹8–12 LPA' }), 1200000)
  assert.equal(getAnnualSalaryNumber({ pay: '₹25,000/month' }), 300000)
})
