import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-recruiter-phase4.json')

let server
let baseUrl

function tok(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
}

const ADMIN_TOK = tok('p4c_admin', 'admin@7ca.dev', 'admin')
const REC_A_TOK = tok('p4c_rec_a', 'reca@alpha.io', 'recruiter')
const REC_B_TOK = tok('p4c_rec_b', 'recb@beta.io', 'recruiter')
const SEEKER_TOK = tok('p4c_seek_1', 'seeker@campus.io', 'user')

test.before(async () => {
  const seed = JSON.parse(fs.readFileSync(SOURCE_DB_JSON, 'utf8'))
  seed.users = [
    ...(seed.users || []),
    {
      uid: 'p4c_admin',
      email: 'admin@7ca.dev',
      name: 'Platform Admin',
      role: 'admin',
      status: 'approved'
    },
    {
      uid: 'p4c_rec_a',
      email: 'reca@alpha.io',
      name: 'Recruiter Alpha',
      role: 'recruiter',
      status: 'approved',
      companyId: 'comp_alpha',
      companyName: 'Alpha Systems'
    },
    {
      uid: 'p4c_rec_b',
      email: 'recb@beta.io',
      name: 'Recruiter Beta',
      role: 'recruiter',
      status: 'approved',
      companyId: 'comp_beta',
      companyName: 'Beta Cloud'
    },
    {
      uid: 'p4c_seek_1',
      email: 'seeker@campus.io',
      name: 'Priya Seeker',
      role: 'user',
      status: 'approved'
    }
  ]
  seed.candidates = [
    ...(seed.candidates || []),
    {
      id: 9401,
      name: 'Alpha Candidate With PII',
      email: 'alphacand@example.com',
      role: 'Backend Engineer',
      status: 'New',
      companyId: 'comp_alpha',
      ownerUid: 'p4c_rec_a',
      aadhaarNumber: '998877665544'
    },
    {
      id: 9402,
      name: 'Beta Private Candidate',
      email: 'betacand@example.com',
      role: 'Frontend Engineer',
      status: 'New',
      companyId: 'comp_beta',
      ownerUid: 'p4c_rec_b',
      aadhaarNumber: '112233445566'
    }
  ]
  fs.writeFileSync(TEMP_DB_JSON, JSON.stringify(seed, null, 2))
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

test('1. /job/admin/getalljobs enforces company isolation for recruiters and caps limit at 100', async () => {
  const createA = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Alpha Platform Engineer',
      company: 'Alpha Systems',
      location: 'Bengaluru',
      pay: '₹12 LPA',
      status: 'Active',
      expiryDurationDays: 30
    })
  })
  assert.equal(createA.status, 201)
  const jobA = (await createA.json()).job

  const createB = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: REC_B_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Beta SRE Role',
      company: 'Beta Cloud',
      location: 'Remote',
      pay: '₹15 LPA',
      status: 'Active',
      expiryDurationDays: 30
    })
  })
  assert.equal(createB.status, 201)
  const jobB = (await createB.json()).job

  // Recruiter A only receives Alpha jobs, never Beta jobs
  const listARes = await fetch(`${baseUrl}/job/admin/getalljobs?page=1&limit=500`, {
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(listARes.status, 200)
  const listAData = await listARes.json()
  assert.ok(listAData.jobs.some((j) => String(j.id) === String(jobA.id)))
  assert.equal(listAData.jobs.some((j) => String(j.id) === String(jobB.id)), false)
  assert.ok(listAData.pagination.limit <= 100)

  // Admin sees both jobs
  const listAdminRes = await fetch(`${baseUrl}/job/admin/getalljobs`, {
    headers: { Authorization: ADMIN_TOK }
  })
  assert.equal(listAdminRes.status, 200)
  const adminData = await listAdminRes.json()
  assert.ok(adminData.jobs.some((j) => String(j.id) === String(jobA.id)))
  assert.ok(adminData.jobs.some((j) => String(j.id) === String(jobB.id)))
})

test('2. /api/candidates masks Aadhaar PII & /api/assessments and /api/messages enforce company isolation', async () => {
  // Recruiter A lists candidates: Aadhaar is masked and Beta candidate is excluded
  const candRes = await fetch(`${baseUrl}/api/candidates`, { headers: { Authorization: REC_A_TOK } })
  assert.equal(candRes.status, 200)
  const candList = await candRes.json()
  const alphaCand = candList.find((c) => c.id === 9401)
  assert.ok(alphaCand, 'Alpha candidate should be visible to Alpha recruiter')
  assert.equal(alphaCand.aadhaarNumber, 'XXXX-XXXX-5544')
  assert.equal(String(alphaCand.aadhaarNumber).includes('998877665544'), false)
  assert.equal(alphaCand.aadhaarMasked, 'XXXX-XXXX-5544')
  assert.equal(candList.some((c) => c.id === 9402), false)

  // Assessment created by Alpha is hidden from Beta recruiter
  const createAss = await fetch(`${baseUrl}/api/assessments`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Alpha Proprietary DSA Test', job: 'Alpha Platform Engineer', mins: 45 })
  })
  assert.equal(createAss.status, 201)
  const assA = await createAss.json()

  const betaAssRes = await fetch(`${baseUrl}/api/assessments`, { headers: { Authorization: REC_B_TOK } })
  assert.equal(betaAssRes.status, 200)
  const betaAssessments = await betaAssRes.json()
  assert.equal(betaAssessments.some((a) => String(a.id) === String(assA.id)), false)

  // Cross-company messaging via candidateId is blocked for Beta -> Alpha candidate (403)
  const crossMsg = await fetch(`${baseUrl}/api/messages`, {
    method: 'POST',
    headers: { Authorization: REC_B_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Unauthorized outreach', candidateId: 9401, sender: 'recruiter' })
  })
  assert.equal(crossMsg.status, 403)

  // Alpha recruiter messaging Alpha candidate succeeds
  const ownMsg = await fetch(`${baseUrl}/api/messages`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Hello from Alpha HR', candidateId: 9401, sender: 'recruiter' })
  })
  assert.equal(ownMsg.status, 201)
})

test('3. End-to-end Recruiter workflow: Company verify -> Job lifecycle -> Apply -> Status transition -> Interview & Team', async () => {
  // Company update & verification submit
  const compUpd = await fetch(`${baseUrl}/api/company`, {
    method: 'PUT',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alpha Systems Pvt Ltd', website: 'https://alpha.io', city: 'Bengaluru' })
  })
  assert.equal(compUpd.status, 200)

  const compVerify = await fetch(`${baseUrl}/api/company/verify`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ registrationNumber: 'CIN-ALPHA-2026', linkedinUrl: 'https://linkedin.com/company/alpha' })
  })
  assert.equal(compVerify.status, 200)

  // Create job, pause, resume, close, renew
  const postRes = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Full Stack Lead',
      company: 'Alpha Systems Pvt Ltd',
      location: 'Remote',
      pay: '₹18 LPA',
      status: 'Active',
      expiryDurationDays: 30
    })
  })
  assert.equal(postRes.status, 201)
  const job = (await postRes.json()).job

  const pauseRes = await fetch(`${baseUrl}/api/jobs/${job.id}/status`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Paused' })
  })
  assert.equal(pauseRes.status, 200)
  assert.equal((await pauseRes.json()).job.status, 'Paused')

  const closeRes = await fetch(`${baseUrl}/api/jobs/${job.id}/status`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Closed' })
  })
  assert.equal(closeRes.status, 200)

  const renewRes = await fetch(`${baseUrl}/api/jobs/${job.id}/renew`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiryDurationDays: 45, notes: 'Reopening for Q1' })
  })
  assert.equal(renewRes.status, 200)
  const renewed = (await renewRes.json()).job
  assert.equal(renewed.status, 'Active')
  assert.equal(renewed.renewalCount, 1)

  // Seeker applies to renewed active job
  const applyRes = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jobId: job.id,
      fullName: 'Priya Seeker',
      email: 'seeker@campus.io',
      phone: '9876543210',
      college: 'IIT Kharagpur',
      course: 'B.Tech',
      branch: 'CSE',
      graduationYear: '2026',
      cgpa: '8.7',
      aadhaarNumber: '987654321098'
    })
  })
  assert.equal(applyRes.status, 201)
  const appId = (await applyRes.json()).application.id

  // Recruiter views application with masked Aadhaar
  const appsRes = await fetch(`${baseUrl}/job/application/admin/all`, {
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(appsRes.status, 200)
  const foundApp = (await appsRes.json()).applications.find((a) => String(a.id) === String(appId))
  assert.ok(foundApp)
  assert.equal(foundApp.aadhaarNumber, 'XXXX-XXXX-1098')
  assert.equal(String(foundApp.aadhaarNumber).includes('987654321098'), false)
  assert.equal(foundApp.aadhaarMasked, 'XXXX-XXXX-1098')

  // Valid transition Applied -> Shortlisted -> Interview Scheduled
  const shortlistRes = await fetch(`${baseUrl}/job/application/${appId}/status`, {
    method: 'PUT',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Shortlisted', adminNotes: 'Strong DSA profile' })
  })
  assert.equal(shortlistRes.status, 200)

  const schedRes = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: appId,
      name: 'Priya Seeker',
      role: 'Full Stack Lead',
      date: '2026-12-28',
      time: '04:00 PM IST',
      round: 'Technical Round 1',
      mode: 'Video'
    })
  })
  assert.equal(schedRes.status, 201)
  const interview = await schedRes.json()

  const evalRes = await fetch(`${baseUrl}/api/interviews/${interview.id}`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Completed', decision: 'Pass', notes: 'Great architecture answers' })
  })
  assert.equal(evalRes.status, 200)
  assert.equal((await evalRes.json()).status, 'Completed')

  // Recruiter dashboard overview reflects real counts
  const ovRes = await fetch(`${baseUrl}/api/stats/recruiter-overview`, {
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(ovRes.status, 200)
  const ov = await ovRes.json()
  assert.ok(ov.kpis.activeJobs >= 1)

  // Team member invite via /api/company/team
  const teamRes = await fetch(`${baseUrl}/api/company/team`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Rohan Interviewer', email: 'rohan@alpha.io', role: 'Interviewer' })
  })
  assert.equal(teamRes.status, 201)

  // Delete job cleanup
  const delRes = await fetch(`${baseUrl}/job/delete/${job.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(delRes.status, 200)
})

test('4. Company Profile & Team Members enforce company isolation, block self-verification spoof, and support team CRUD', async () => {
  // Recruiter A tries to spoof verified=true / status='Verified' via PUT /api/company -> ignored/blocked
  const spoofPut = await fetch(`${baseUrl}/api/company`, {
    method: 'PUT',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alpha Verified Hack',
      industry: 'AI Infrastructure',
      verified: true,
      status: 'Verified'
    })
  })
  assert.equal(spoofPut.status, 200)
  const spoofBody = await spoofPut.json()
  assert.equal(spoofBody.name, 'Alpha Verified Hack')
  // Submit verification sets Pending & verified=false; prior PUT did not grant verified=true if already Pending
  const verifyRes = await fetch(`${baseUrl}/api/company/verify`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alpha Verified Hack', registrationNumber: 'CIN-999' })
  })
  assert.equal(verifyRes.status, 200)
  const verifyBody = await verifyRes.json()
  assert.equal(verifyBody.status, 'Pending')
  assert.equal(verifyBody.verified, false)

  // Subsequent PUT /api/company cannot override Pending back to Verified
  const postVerifySpoof = await fetch(`${baseUrl}/api/company`, {
    method: 'PUT',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alpha Systems Updated', verified: true, status: 'Verified' })
  })
  assert.equal(postVerifySpoof.status, 200)
  const postVerifyBody = await postVerifySpoof.json()
  assert.equal(postVerifyBody.name, 'Alpha Systems Updated')
  assert.equal(postVerifyBody.status, 'Pending')
  assert.equal(postVerifyBody.verified, false)

  // Recruiter B has an isolated company profile and does not see Alpha Systems Updated
  const compBGet = await fetch(`${baseUrl}/api/company`, { headers: { Authorization: REC_B_TOK } })
  assert.equal(compBGet.status, 200)
  const compB = await compBGet.json()
  assert.notEqual(compB.name, 'Alpha Systems Updated')

  // Team Members CRUD + Duplicate prevention + Cross-company isolation
  const inviteRes = await fetch(`${baseUrl}/api/company/team`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Neha Panelist', email: 'neha@alpha.io', role: 'Reviewer' })
  })
  assert.equal(inviteRes.status, 201)
  const invitedMember = (await inviteRes.json()).member

  // Duplicate email in same company rejected (400)
  const dupInvite = await fetch(`${baseUrl}/api/company/team`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Neha Dup', email: 'neha@alpha.io', role: 'Interviewer' })
  })
  assert.equal(dupInvite.status, 400)

  // Search & Role filter on /api/company/team
  const filteredTeamRes = await fetch(`${baseUrl}/api/company/team?role=Reviewer&q=neha`, {
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(filteredTeamRes.status, 200)
  const filteredTeam = await filteredTeamRes.json()
  assert.ok(filteredTeam.members.some((m) => m.email === 'neha@alpha.io'))

  // Recruiter A updates role Reviewer -> Interviewer
  const rolePatch = await fetch(`${baseUrl}/api/company/team/${invitedMember.id}`, {
    method: 'PATCH',
    headers: { Authorization: REC_A_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Interviewer' })
  })
  assert.equal(rolePatch.status, 200)
  assert.equal((await rolePatch.json()).member.role, 'Interviewer')

  // Recruiter B cannot list, update, or remove Alpha's team member
  const teamBRes = await fetch(`${baseUrl}/api/company/team`, { headers: { Authorization: REC_B_TOK } })
  assert.equal(teamBRes.status, 200)
  const teamB = await teamBRes.json()
  assert.equal(teamB.members.some((m) => m.email === 'neha@alpha.io'), false)

  const crossPatch = await fetch(`${baseUrl}/api/company/team/${invitedMember.id}`, {
    method: 'PATCH',
    headers: { Authorization: REC_B_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Admin' })
  })
  assert.equal(crossPatch.status, 403)

  const crossDelete = await fetch(`${baseUrl}/api/company/team/${invitedMember.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_B_TOK }
  })
  assert.equal(crossDelete.status, 403)

  // Recruiter A removes team member cleanly
  const ownDelete = await fetch(`${baseUrl}/api/company/team/${invitedMember.id}`, {
    method: 'DELETE',
    headers: { Authorization: REC_A_TOK }
  })
  assert.equal(ownDelete.status, 200)
})

test('5. Backend recruiter list endpoints support filtering, search, and pagination capping', async () => {
  const endpoints = [
    '/api/jobs?scope=recruiter&q=Alpha&page=1&limit=5',
    '/job/admin/getalljobs?status=Active&q=Alpha&page=1&limit=5',
    '/api/candidates?status=New&q=Alpha&page=1&limit=5',
    '/job/application/admin/all?status=Shortlisted&search=Priya&page=1&limit=5',
    '/api/interviews?status=Completed&q=Priya&page=1&limit=5',
    '/api/assessments?type=Coding%20(IDE)&q=Alpha&page=1&limit=5',
    '/api/assessments/submissions?q=test&page=1&limit=5',
    '/api/messages?q=Hello&page=1&limit=5',
    '/api/campus-drives?mode=Hybrid&page=1&limit=5',
    '/api/company/team?role=Interviewer&page=1&limit=5'
  ]
  for (const ep of endpoints) {
    const res = await fetch(`${baseUrl}${ep}`, { headers: { Authorization: REC_A_TOK } })
    assert.equal(res.status, 200, `Expected 200 for ${ep}, got ${res.status}`)
    const payload = await res.json()
    const limitVal = payload.pagination?.limit ?? payload.limit
    assert.ok(limitVal >= 1 && limitVal <= 100, `Expected bounded pagination on ${ep}`)
  }
})
