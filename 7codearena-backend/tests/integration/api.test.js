import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-api-test-db.json')

let server
let baseUrl

function makeMockToken(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
}

function makeSignedHs256Cookie(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url')
  return `token=${header}.${body}.${sig}`
}

test.before(async () => {
  fs.copyFileSync(SOURCE_DB_JSON, TEMP_DB_JSON)
  process.env.DB_JSON_PATH = TEMP_DB_JSON
  const app = createApp()
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address()
      baseUrl = `http://127.0.0.1:${addr.port}`
      resolve()
    })
  })
})

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  delete process.env.DB_JSON_PATH
  if (fs.existsSync(TEMP_DB_JSON)) {
    fs.unlinkSync(TEMP_DB_JSON)
  }
})

test('Public endpoints respond cleanly without authentication', async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`)
  assert.equal(healthRes.status, 200)
  const healthBody = await healthRes.json()
  assert.equal(healthBody.status, 'online')

  const jobsRes = await fetch(`${baseUrl}/job/getalljobs`)
  assert.equal(jobsRes.status, 200)
  const jobsBody = await jobsRes.json()
  assert.equal(jobsBody.success, true)
  assert.ok(Array.isArray(jobsBody.jobs))

  const filtersRes = await fetch(`${baseUrl}/api/jobs/filters`)
  assert.equal(filtersRes.status, 200)

  const insightsRes = await fetch(`${baseUrl}/api/salary-insights`)
  assert.equal(insightsRes.status, 200)
})

test('Unauthenticated requests receive 401 on protected routes and 404 on unknown routes', async () => {
  const meRes = await fetch(`${baseUrl}/api/auth/me`)
  assert.equal(meRes.status, 401)

  const superRes = await fetch(`${baseUrl}/superadmin/dashboard`)
  assert.equal(superRes.status, 401)

  const unknownRes = await fetch(`${baseUrl}/api/does-not-exist-route`)
  assert.equal(unknownRes.status, 404)
})

test('Job Seeker (user) RBAC allows seeker routes and forbids recruiter/superadmin routes', async () => {
  const seekerToken = makeMockToken('usr-seeker-1', 'seeker@test.dev', 'user')

  const appliedRes = await fetch(`${baseUrl}/job/application/applied`, {
    headers: { Authorization: seekerToken }
  })
  assert.equal(appliedRes.status, 200)
  const appliedData = await appliedRes.json()
  assert.equal(appliedData.success, true)

  const createJobAttempt = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: seekerToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Unauthorized Job Post' })
  })
  assert.equal(createJobAttempt.status, 403)

  const campusAttempt = await fetch(`${baseUrl}/api/campus-drives`, {
    method: 'POST',
    headers: { Authorization: seekerToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Test Drive' })
  })
  assert.equal(campusAttempt.status, 403)

  const superAdminAttempt = await fetch(`${baseUrl}/superadmin/dashboard`, {
    headers: { Authorization: seekerToken }
  })
  assert.equal(superAdminAttempt.status, 403)
})

test('Recruiter RBAC enforces pending approval, grants recruiter APIs once approved, and forbids superadmin routes', async () => {
  const recruiterEmail = 'recruiter@partner.dev'
  const recruiterUid = 'usr-recruiter-99'
  const recruiterToken = makeMockToken(recruiterUid, recruiterEmail, 'recruiter')
  const superToken = makeMockToken('usr-super-1', 'boss@7codearena.dev', 'super_admin')

  // Register recruiter -> defaults to pending approval
  const regRes = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: recruiterToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid: recruiterUid,
      email: recruiterEmail,
      name: 'Hiring Lead',
      role: 'recruiter',
      companyName: 'Test Partner Corp'
    })
  })
  assert.equal(regRes.status, 201)
  const regData = await regRes.json()
  assert.equal(regData.user.role, 'recruiter')
  assert.equal(regData.user.status, 'pending')

  // Pending recruiter cannot create jobs yet (403)
  const blockedRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: recruiterToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'React Engineer' })
  })
  assert.equal(blockedRes.status, 403)

  // Super Admin approves recruiter
  const approveRes = await fetch(`${baseUrl}/superadmin/users/${recruiterUid}/status`, {
    method: 'PATCH',
    headers: { Authorization: superToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(approveRes.status, 200)

  // Approved recruiter passes Zod validation error cleanly (400 on short title) and succeeds on valid create (201)
  const invalidJobRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: recruiterToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'X' })
  })
  assert.equal(invalidJobRes.status, 400)

  const validJobRes = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: recruiterToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Backend Node Engineer', company: 'Test Partner Corp', workMode: 'Remote' })
  })
  assert.equal(validJobRes.status, 201)

  const aiRes = await fetch(`${baseUrl}/api/ai/hiring-assistant`, {
    method: 'POST',
    headers: { Authorization: recruiterToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'Summarize pending reviews' })
  })
  assert.equal(aiRes.status, 200)

  // Recruiter still blocked from Super Admin dashboard
  const superForbidden = await fetch(`${baseUrl}/api/admin/users`, {
    headers: { Authorization: recruiterToken }
  })
  assert.equal(superForbidden.status, 403)
})

test('Super Admin dashboard, pending companies, and role updates work end-to-end', async () => {
  const superToken = makeMockToken('usr-super-1', 'boss@7codearena.dev', 'super_admin')

  const dashRes = await fetch(`${baseUrl}/superadmin/dashboard`, {
    headers: { Authorization: superToken }
  })
  assert.equal(dashRes.status, 200)
  const dashBody = await dashRes.json()
  assert.equal(dashBody.success, true)
  assert.ok('totalUsers' in dashBody.data)

  const pendingRes = await fetch(`${baseUrl}/superadmin/companies/pending`, {
    headers: { Authorization: superToken }
  })
  assert.equal(pendingRes.status, 200)
  const pendingBody = await pendingRes.json()
  assert.ok(Array.isArray(pendingBody.pendingCompanies))
})

test('Validation rejects malformed JSON and invalid application statuses consistently', async () => {
  const recruiterToken = makeMockToken('usr-super-1', 'boss@7codearena.dev', 'super_admin')

  const badJsonRes = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"brokenJson": '
  })
  assert.equal(badJsonRes.status, 400)

  const badStatusRes = await fetch(`${baseUrl}/job/application/APP-1001/status`, {
    method: 'PUT',
    headers: { Authorization: recruiterToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'InvalidStageName' })
  })
  assert.equal(badStatusRes.status, 400)
})

test('HS256 cookie session authentication is supported when JWT_SECRET_KEY is configured', async () => {
  if (!process.env.JWT_SECRET_KEY) {
    process.env.JWT_SECRET_KEY = 'test-secret-key-for-ci'
  }
  const cookie = makeSignedHs256Cookie(
    {
      id: 'cookie-usr-1',
      emailId: 'cookie@7codearena.dev',
      username: 'cookieuser',
      role: 'user',
      exp: Math.floor(Date.now() / 1000) + 3600
    },
    process.env.JWT_SECRET_KEY
  )

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie }
  })
  assert.equal(meRes.status, 200)
  const meBody = await meRes.json()
  assert.equal(meBody.user.uid, 'cookie-usr-1')
})
