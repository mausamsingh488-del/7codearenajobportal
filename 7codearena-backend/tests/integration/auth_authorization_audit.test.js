import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'
import ENV, { getSessionCookieOptions, validateProductionEnvReport } from '../../config/env.js'
import { readDbJson } from '../../utils/helpers.js'
import { clearTokenRevocationCaches } from '../../utils/tokenRevocation.js'
import { PERMISSIONS, RECRUITER_DEFAULT_PERMISSIONS } from '../../config/permissions.js'
import { requirePermission } from '../../middlewares/requirePermissionMiddleware.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-auth-audit-db.json')

let server
let baseUrl

function tok(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
}

function signHs256Jwt(payload, secret) {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url')
  return `${h}.${p}.${s}`
}

const SUPER_TOK = tok('audit-super-1', 'super@7codearena.dev', 'super_admin')
const ADMIN_TOK = tok('audit-admin-approved', 'adm_ok@7codearena.dev', 'admin')
const REC_A_TOK = tok('audit-rec-a', 'reca@alphacorp.dev', 'recruiter')
const REC_B_TOK = tok('audit-rec-b', 'recb@betacorp.dev', 'recruiter')
const SEEKER_TOK = tok('audit-seek-1', 'seeker1@test.dev', 'user')
const VICTIM_TOK = tok('audit-victim-1', 'victim@test.dev', 'user')

test.before(async () => {
  clearTokenRevocationCaches()
  process.env.ALLOW_MOCK_AUTH = 'true'
  const seed = JSON.parse(fs.readFileSync(SOURCE_DB_JSON, 'utf8'))
  seed.users = [
    ...(seed.users || []).filter((u) => !String(u.role || '').toLowerCase().includes('super')),
    {
      uid: 'audit-super-1',
      email: 'super@7codearena.dev',
      name: 'Audit SuperAdmin',
      role: 'super_admin',
      status: 'approved',
      emailVerified: true
    }
  ]
  seed.jobs = [
    ...(seed.jobs || []),
    {
      id: 9501,
      title: 'Legacy Unowned Job',
      company: 'Legacy Corp',
      status: 'Active',
      isActive: true
    },
    {
      id: 9502,
      title: 'Recruiter A Secret Draft',
      company: 'Alpha Corp',
      createdBy: 'audit-rec-a',
      ownerUid: 'audit-rec-a',
      status: 'Draft',
      isActive: false
    }
  ]
  seed.candidates = [
    ...(seed.candidates || []),
    {
      id: 9501,
      name: 'Audit Candidate A',
      email: 'auditcand@test.dev',
      ownerUid: 'audit-rec-a',
      companyName: 'Alpha Corp',
      status: 'New'
    }
  ]
  seed.submissions = [
    ...(seed.submissions || []),
    {
      id: 'SUB-9502',
      candidateUid: 'audit-seek-1',
      candidateName: 'Unowned Sub',
      testId: 1,
      testTitle: 'Leaked Check',
      score: 90,
      flags: 'Clean'
    }
  ]
  seed.campusDrives = [
    ...(seed.campusDrives || []),
    {
      id: 9502,
      title: 'Unowned Secret Campus Drive',
      mode: 'Online',
      status: 'Active'
    },
    {
      id: 9503,
      title: 'Recruiter A Private Drive',
      ownerUid: 'audit-rec-a',
      mode: 'Hybrid',
      status: 'Active'
    }
  ]
  fs.writeFileSync(TEMP_DB_JSON, JSON.stringify(seed, null, 2))
  process.env.DB_JSON_PATH = TEMP_DB_JSON

  const app = createApp()
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`
      resolve()
    })
  })
})

test.after(async () => {
  process.env.ALLOW_MOCK_AUTH = 'true'
  if (server) {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
  delete process.env.DB_JSON_PATH
  if (fs.existsSync(TEMP_DB_JSON)) {
    fs.unlinkSync(TEMP_DB_JSON)
  }
})

test('1. Mock tokens are rejected everywhere when ALLOW_MOCK_AUTH=false or NODE_ENV=production', async () => {
  const prevMock = process.env.ALLOW_MOCK_AUTH
  const prevEnv = process.env.NODE_ENV
  try {
    process.env.ALLOW_MOCK_AUTH = 'false'
    for (const badToken of [
      tok('hacker', 'hacker@evil.dev', 'superadmin'),
      'Bearer plain-raw-uid-token',
      'Bearer eyJhbGciOiJub25lIn0.eyJ1aWQiOiJoYWNrZXIiLCJyb2xlIjoic3VwZXJhZG1pbiJ9.'
    ]) {
      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: badToken, Connection: 'close' }
      })
      assert.equal(meRes.status, 503)

      const adminRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
        headers: { Authorization: badToken, Connection: 'close' }
      })
      assert.equal(adminRes.status, 503)

      // optionalAuth drops rejected mock/invalid tokens to anonymous: public active jobs only, zero drafts
      const optRes = await fetch(`${baseUrl}/api/jobs?scope=recruiter&q=Recruiter+A+Secret+Draft`, {
        headers: { Authorization: badToken, Connection: 'close' }
      })
      assert.equal(optRes.status, 200)
      const optList = await optRes.json()
      assert.equal(optList.some((j) => j.id === 9502), false)

      const optDraftDetail = await fetch(`${baseUrl}/api/jobs/9502`, {
        headers: { Authorization: badToken, Connection: 'close' }
      })
      assert.equal(optDraftDetail.status, 410)
    }

    process.env.ALLOW_MOCK_AUTH = 'true'
    process.env.NODE_ENV = 'production'
    const prodRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: SUPER_TOK, Connection: 'close' }
    })
    assert.equal(prodRes.status, 503)

    // Expired/corrupt HS256 cookie or bearer token on optionalAuth continues anonymously too
    const expiredOpt = await fetch(`${baseUrl}/api/jobs?scope=recruiter&q=Recruiter+A+Secret+Draft`, {
      headers: { Cookie: 'token=not-a-valid-jwt', Connection: 'close' }
    })
    assert.equal(expiredOpt.status, 200)
    const expJobs = await expiredOpt.json()
    assert.equal(expJobs.some((j) => j.id === 9502), false)
  } finally {
    process.env.ALLOW_MOCK_AUTH = prevMock
    process.env.NODE_ENV = prevEnv
  }
})

test('2. requirePermission denies empty array [] (no bypass) and restricts missing permissions to role defaults', () => {
  const makeRes = () => ({
    statusCode: 200,
    status(c) { this.statusCode = c; return this },
    json(b) { this.body = b; return this }
  })

  // Empty array on non-superadmin must ALWAYS deny 403
  let called = false
  const emptyRes = makeRes()
  requirePermission(PERMISSIONS.JOB_READ)(
    { user: { role: 'recruiter', permissions: [] } },
    emptyRes,
    () => { called = true }
  )
  assert.equal(called, false)
  assert.equal(emptyRes.statusCode, 403)

  // Missing permissions on recruiter allows role default JOB_READ, denies APPLICATION_DELETE
  called = false
  requirePermission(PERMISSIONS.JOB_READ)(
    { user: { role: 'recruiter' } },
    makeRes(),
    () => { called = true }
  )
  assert.equal(called, true)

  called = false
  const nonDefaultRes = makeRes()
  requirePermission(PERMISSIONS.APPLICATION_DELETE)(
    { user: { role: 'recruiter' } },
    nonDefaultRes,
    () => { called = true }
  )
  assert.equal(called, false)
  assert.equal(nonDefaultRes.statusCode, 403)
})

test('3. Register-profile ignores body.uid, blocks re-registration role escalation, and forces pending approval for admin/recruiter', async () => {
  // Register victim first as user
  const victimReg = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: VICTIM_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: 'audit-victim-1', email: 'victim@test.dev', name: 'Victim User', role: 'user' })
  })
  assert.equal(victimReg.status, 201)

  // Seeker tries to overwrite victim-uid via body.uid AND escalate role
  const hijackAttempt = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: 'audit-victim-1', email: 'seeker1@test.dev', name: 'Seeker One', role: 'user' })
  })
  assert.equal(hijackAttempt.status, 201)
  const hijackData = (await hijackAttempt.json()).user
  assert.equal(hijackData.uid, 'audit-seek-1')

  // Victim name must remain untouched
  const victimMe = await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: VICTIM_TOK } })).json()
  assert.equal(victimMe.user.name, 'Victim User')
  assert.equal(victimMe.user.role, 'user')

  // Seeker re-registers requesting role='recruiter' -> must remain 'user' (no role elevation via re-registration)
  const reRegEscalate = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'seeker1@test.dev', name: 'Seeker Escalate', role: 'recruiter' })
  })
  assert.equal(reRegEscalate.status, 201)
  const reRegUser = (await reRegEscalate.json()).user
  assert.equal(reRegUser.role, 'user')
  assert.equal(reRegUser.status, 'approved')

  // Admin signup request starts pending and is blocked by adminOnlyMiddleware until SuperAdmin approves
  const pendingAdminTok = tok('audit-admin-pending', 'pend_adm@7codearena.dev', 'admin')
  const pendingAdminReg = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: pendingAdminTok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'pend_adm@7codearena.dev', name: 'Pending Admin', role: 'admin' })
  })
  assert.equal(pendingAdminReg.status, 201)
  const pAdmin = (await pendingAdminReg.json()).user
  assert.equal(pAdmin.role, 'admin')
  assert.equal(pAdmin.status, 'pending')

  const pendingDash = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Authorization: pendingAdminTok } })
  assert.equal(pendingDash.status, 403)

  const approveAdm = await fetch(`${baseUrl}/superadmin/users/audit-admin-pending/status`, {
    method: 'PATCH',
    headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(approveAdm.status, 200)

  const approvedDash = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Authorization: pendingAdminTok } })
  assert.equal(approvedDash.status, 200)
})

test('4. Cross-recruiter isolation on Eligibility Codes, DELETE /job/application/admin/:id, and unowned jobs', async () => {
  // Register and approve Recruiter A & Recruiter B
  for (const [token, email, name, comp, uid] of [
    [REC_A_TOK, 'reca@alphacorp.dev', 'Rec A', 'Alpha Corp', 'audit-rec-a'],
    [REC_B_TOK, 'recb@betacorp.dev', 'Rec B', 'Beta Corp', 'audit-rec-b']
  ]) {
    await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, role: 'recruiter', companyName: comp })
    })
    await fetch(`${baseUrl}/api/admin/users/${uid}/status`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' })
    })
  }

  // Recruiter A creates Job A
  const jobARes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Alpha Role',
      company: 'Alpha Corp',
      status: 'Active',
      verified: false,
      featured: true,
      createdBy: 'audit-rec-b',
      ownerUid: 'audit-rec-b',
      companyId: 'spoof-comp',
      apps: 999,
      views: 9999
    })
  })
  assert.equal(jobARes.status, 201)
  const jobA = await jobARes.json()
  assert.equal(jobA.createdBy, 'audit-rec-a')
  assert.equal(jobA.featured, false)
  assert.equal(jobA.apps, 0)
  assert.equal(jobA.views, 0)

  // Unowned job 9501: Recruiter cannot modify or delete, Admin can
  const unownedPut = await fetch(`${baseUrl}/api/jobs/9501`, {
    method: 'PUT',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Stolen Legacy Job' })
  })
  assert.equal(unownedPut.status, 403)

  // Recruiter A generates eligibility code on Job A
  const genRes = await fetch(`${baseUrl}/jobEligibilityCode/generate`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: jobA.id, count: 1 })
  })
  assert.equal(genRes.status, 201)
  const codeA = (await genRes.json()).code

  // Recruiter B blocked from ALL eligibility code endpoints for Job A / Code A
  assert.equal((await fetch(`${baseUrl}/jobEligibilityCode/generate`, {
    method: 'POST',
    headers: { Authorization: REC_B_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: jobA.id, count: 1 })
  })).status, 403)
  assert.equal((await fetch(`${baseUrl}/jobEligibilityCode/job/${jobA.id}`, { headers: { Authorization: REC_B_TOK } })).status, 403)
  assert.equal((await fetch(`${baseUrl}/jobEligibilityCode/${codeA.id}`, { headers: { Authorization: REC_B_TOK } })).status, 403)
  assert.equal((await fetch(`${baseUrl}/jobEligibilityCode/update/${codeA.id}`, {
    method: 'PUT',
    headers: { Authorization: REC_B_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes: 'tampered' })
  })).status, 403)
  assert.equal((await fetch(`${baseUrl}/jobEligibilityCode/revoke/${codeA.id}`, {
    method: 'PATCH',
    headers: { Authorization: REC_B_TOK }
  })).status, 403)
  assert.equal((await fetch(`${baseUrl}/jobEligibilityCode/delete/${codeA.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_B_TOK }
  })).status, 403)

  // Seeker applies to Job A
  const applyRes = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: jobA.id, resume: 'Resume.pdf' })
  })
  assert.equal(applyRes.status, 201)
  const appA = (await applyRes.json()).application

  // Default Recruiter A lacks APPLICATION_DELETE -> 403
  const noPermDel = await fetch(`${baseUrl}/job/application/admin/${appA.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(noPermDel.status, 403)

  // Grant APPLICATION_DELETE to BOTH Recruiter A & Recruiter B:
  // Recruiter B must still get 403 on Recruiter A's application (company ownership), while Recruiter A succeeds (200)
  for (const rUid of ['audit-rec-a', 'audit-rec-b']) {
    await fetch(`${baseUrl}/api/admin/users/${rUid}/permissions`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ permissions: [...RECRUITER_DEFAULT_PERMISSIONS, PERMISSIONS.APPLICATION_DELETE] })
    })
  }
  const crossDel = await fetch(`${baseUrl}/job/application/admin/${appA.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_B_TOK }
  })
  assert.equal(crossDel.status, 403)

  const ownDel = await fetch(`${baseUrl}/job/application/admin/${appA.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(ownDel.status, 200)

  // Admin can delete any company's application via /job/application/admin/:id
  const applyRes2 = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: jobA.id, resume: 'Resume2.pdf' })
  })
  assert.equal(applyRes2.status, 201)
  const appA2 = (await applyRes2.json()).application
  const adminDel = await fetch(`${baseUrl}/job/application/admin/${appA2.id}`, {
    method: 'DELETE',
    headers: { Authorization: ADMIN_TOK }
  })
  assert.equal(adminDel.status, 200)
})

test('5. Mass-assignment & role-header spoofing cannot mutate protected fields', async () => {
  // Spoofing headers or body role while DB user is 'user' fails admin/recruiter gates
  const headerSpoof = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: {
      Authorization: SEEKER_TOK,
      'x-user-role': 'superadmin',
      'x-role': 'admin'
    }
  })
  assert.equal(headerSpoof.status, 403)

  // Seeker tries mass-assignment on /api/profile, /api/auth/profile, /api/auth/preferences
  await fetch(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Clean Seeker',
      role: 'superadmin',
      status: 'approved',
      verified: true,
      ownerUid: 'someone-else',
      companyId: 'hijack-comp',
      isDemoSeed: true
    })
  })
  await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Clean Seeker',
      role: 'superadmin',
      status: 'suspended',
      permissions: [PERMISSIONS.ADMIN_DELETE],
      companyId: 'hijack'
    })
  })
  await fetch(`${baseUrl}/api/auth/preferences`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emailAlerts: false,
      role: 'admin',
      isSuperAdmin: true
    })
  })

  // Recruiter A tries mass-assignment on candidate, interview, campus drive, company settings
  const jobsAfter = readDbJson()
  const savedProfile = jobsAfter['profile_audit-seek-1'] || {}
  assert.equal(savedProfile.ownerUid, 'audit-seek-1')
  assert.equal(savedProfile.role, undefined)
  assert.equal(savedProfile.verified, undefined)
  assert.equal(savedProfile.companyId, undefined)
  assert.equal(savedProfile.isDemoSeed, undefined)

  const seekerUser = (jobsAfter.users || []).find((u) => u.uid === 'audit-seek-1')
  assert.equal(seekerUser.role, 'user')
  assert.equal(seekerUser.status, 'approved')
  assert.deepEqual(seekerUser.permissions, [])

  const candUpd = await fetch(`${baseUrl}/api/candidates/9501`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      notes: 'Strong skills',
      ownerUid: 'evil-uid',
      companyId: 'evil-comp',
      isDemoSeed: true,
      role: 'admin'
    })
  })
  assert.equal(candUpd.status, 200)
  const candUpdated = await candUpd.json()
  assert.equal(candUpdated.ownerUid, 'audit-rec-a')
  assert.equal(candUpdated.isDemoSeed, undefined)
  assert.equal(candUpdated.role, undefined)

  const intCreate = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Interviewee', date: '2026-12-30' })
  })
  const intDoc = await intCreate.json()
  const intUpd = await fetch(`${baseUrl}/api/interviews/${intDoc.id}`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      notes: 'Updated note',
      ownerUid: 'evil-uid',
      companyId: 'evil-comp',
      candidateUid: 'evil-cand'
    })
  })
  assert.equal(intUpd.status, 200)
  const intUpdated = await intUpd.json()
  assert.equal(intUpdated.ownerUid, 'audit-rec-a')

  const driveCreate = await fetch(`${baseUrl}/api/campus-drives`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Audit Drive' })
  })
  const driveDoc = await driveCreate.json()
  const driveUpd = await fetch(`${baseUrl}/api/campus-drives/${driveDoc.id}`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'Online',
      ownerUid: 'evil-uid',
      companyId: 'evil-comp'
    })
  })
  assert.equal(driveUpd.status, 200)
  const driveUpdated = await driveUpd.json()
  assert.equal(driveUpdated.ownerUid, 'audit-rec-a')
})

test('6. Token revocation (verifyIdToken checkRevoked=true, POST /api/auth/logout, role/suspension revoke)', async () => {
  // Confirm Firebase checkRevoked=true flag is wired in authMiddleware.js
  const authMwSrc = fs.readFileSync(
    path.resolve(__dirname, '../../middlewares/authMiddleware.js'),
    'utf8'
  )
  assert.ok(authMwSrc.includes('verifyIdToken(token, true)'))

  const prevSecret = process.env.JWT_SECRET_KEY
  try {
    process.env.JWT_SECRET_KEY = 'audit-hs256-secret-key'
    const uid = 'audit-hs256-user'
    await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: tok(uid, 'hs256@test.dev', 'user'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'hs256@test.dev', name: 'Session User', role: 'user' })
    })

    const oldIat = Math.floor(Date.now() / 1000) - 30
    const oldCookie = signHs256Jwt({ uid, email: 'hs256@test.dev', role: 'user', iat: oldIat }, process.env.JWT_SECRET_KEY)

    const okBefore = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: `token=${oldCookie}` } })
    assert.equal(okBefore.status, 200)

    // Logout clears cookie and revokes active token immediately
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: `token=${oldCookie}` }
    })
    assert.equal(logoutRes.status, 200)
    const setCookieHeader = logoutRes.headers.get('set-cookie') || ''
    assert.ok(setCookieHeader.includes('token=;') && setCookieHeader.includes('HttpOnly'))

    const rejectedAfterLogout = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: `token=${oldCookie}` } })
    assert.equal(rejectedAfterLogout.status, 401)

    // Token issued before role change is revoked immediately on admin role change; new token gets new role
    const preChangeCookie = signHs256Jwt(
      { uid, email: 'hs256@test.dev', role: 'user', iat: Math.floor(Date.now() / 1000) - 20 },
      process.env.JWT_SECRET_KEY
    )
    const roleChangeRes = await fetch(`${baseUrl}/api/admin/users/${uid}/role`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'recruiter' })
    })
    assert.equal(roleChangeRes.status, 200)

    const staleAfterRoleChange = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: `token=${preChangeCookie}` } })
    assert.equal(staleAfterRoleChange.status, 401)

    const freshCookie = signHs256Jwt(
      { uid, email: 'hs256@test.dev', role: 'user', iat: Math.floor(Date.now() / 1000) + 5 },
      process.env.JWT_SECRET_KEY
    )
    const meNewRole = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: `token=${freshCookie}` } })
    assert.equal(meNewRole.status, 200)
    assert.equal((await meNewRole.json()).user.role, 'recruiter')

    // Suspending account revokes tokens and blocks next request (401/403)
    await fetch(`${baseUrl}/api/admin/users/${uid}/status`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'suspended' })
    })
    const afterSuspend = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: `token=${freshCookie}` } })
    assert.ok([401, 403].includes(afterSuspend.status))
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET_KEY
    else process.env.JWT_SECRET_KEY = prevSecret
  }
})

test('7. SUPERADMIN_EMAIL promotion requires email_verified=true & last superadmin cannot be demoted, suspended, or deleted', async () => {
  const prevSuperEmail = process.env.SUPERADMIN_EMAIL
  try {
    process.env.SUPERADMIN_EMAIL = 'verified-boss@7ca.dev'
    const unverifiedTok = `${tok('unverified-boss', 'verified-boss@7ca.dev', 'user')}:unverified`
    await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: unverifiedTok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'verified-boss@7ca.dev', name: 'Unverified Boss', role: 'user' })
    })
    const unvMe = await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: unverifiedTok } })).json()
    assert.equal(unvMe.user.role, 'user')
    assert.equal((await fetch(`${baseUrl}/superadmin/dashboard`, { headers: { Authorization: unverifiedTok } })).status, 403)

    const verifiedTok = `${tok('verified-boss', 'verified-boss@7ca.dev', 'user')}:verified`
    await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: verifiedTok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'verified-boss@7ca.dev', name: 'Verified Boss', role: 'user' })
    })
    const verMe = await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: verifiedTok } })).json()
    assert.equal(verMe.user.role, 'superadmin')

    // Demote verified-boss so ONLY audit-super-1 remains as the sole superadmin
    assert.equal((await fetch(`${baseUrl}/api/admin/users/verified-boss/role`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'user' })
    })).status, 200)

    // Use another caller token (audit-admin-approved isn't superadmin, so register temporary superadmin only if needed —
    // even better: audit-super-1 attempts self OR another superadmin attempts last remaining approved superadmin!)
    // Seed a second superadmin and demote audit-super-1 to verify last-superadmin block even by another superadmin:
    const tempSuperTok = tok('audit-super-2', 'super2@7ca.dev', 'super_admin')
    await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: tempSuperTok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'super2@7ca.dev', name: 'Temp Super', role: 'user' })
    })
    await fetch(`${baseUrl}/api/admin/users/audit-super-2/role`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'super_admin' })
    })
    // Now delete audit-super-1 -> succeeds because audit-super-2 still exists
    assert.equal((await fetch(`${baseUrl}/api/admin/users/audit-super-1`, {
      method: 'DELETE',
      headers: { Authorization: tempSuperTok }
    })).status, 200)

    // Re-attempting to demote/suspend/delete audit-super-2 when it's the sole superadmin -> blocked 400
    assert.equal((await fetch(`${baseUrl}/api/admin/users/audit-super-2/role`, {
      method: 'PATCH',
      headers: { Authorization: tempSuperTok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'user' })
    })).status, 400)
    assert.equal((await fetch(`${baseUrl}/api/admin/users/audit-super-2/status`, {
      method: 'PATCH',
      headers: { Authorization: tempSuperTok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'suspended' })
    })).status, 400)
    assert.equal((await fetch(`${baseUrl}/api/admin/users/audit-super-2`, {
      method: 'DELETE',
      headers: { Authorization: tempSuperTok }
    })).status, 400)

    // Verify AuditLog recorded role/status/permission changes
    const logsRes = await (await fetch(`${baseUrl}/api/admin/audit-logs?limit=50`, {
      headers: { Authorization: ADMIN_TOK }
    })).json()
    const actions = new Set((logsRes.data || []).map((l) => l.action))
    assert.ok(actions.has('USER_ROLE_CHANGED'))
    assert.ok(actions.has('USER_STATUS_CHANGED'))
    assert.ok(actions.has('ADMIN_PERMISSIONS_UPDATED'))
  } finally {
    if (prevSuperEmail === undefined) delete process.env.SUPERADMIN_EMAIL
    else process.env.SUPERADMIN_EMAIL = prevSuperEmail
  }
})

test('8. /download guard, /public-profile optionalAuth, leak fixes, CORS/cookie/rate-limits & no user enumeration', async () => {
  // GET /download & /api/download: 401 unauth, 403 non-superadmin, 404 disabled by default for superadmin
  assert.equal((await fetch(`${baseUrl}/download`)).status, 401)
  assert.equal((await fetch(`${baseUrl}/api/download`, { headers: { Authorization: SEEKER_TOK } })).status, 403)
  assert.equal((await fetch(`${baseUrl}/api/download`, { headers: { Authorization: ADMIN_TOK } })).status, 403)
  assert.equal((await fetch(`${baseUrl}/download`, { headers: { Authorization: tok('audit-super-2', 'super2@7ca.dev', 'super_admin') } })).status, 404)

  // /public-profile/me uses optionalAuth so authenticated seeker resolves own profile_<uid>
  const pubMeRes = await fetch(`${baseUrl}/api/public-profile/me`, { headers: { Authorization: SEEKER_TOK } })
  assert.equal(pubMeRes.status, 200)
  const pubMe = await pubMeRes.json()
  assert.equal(pubMe.name, 'Clean Seeker')

  // Leak fixes: unowned submission hidden from recruiters; unowned campus drive hidden; omitted message target rejected
  const subsRes = await (await fetch(`${baseUrl}/api/assessments/submissions`, { headers: { Authorization: REC_B_TOK } })).json()
  assert.equal(subsRes.some((s) => s.id === 'SUB-9502'), false)

  const drivesRes = await (await fetch(`${baseUrl}/api/campus-drives`, { headers: { Authorization: REC_B_TOK } })).json()
  assert.equal(drivesRes.some((d) => d.id === 9502 || d.id === 9503), false)

  const omittedMsgRes = await fetch(`${baseUrl}/api/messages`, {
    method: 'POST',
    headers: { Authorization: REC_B_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Unsolicited blast without recipient' })
  })
  assert.equal(omittedMsgRes.status, 400)

  // Cookie production flags, strict CORS without wildcard, rate limits & non-enumerating responses
  const prodCookie = getSessionCookieOptions(true)
  assert.deepEqual(prodCookie, { httpOnly: true, secure: true, sameSite: 'none', path: '/' })

  const prevClientUrl = process.env.CLIENT_URL
  try {
    process.env.CLIENT_URL = '*,https://7codearena.com'
    assert.equal(ENV.CORS_ORIGINS.includes('*'), false)
    assert.ok(validateProductionEnvReport({ ...process.env, CLIENT_URL: '*' }).missingRequired.some((m) => m.includes('*')))
  } finally {
    if (prevClientUrl === undefined) delete process.env.CLIENT_URL
    else process.env.CLIENT_URL = prevClientUrl
  }

  // Rate limits & non-enumerating responses on verification-resend and password-reset
  const resendRes = await fetch(`${baseUrl}/api/auth/verification-resend`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK }
  })
  assert.equal(resendRes.status, 200)
  assert.ok(Number(resendRes.headers.get('ratelimit-limit')) <= 5)

  const resetKnown = await fetch(`${baseUrl}/api/auth/password-reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'seeker1@test.dev' })
  })
  const resetUnknown = await fetch(`${baseUrl}/api/auth/password-reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nobody-does-not-exist-999@example.com' })
  })
  assert.equal(resetKnown.status, 200)
  assert.equal(resetUnknown.status, 200)
  assert.ok(Number(resetKnown.headers.get('ratelimit-limit')) <= 5)
  assert.deepEqual(await resetKnown.json(), await resetUnknown.json())
})

test('9. Comprehensive :id IDOR sweep: second user receives 403/404 across all :id routes', async () => {
  // Create owner resources for Seeker 1 & Recruiter A
  const jobARes = await (await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'IDOR Job A', company: 'Alpha Corp', status: 'Active' })
  })).json()
  const appRes = await (await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: jobARes.id, resume: 'SeekerResume.pdf' })
  })).json()
  const appId = appRes.application.id
  const resumeDoc = await (await fetch(`${baseUrl}/api/resumes`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'IDOR_Resume.pdf' })
  })).json()
  const rpDoc = await (await fetch(`${baseUrl}/api/resume-profiles`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'IDOR Profile', targetRole: 'SWE' })
  })).json()
  const alertDoc = await (await fetch(`${baseUrl}/api/job-alerts`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'IDOR Alert', keyword: 'React' })
  })).json()
  const refDoc = (await (await fetch(`${baseUrl}/api/referrals`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ candidateName: 'Friend', candidateEmail: 'friend@test.dev', role: 'SDE' })
  })).json()).referral
  const notifList = await (await fetch(`${baseUrl}/api/notifications`, { headers: { Authorization: SEEKER_TOK } })).json()
  const notifId = notifList[0].id
  const teamMember = (await (await fetch(`${baseUrl}/api/company/team`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alpha Team', email: 'alphateam@alphacorp.dev', role: 'Reviewer' })
  })).json()).member
  const interviewA = await (await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ applicationId: appId, name: 'Seeker', date: '2026-12-30' })
  })).json()

  const checks = [
    // Job routes as Recruiter B on Recruiter A's job
    ['PUT', `/api/jobs/${jobARes.id}`, REC_B_TOK, { title: 'Hijack' }],
    ['PATCH', `/api/jobs/${jobARes.id}`, REC_B_TOK, { title: 'Hijack' }],
    ['POST', `/api/jobs/${jobARes.id}/renew`, REC_B_TOK, { expiryDurationDays: 30 }],
    ['PATCH', `/api/jobs/${jobARes.id}/status`, REC_B_TOK, { status: 'Closed' }],
    ['DELETE', `/api/jobs/${jobARes.id}`, REC_B_TOK],
    ['POST', `/job/renew/${jobARes.id}`, REC_B_TOK, { expiryDurationDays: 30 }],
    ['PATCH', `/job/status/${jobARes.id}`, REC_B_TOK, { status: 'Closed' }],
    ['PUT', `/job/update/${jobARes.id}`, REC_B_TOK, { title: 'Hijack' }],
    ['DELETE', `/job/delete/${jobARes.id}`, REC_B_TOK],
    ['PATCH', `/job/open/${jobARes.id}`, REC_B_TOK],
    ['PATCH', `/job/close/${jobARes.id}`, REC_B_TOK],
    ['GET', `/job/admin/analytics/${jobARes.id}`, REC_B_TOK],
    // Application routes (Seeker 2 & Recruiter B)
    ['GET', `/job/application/${appId}`, VICTIM_TOK],
    ['PATCH', `/job/application/${appId}/withdraw`, VICTIM_TOK, { reason: 'Hijack' }],
    ['DELETE', `/job/application/${appId}`, VICTIM_TOK],
    ['GET', `/job/application/${appId}`, REC_B_TOK],
    ['GET', `/job/application/job/${jobARes.id}`, REC_B_TOK],
    ['GET', `/job/application/admin/job/${jobARes.id}`, REC_B_TOK],
    ['PUT', `/job/application/${appId}/status`, REC_B_TOK, { status: 'Shortlisted' }],
    ['PUT', `/job/application/admin/${appId}/status`, REC_B_TOK, { status: 'Shortlisted' }],
    ['DELETE', `/job/application/admin/${appId}`, REC_B_TOK],
    ['PUT', `/api/applications/${appId}`, REC_B_TOK, { status: 'Shortlisted' }],
    ['PATCH', `/api/applications/${appId}`, REC_B_TOK, { status: 'Shortlisted' }],
    // Candidates, Team, Campus, Interviews (cross-company / cross-user)
    ['GET', '/api/candidates/9501', REC_B_TOK],
    ['PUT', '/api/candidates/9501', REC_B_TOK, { notes: 'Hijack' }],
    ['PATCH', '/api/candidates/9501', REC_B_TOK, { notes: 'Hijack' }],
    ['PATCH', `/api/company/team/${teamMember.id}`, REC_B_TOK, { role: 'Admin' }],
    ['PUT', `/api/company/team/${teamMember.id}`, REC_B_TOK, { role: 'Admin' }],
    ['DELETE', `/api/company/team/${teamMember.id}`, REC_B_TOK],
    ['PATCH', '/api/campus-drives/9503', REC_B_TOK, { mode: 'Offline' }],
    ['PUT', '/api/campus-drives/9503', REC_B_TOK, { mode: 'Offline' }],
    ['PUT', `/api/interviews/${interviewA.id}`, REC_B_TOK, { notes: 'Hijack' }],
    ['PATCH', `/api/interviews/${interviewA.id}`, REC_B_TOK, { notes: 'Hijack' }],
    ['PATCH', `/api/interviews/${interviewA.id}/respond`, VICTIM_TOK, { status: 'Confirmed' }],
    // Seeker private :id routes as second seeker (VICTIM_TOK)
    ['POST', `/api/notifications/${notifId}/toggle`, VICTIM_TOK],
    ['PATCH', `/api/notifications/${notifId}/read`, VICTIM_TOK],
    ['POST', `/api/notifications/${notifId}/read`, VICTIM_TOK],
    ['PATCH', `/api/notifications/${notifId}/unread`, VICTIM_TOK],
    ['POST', `/api/notifications/${notifId}/unread`, VICTIM_TOK],
    ['DELETE', `/api/notifications/${notifId}`, VICTIM_TOK],
    ['PATCH', `/api/resumes/${resumeDoc.id}/default`, VICTIM_TOK],
    ['DELETE', `/api/resumes/${resumeDoc.id}`, VICTIM_TOK],
    ['PUT', `/api/resume-profiles/${rpDoc.id}`, VICTIM_TOK, { title: 'Hijack' }],
    ['DELETE', `/api/resume-profiles/${rpDoc.id}`, VICTIM_TOK],
    ['PATCH', `/api/job-alerts/${alertDoc.id}`, VICTIM_TOK, { active: false }],
    ['DELETE', `/api/job-alerts/${alertDoc.id}`, VICTIM_TOK],
    ['DELETE', `/api/referrals/${refDoc.id}`, VICTIM_TOK],
    // FAQ & Admin :id routes as non-admin (REC_B_TOK)
    ['PATCH', '/api/faqs/1', REC_B_TOK, { answer: 'Hijack' }],
    ['DELETE', '/api/faqs/1', REC_B_TOK],
    ['PATCH', `/api/admin/jobs/${jobARes.id}/moderate`, REC_B_TOK, { status: 'Rejected' }],
    ['PATCH', `/api/admin/applications/${appId}/moderate`, REC_B_TOK, { reported: true }],
    ['PATCH', '/api/admin/users/audit-seek-1/status', REC_B_TOK, { status: 'suspended' }]
  ]

  for (const [method, url, token, body] of checks) {
    const res = await fetch(`${baseUrl}${url}`, {
      method,
      headers: {
        Authorization: token,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    })
    assert.ok([403, 404].includes(res.status), `Expected 403/404 for ${method} ${url}, got ${res.status}`)
  }
})
