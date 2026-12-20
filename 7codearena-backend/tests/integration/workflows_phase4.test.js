import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-phase4-test-db.json')

let server
let baseUrl

const SUPER_TOKEN = 'Bearer mock-token:usr-p4-super:boss@7codearena.dev:super_admin'
const RECRUITER_TOKEN = 'Bearer mock-token:usr-p4-recruiter:recruiter@acme.dev:recruiter'
const SEEKER_TOKEN = 'Bearer mock-token:usr-p4-seeker:seeker@campus.dev:user'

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

test('RBAC isolation: Job Seekers cannot access Recruiter or Admin endpoints, and Recruiters cannot access Admin', async () => {
  // Seeker blocked from recruiter & admin mutations/reads
  const seekerToAdmin = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Authorization: SEEKER_TOKEN } })
  assert.equal(seekerToAdmin.status, 403)

  const seekerToPostJob = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Blocked Job', company: 'X', pay: '₹8 LPA' })
  })
  assert.equal(seekerToPostJob.status, 403)

  const seekerToCompany = await fetch(`${baseUrl}/api/company`, {
    method: 'PUT',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Hijack Corp' })
  })
  assert.equal(seekerToCompany.status, 403)

  const seekerToSchedule = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Candidate', date: '2026-12-25' })
  })
  assert.equal(seekerToSchedule.status, 403)

  const seekerToAdminApps = await fetch(`${baseUrl}/job/application/admin/all`, {
    headers: { Authorization: SEEKER_TOKEN }
  })
  assert.equal(seekerToAdminApps.status, 403)

  // Recruiter blocked from admin panel
  const recruiterToAdmin = await fetch(`${baseUrl}/api/admin/jobs`, { headers: { Authorization: RECRUITER_TOKEN } })
  assert.equal(recruiterToAdmin.status, 403)
})

test('Complete Recruiter + Job Seeker end-to-end workflows persist real data', async () => {
  // 1. Register pending recruiter + superadmin approves
  const regRec = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'recruiter@acme.dev',
      name: 'Acme Hiring',
      role: 'recruiter',
      companyName: 'Acme Cloud Labs'
    })
  })
  assert.equal(regRec.status, 201)
  const recUser = (await regRec.json()).user
  assert.equal(recUser.role, 'recruiter')
  assert.equal(recUser.status, 'pending')

  const approveRec = await fetch(`${baseUrl}/api/admin/users/${recUser.uid}/status`, {
    method: 'PATCH',
    headers: { Authorization: SUPER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(approveRec.status, 200)

  // 2. Company profile management & verification submission
  const updComp = await fetch(`${baseUrl}/api/company`, {
    method: 'PUT',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Acme Cloud Labs', industry: 'Cloud SaaS', hrEmail: 'hr@acme.dev' })
  })
  assert.equal(updComp.status, 200)

  const verifyComp = await fetch(`${baseUrl}/api/company/verify`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ registrationNumber: 'U72900KA2026PTC1234', documentName: 'incorp.pdf' })
  })
  assert.equal(verifyComp.status, 200)
  const verPayload = await verifyComp.json()
  assert.equal(verPayload.status, 'Pending')
  assert.equal(verPayload.verificationDocName, 'incorp.pdf')

  // 3. Recruiter publishes & edits a job
  const createJobRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Platform Engineer P4',
      company: 'Acme Cloud Labs',
      category: 'Engineering',
      dept: 'Engineering',
      mode: 'Hybrid',
      type: 'Full-time',
      expLevel: '1–3 yrs',
      loc: 'Pune',
      pay: '₹12–16 LPA',
      skills: ['React', 'Node.js', 'TypeScript']
    })
  })
  assert.equal(createJobRes.status, 201)
  const createdJob = await createJobRes.json()
  assert.equal(createdJob.company, 'Acme Cloud Labs')

  const editJobRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}`, {
    method: 'PUT',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Senior Platform Engineer P4' })
  })
  assert.equal(editJobRes.status, 200)
  assert.equal((await editJobRes.json()).title, 'Senior Platform Engineer P4')

  // 4. Job Seeker updates profile, manages resumes, filters jobs by all 8 filters, saves & applies
  const updProf = await fetch(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Riya Sharma',
      email: 'seeker@campus.dev',
      headline: 'Full Stack Developer',
      city: 'Pune',
      skills: ['React', 'Node.js', 'TypeScript'],
      education: { college: 'COEP Pune', degree: 'B.Tech CSE', cgpa: '8.7' }
    })
  })
  assert.equal(updProf.status, 200)

  const addRes = await fetch(`${baseUrl}/api/resumes`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Riya_Sharma_P4.pdf', size: '420 KB' })
  })
  assert.equal(addRes.status, 201)
  const createdResume = await addRes.json()

  const defRes = await fetch(`${baseUrl}/api/resumes/${createdResume.id}/default`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_TOKEN }
  })
  assert.equal(defRes.status, 200)
  assert.equal((await defRes.json()).isDefault, true)

  const filterUrl = new URL(`${baseUrl}/api/jobs`)
  filterUrl.searchParams.set('location', 'Pune')
  filterUrl.searchParams.set('mode', 'Hybrid')
  filterUrl.searchParams.set('minSalary', '1000000')
  filterUrl.searchParams.set('exp', '1–3 yrs')
  filterUrl.searchParams.set('type', 'Full-time')
  filterUrl.searchParams.set('skills', 'TypeScript')
  filterUrl.searchParams.set('company', 'Acme Cloud Labs')
  filterUrl.searchParams.set('category', 'Engineering')
  const filteredRes = await fetch(filterUrl)
  assert.equal(filteredRes.status, 200)
  const filteredJobs = await filteredRes.json()
  assert.ok(filteredJobs.some((j) => j.id === createdJob.id))

  const saveRes = await fetch(`${baseUrl}/api/saved-jobs/toggle`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: createdJob.id })
  })
  assert.equal(saveRes.status, 200)

  const applyRes = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jobId: createdJob.id,
      resume: createdResume.name,
      coverNote: 'Strong React and Node.js background.'
    })
  })
  assert.equal(applyRes.status, 201)
  const createdApp = await applyRes.json()

  // 5. Recruiter shortlists application & schedules interview
  const statusRes = await fetch(`${baseUrl}/job/application/${createdApp.id}/status`, {
    method: 'PUT',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Shortlisted' })
  })
  assert.equal(statusRes.status, 200)

  const intRes = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: createdApp.id,
      name: 'Riya Sharma',
      role: 'Senior Platform Engineer P4',
      company: 'Acme Cloud Labs',
      date: '2026-12-29',
      time: '11:30 AM IST',
      round: 'Technical Round 1',
      mode: 'Video'
    })
  })
  assert.equal(intRes.status, 201)
  const scheduledInterview = await intRes.json()

  // 6. Candidate responds/confirms interview
  const respInt = await fetch(`${baseUrl}/api/interviews/${scheduledInterview.id}/respond`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Confirmed', candidateNote: 'Ready to join at 11:30 AM IST' })
  })
  assert.equal(respInt.status, 200)
  assert.equal((await respInt.json()).status, 'Confirmed')

  // 7. Live overview & notifications endpoints
  const recOverview = await fetch(`${baseUrl}/api/stats/recruiter-overview`, {
    headers: { Authorization: RECRUITER_TOKEN }
  })
  assert.equal(recOverview.status, 200)
  const recOvData = await recOverview.json()
  assert.ok(recOvData.kpis.activeJobs >= 1)
  assert.ok(recOvData.jobPerformance.topJobs.length >= 1)

  const seekerOverview = await fetch(`${baseUrl}/api/stats/seeker-overview`, {
    headers: { Authorization: SEEKER_TOKEN }
  })
  assert.equal(seekerOverview.status, 200)
  const skOvData = await seekerOverview.json()
  assert.equal(skOvData.profileSummary.name, 'Riya Sharma')
  assert.ok(skOvData.recommendedJobs.length >= 1)

  const readAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN }
  })
  assert.equal(readAllRes.status, 200)

  const delRes = await fetch(`${baseUrl}/api/resumes/${createdResume.id}`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER_TOKEN }
  })
  assert.equal(delRes.status, 200)
})
