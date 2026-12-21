import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-phase5-qa-db.json')

let server
let baseUrl

const SUPER_TOKEN = 'Bearer mock-token:usr-p5-super:mausamsingh488@gmail.com:super_admin'
const ADMIN_TOKEN = 'Bearer mock-token:usr-p5-admin:opsadmin@7codearena.dev:admin'
const RECRUITER_TOKEN = 'Bearer mock-token:usr-p5-rec:hiring@lumina.dev:recruiter'
const REJECTED_REC_TOKEN = 'Bearer mock-token:usr-p5-rec2:bad@spam.dev:recruiter'
const SEEKER_TOKEN = 'Bearer mock-token:usr-p5-seeker:student@7codearena.dev:user'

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

test('Phase 5 QA: Auth, session, validation, and error handling states behave accurately', async () => {
  const unauthMe = await fetch(`${baseUrl}/api/auth/me`)
  assert.equal(unauthMe.status, 401)

  const unknownRoute = await fetch(`${baseUrl}/api/does-not-exist`)
  assert.equal(unknownRoute.status, 404)

  const missingJob = await fetch(`${baseUrl}/api/jobs/999999`)
  assert.equal(missingJob.status, 404)

  const invalidStatus = await fetch(`${baseUrl}/api/admin/users/usr-p5-seeker/status`, {
    method: 'PATCH',
    headers: { Authorization: SUPER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'invalid_state' })
  })
  assert.equal(invalidStatus.status, 400)
})

test('Phase 5 QA: Complete Admin approval/rejection workflow and Recruiter-to-Job-Seeker E2E journey', async () => {
  // Register 2 recruiters + 1 seeker
  const recA = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'hiring@lumina.dev',
      name: 'Lumina Talent',
      role: 'recruiter',
      companyName: 'Lumina Systems'
    })
  })
  assert.equal(recA.status, 201)

  const recB = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: REJECTED_REC_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'bad@spam.dev',
      name: 'Spam Account',
      role: 'recruiter',
      companyName: 'Spam Org'
    })
  })
  assert.equal(recB.status, 201)

  const seekerReg = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@7codearena.dev',
      name: 'Ananya Sen',
      role: 'user',
      state: 'West Bengal'
    })
  })
  assert.equal(seekerReg.status, 201)

  // Admin approves Recruiter A and rejects Recruiter B
  const approveA = await fetch(`${baseUrl}/api/admin/users/usr-p5-rec/status`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(approveA.status, 200)

  const rejectB = await fetch(`${baseUrl}/api/admin/users/usr-p5-rec2/status`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'rejected' })
  })
  assert.equal(rejectB.status, 200)

  // Rejected recruiter remains blocked from posting jobs
  const blockedPost = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: REJECTED_REC_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Blocked Posting', company: 'Spam Org', pay: '₹5 LPA' })
  })
  assert.equal(blockedPost.status, 403)

  // Approved recruiter publishes 2 jobs; admin rejects 1 and keeps 1 Active
  const job1Res = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Frontend Architect P5',
      company: 'Lumina Systems',
      category: 'Engineering',
      mode: 'Remote',
      type: 'Full-time',
      expLevel: '1–3 yrs',
      loc: 'Kolkata',
      pay: '₹14–18 LPA',
      skills: ['React', 'JavaScript', 'CSS']
    })
  })
  assert.equal(job1Res.status, 201)
  const job1 = await job1Res.json()

  const job2Res = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Unverified Fee Listing',
      company: 'Lumina Systems',
      pay: '₹2 LPA',
      skills: ['Excel']
    })
  })
  assert.equal(job2Res.status, 201)
  const job2 = await job2Res.json()

  const rejectJob2 = await fetch(`${baseUrl}/api/admin/jobs/${job2.id}/moderate`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'reject', reason: 'Incomplete salary/role details' })
  })
  assert.equal(rejectJob2.status, 200)
  assert.equal((await rejectJob2.json()).job.status, 'Rejected')

  const approveJob1 = await fetch(`${baseUrl}/api/admin/jobs/${job1.id}/moderate`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'approve' })
  })
  assert.equal(approveJob1.status, 200)

  // Job Seeker creates alert, searches/filters, applies, and files a support ticket
  const alertRes = await fetch(`${baseUrl}/api/job-alerts`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'React Remote', keyword: 'React', workMode: 'Remote', frequency: 'daily' })
  })
  assert.equal(alertRes.status, 201)

  const searchRes = await fetch(`${baseUrl}/api/jobs?q=Frontend+Architect+P5&company=Lumina+Systems`)
  assert.equal(searchRes.status, 200)
  const hits = await searchRes.json()
  assert.ok(hits.some((j) => j.id === job1.id))

  const applyRes = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: job1.id, resume: 'Ananya_P5.pdf', coverNote: 'Built production React SPAs.' })
  })
  assert.equal(applyRes.status, 201)
  const appDoc = await applyRes.json()

  // Recruiter updates application status -> schedules interview -> messages candidate
  const shortlistRes = await fetch(`${baseUrl}/job/application/${appDoc.id}/status`, {
    method: 'PUT',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Interview Scheduled' })
  })
  assert.equal(shortlistRes.status, 200)

  const msgRes = await fetch(`${baseUrl}/api/messages`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: 'recruiter', applicationId: appDoc.id, text: 'Looking forward to meeting you!' })
  })
  assert.equal(msgRes.status, 201)

  // Support ticket submitted by job seeker
  const ticketRes = await fetch(`${baseUrl}/api/tickets`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'Applications', subject: 'Confirm slot timing', desc: 'Checking IST slot.' })
  })
  assert.equal(ticketRes.status, 201)
  assert.equal((await ticketRes.json()).subject, 'Confirm slot timing')

  // Verify audit logs recorded admin moderation actions
  const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs?limit=10`, {
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(logsRes.status, 200)
  const logsData = (await logsRes.json()).data
  assert.ok(Array.isArray(logsData) && logsData.length >= 2)
})
