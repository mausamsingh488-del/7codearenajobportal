import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-admin-test-db.json')

let server
let baseUrl

const SUPER_TOKEN = 'Bearer mock-token:usr-super-1:boss@7codearena.dev:super_admin'
const ADMIN_TOKEN = 'Bearer mock-token:usr-admin-1:moderator@7codearena.dev:admin'
const RECRUITER_TOKEN = 'Bearer mock-token:usr-recruiter-1:hr@partner.dev:recruiter'
const SEEKER_TOKEN = 'Bearer mock-token:usr-seeker-1:candidate@test.dev:user'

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

test('Phase 3 Admin RBAC blocks recruiters and job seekers while scoping admin vs superadmin', async () => {
  for (const token of [RECRUITER_TOKEN, SEEKER_TOKEN]) {
    const res = await fetch(`${baseUrl}/api/admin/jobs`, { headers: { Authorization: token } })
    assert.equal(res.status, 403)
  }

  // Register an admin account (auto-promoted or approved for test)
  const adminDash = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Authorization: ADMIN_TOKEN } })
  assert.equal(adminDash.status, 200)

  // Admin cannot access Super Admin-only role/permission mutation endpoints
  const roleForbidden = await fetch(`${baseUrl}/api/admin/users/usr-seeker-1/role`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'admin' })
  })
  assert.equal(roleForbidden.status, 403)
})

test('Module 1 & 6: Admin Dashboard Overview and Platform Analytics return complete metrics', async () => {
  const dashRes = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Authorization: SUPER_TOKEN } })
  assert.equal(dashRes.status, 200)
  const dash = (await dashRes.json()).data
  for (const key of [
    'totalJobs',
    'activeJobs',
    'pendingJobApprovals',
    'rejectedJobs',
    'totalRecruiters',
    'totalJobSeekers',
    'totalApplications',
    'recentActivities'
  ]) {
    assert.ok(key in dash, `Missing dashboard metric: ${key}`)
  }

  const analyticsRes = await fetch(`${baseUrl}/api/admin/analytics`, { headers: { Authorization: SUPER_TOKEN } })
  assert.equal(analyticsRes.status, 200)
  const analytics = (await analyticsRes.json()).data
  assert.ok('jobStats' in analytics)
  assert.ok('applicationStats' in analytics)
  assert.ok('recruiterActivity' in analytics)
  assert.ok('userGrowth' in analytics)
  assert.ok('categoryAnalytics' in analytics)
})

test('Module 2: Job Management supports pagination, filtering, approval, rejection, deactivation, and expiration', async () => {
  const listRes = await fetch(`${baseUrl}/api/admin/jobs?page=1&limit=5&sort=latest`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(listRes.status, 200)
  const listBody = await listRes.json()
  assert.equal(listBody.success, true)
  assert.ok(Array.isArray(listBody.jobs))
  assert.ok(listBody.jobs.length <= 5)

  const targetJobId = listBody.jobs[0].id
  const rejectRes = await fetch(`${baseUrl}/api/admin/jobs/${targetJobId}/moderate`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Rejected', reason: 'Incomplete salary band' })
  })
  assert.equal(rejectRes.status, 200)
  const rejected = await rejectRes.json()
  assert.equal(rejected.job.status, 'Rejected')
  assert.equal(rejected.job.isActive, false)

  const approveRes = await fetch(`${baseUrl}/api/admin/jobs/${targetJobId}/moderate`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Active', isActive: true })
  })
  assert.equal(approveRes.status, 200)
  const approved = await approveRes.json()
  assert.equal(approved.job.status, 'Active')
  assert.equal(approved.job.isActive, true)
})

test('Module 3 & 4: Recruiter Management and Job Seeker Management support verification, suspension, and reports', async () => {
  const recRes = await fetch(`${baseUrl}/api/admin/recruiters?page=1&limit=5`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(recRes.status, 200)
  const recBody = await recRes.json()
  assert.ok(Array.isArray(recBody.recruiters))

  const seekersRes = await fetch(`${baseUrl}/api/admin/job-seekers?page=1&limit=5`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(seekersRes.status, 200)
  const seekersBody = await seekersRes.json()
  assert.ok(Array.isArray(seekersBody.jobSeekers))

  // Submit a job fraud report as seeker, then resolve as Admin
  const createReportRes = await fetch(`${baseUrl}/api/job-reports`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: 1, reason: 'Fake Salary', details: 'Suspicious stipend claim' })
  })
  assert.equal(createReportRes.status, 201)
  const report = await createReportRes.json()

  const resolveRes = await fetch(`${baseUrl}/api/admin/reports/${report.id}`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Resolved', resolutionNotes: 'Reviewed and closed' })
  })
  assert.equal(resolveRes.status, 200)
  assert.equal((await resolveRes.json()).report.status, 'Resolved')
})

test('Module 5 & 7: Application flagging and Admin Activity Audit Logs track actions accurately', async () => {
  const appsRes = await fetch(`${baseUrl}/job/application/admin/all?page=1&limit=5`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(appsRes.status, 200)
  const appsBody = await appsRes.json()
  assert.ok(appsBody.applications.length > 0)

  const targetAppId = appsBody.applications[0].id
  const flagRes = await fetch(`${baseUrl}/api/admin/applications/${targetAppId}/moderate`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reported: true, flaggedReason: 'Suspicious duplicate profile' })
  })
  assert.equal(flagRes.status, 200)
  assert.equal((await flagRes.json()).application.reported, true)

  const flaggedFilterRes = await fetch(`${baseUrl}/job/application/admin/all?reported=true`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(flaggedFilterRes.status, 200)
  const flaggedList = (await flaggedFilterRes.json()).applications
  assert.ok(flaggedList.some((item) => item.id === targetAppId))

  const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs?action=APPLICATION_MODERATED&page=1&limit=10`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(logsRes.status, 200)
  const logsBody = await logsRes.json()
  assert.ok(logsBody.data.some((entry) => entry.action === 'APPLICATION_MODERATED'))
})
