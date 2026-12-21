import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'
import { validateStartupConfig } from '../../config/env.js'
import { SYSTEM_DEMO_COMPANY_ID } from '../../utils/ownership.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-phase1-security-db.json')

let server
let baseUrl

const SUPER_TOKEN = 'Bearer mock-token:usr-p1-super:boss@7codearena.dev:super_admin'
const ADMIN_TOKEN = 'Bearer mock-token:usr-p1-admin:mod@7codearena.dev:admin'
const REC_A_UID = 'usr-p1-rec-a'
const REC_B_UID = 'usr-p1-rec-b'
const REC_A_TOKEN = `Bearer mock-token:${REC_A_UID}:hr@alpha.dev:recruiter`
const REC_B_TOKEN = `Bearer mock-token:${REC_B_UID}:hr@beta.dev:recruiter`
const SEEKER_A_UID = 'usr-p1-seeker-a'
const SEEKER_B_UID = 'usr-p1-seeker-b'
const SEEKER_A_TOKEN = `Bearer mock-token:${SEEKER_A_UID}:alice@test.dev:user`
const SEEKER_B_TOKEN = `Bearer mock-token:${SEEKER_B_UID}:bob@test.dev:user`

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

test('Phase 1 Security: All private and protected API routes reject unauthenticated access with 401', async () => {
  const guardedGets = [
    '/api/tickets',
    '/api/profile',
    '/api/notifications',
    '/api/candidates',
    '/api/applications',
    '/api/messages',
    '/api/saved-jobs',
    '/api/resumes',
    '/api/interviews',
    '/api/assessments',
    '/api/assessments/questions',
    '/api/job-alerts',
    '/api/resume-profiles',
    '/api/stats/jobseeker',
    '/api/stats/seeker-overview',
    '/api/stats/recruiter-overview',
    '/api/company',
    '/api/campus-drives'
  ]

  for (const route of guardedGets) {
    const res = await fetch(`${baseUrl}${route}`)
    assert.equal(res.status, 401, `Expected 401 unauthenticated GET on ${route}, got ${res.status}`)
  }

  const guardedPosts = [
    ['/api/tickets', { category: 'General', subject: 'Unauth ticket test' }],
    ['/api/messages', { text: 'Unauth msg' }],
    ['/api/saved-jobs/toggle', { jobId: 1 }],
    ['/api/job-alerts', { title: 'Unauth alert' }],
    ['/api/assessments/submit', { testId: 1, answers: {} }],
    ['/api/reviews', { company: 'X', role: 'Dev', rating: 5, pros: 'Good', cons: 'None', interviewExperience: 'Smooth' }]
  ]

  for (const [route, payload] of guardedPosts) {
    const res = await fetch(`${baseUrl}${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    assert.equal(res.status, 401, `Expected 401 unauthenticated POST on ${route}, got ${res.status}`)
  }
})

test('Phase 1 Isolation: Cross-user profile, resumes, resume-profiles, alerts, saved-jobs, notifications & tickets are blocked', async () => {
  // 1. Register both seekers
  for (const [tok, uid, email, name] of [
    [SEEKER_A_TOKEN, SEEKER_A_UID, 'alice@test.dev', 'Alice Private'],
    [SEEKER_B_TOKEN, SEEKER_B_UID, 'bob@test.dev', 'Bob Isolated']
  ]) {
    const r = await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, email, name, role: 'user' })
    })
    assert.equal(r.status, 201)
  }

  // 2. Profile isolation
  const putProfA = await fetch(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice Private', headline: 'Rust Systems Dev', skills: ['Rust', 'WebAssembly'] })
  })
  assert.equal(putProfA.status, 200)

  const getProfB = await fetch(`${baseUrl}/api/profile`, { headers: { Authorization: SEEKER_B_TOKEN } })
  assert.equal(getProfB.status, 200)
  const profB = await getProfB.json()
  assert.notEqual(profB.name, 'Alice Private')
  assert.notEqual(profB.headline, 'Rust Systems Dev')

  // 3. Saved jobs isolation
  await fetch(`${baseUrl}/api/saved-jobs/toggle`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: 6 })
  })
  const savedB = await (await fetch(`${baseUrl}/api/saved-jobs`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!savedB.includes(6), 'Seeker B must not inherit Seeker A saved jobs')

  // 4. Resume ownership
  const resA = await (await fetch(`${baseUrl}/api/resumes`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice_Secret_CV.pdf', size: '500 KB' })
  })).json()
  const resumesB = await (await fetch(`${baseUrl}/api/resumes`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!resumesB.some((r) => r.id === resA.id))
  const delResumeAttempt = await fetch(`${baseUrl}/api/resumes/${resA.id}`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER_B_TOKEN }
  })
  assert.equal(delResumeAttempt.status, 403)
  const defaultResumeAttempt = await fetch(`${baseUrl}/api/resumes/${resA.id}/default`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_B_TOKEN }
  })
  assert.equal(defaultResumeAttempt.status, 403)

  // 5. Resume Studio ownership
  const studioA = await (await fetch(`${baseUrl}/api/resume-profiles`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Alice CV', targetRole: 'Systems Dev', skills: ['Rust'] })
  })).json()
  const delStudioAttempt = await fetch(`${baseUrl}/api/resume-profiles/${studioA.id}`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER_B_TOKEN }
  })
  assert.equal(delStudioAttempt.status, 403)

  // 6. Job alert ownership
  const alertA = await (await fetch(`${baseUrl}/api/job-alerts`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Alice Alert', keyword: 'Rust' })
  })).json()
  const alertsB = await (await fetch(`${baseUrl}/api/job-alerts`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!alertsB.some((a) => a.id === alertA.id))
  const patchAlertAttempt = await fetch(`${baseUrl}/api/job-alerts/${alertA.id}`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_B_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ active: false })
  })
  assert.equal(patchAlertAttempt.status, 403)
  const delAlertAttempt = await fetch(`${baseUrl}/api/job-alerts/${alertA.id}`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER_B_TOKEN }
  })
  assert.equal(delAlertAttempt.status, 403)

  // 7. Ticket ownership & Help Center validation
  const badTicket = await fetch(`${baseUrl}/api/tickets`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'ab', desc: 'Too short subject' })
  })
  assert.equal(badTicket.status, 400)

  const ticketA = await (await fetch(`${baseUrl}/api/tickets`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'Account', subject: 'Alice private ticket', desc: 'Details for Alice only.' })
  })).json()
  assert.equal(ticketA.subject, 'Alice private ticket')

  const ticketsB = await (await fetch(`${baseUrl}/api/tickets`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!ticketsB.some((t) => t.id === ticketA.id), 'Seeker B must not see Seeker A tickets')
  const ticketsAdmin = await (await fetch(`${baseUrl}/api/tickets`, { headers: { Authorization: ADMIN_TOKEN } })).json()
  assert.ok(ticketsAdmin.some((t) => t.id === ticketA.id), 'Admin must see support tickets')
})

test('Phase 1 Cross-Company Recruiter Isolation, Interview/Application/Message Ownership & Aadhaar Masking', async () => {
  // 1. Register and approve Recruiter A (Alpha Corp) & Recruiter B (Beta Corp)
  for (const [tok, uid, email, name, comp] of [
    [REC_A_TOKEN, REC_A_UID, 'hr@alpha.dev', 'Alpha HR', 'Alpha Corp'],
    [REC_B_TOKEN, REC_B_UID, 'hr@beta.dev', 'Beta HR', 'Beta Corp']
  ]) {
    await fetch(`${baseUrl}/api/auth/register-profile`, {
      method: 'POST',
      headers: { Authorization: tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, email, name, role: 'recruiter', companyName: comp })
    })
    const appRes = await fetch(`${baseUrl}/api/admin/users/${uid}/status`, {
      method: 'PATCH',
      headers: { Authorization: SUPER_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' })
    })
    assert.equal(appRes.status, 200)
  }

  // 2. Recruiter A posts a job
  const jobARes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Alpha Security Engineer',
      company: 'Alpha Corp',
      category: 'Engineering',
      mode: 'Remote',
      type: 'Full-time',
      pay: '₹18–24 LPA',
      skills: ['Node.js', 'Security']
    })
  })
  assert.equal(jobARes.status, 201)
  const jobA = await jobARes.json()

  // 3. Seeker A applies with Aadhaar number -> verify server masks & never exposes raw 12 digits
  const rawAadhaar = '456789012345'
  const applyRes = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jobId: jobA.id,
      fullName: 'Alice Private',
      email: 'alice@test.dev',
      aadhaarNumber: rawAadhaar,
      resume: 'Alice_Resume.pdf'
    })
  })
  assert.equal(applyRes.status, 201)
  const appA = await applyRes.json()
  assert.equal(appA.aadhaarNumber, 'XXXX-XXXX-2345')
  assert.equal(appA.aadhaarMasked, 'XXXX-XXXX-2345')
  assert.equal(appA.hasAadhaar, true)
  assert.equal(appA.aadhaarEncrypted, undefined)

  // Verify Aadhaar stays masked across Seeker, Recruiter A, and Admin application read APIs
  const seekerApps = await (await fetch(`${baseUrl}/api/applications`, { headers: { Authorization: SEEKER_A_TOKEN } })).json()
  const seekerFound = seekerApps.find((a) => a.id === appA.id)
  assert.equal(seekerFound.aadhaarNumber, 'XXXX-XXXX-2345')
  assert.equal(JSON.stringify(seekerApps).includes(rawAadhaar), false)

  const recAApps = await (await fetch(`${baseUrl}/job/application/job/${jobA.id}`, { headers: { Authorization: REC_A_TOKEN } })).json()
  assert.equal(recAApps.applications[0].aadhaarNumber, 'XXXX-XXXX-2345')
  assert.equal(JSON.stringify(recAApps).includes(rawAadhaar), false)

  // 4. Application isolation: Seeker B cannot read or delete Seeker A's application
  const appBRead = await fetch(`${baseUrl}/job/application/${appA.id}`, { headers: { Authorization: SEEKER_B_TOKEN } })
  assert.equal(appBRead.status, 403)
  const appBList = await (await fetch(`${baseUrl}/api/applications`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!appBList.some((a) => a.id === appA.id))

  // 5. Cross-company Recruiter B cannot inspect, update, message, or view analytics for Alpha Corp's job/application
  const recBJobApps = await fetch(`${baseUrl}/job/application/job/${jobA.id}`, { headers: { Authorization: REC_B_TOKEN } })
  assert.equal(recBJobApps.status, 403)

  const recBStatusUpdate = await fetch(`${baseUrl}/job/application/${appA.id}/status`, {
    method: 'PUT',
    headers: { Authorization: REC_B_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Rejected' })
  })
  assert.equal(recBStatusUpdate.status, 403)

  const recBAllApps = await (await fetch(`${baseUrl}/job/application/admin/all`, { headers: { Authorization: REC_B_TOKEN } })).json()
  assert.ok(!recBAllApps.applications.some((a) => a.id === appA.id), 'Recruiter B must not see Alpha Corp applications')

  const recBAnalytics = await fetch(`${baseUrl}/job/admin/analytics/${jobA.id}`, { headers: { Authorization: REC_B_TOKEN } })
  assert.equal(recBAnalytics.status, 403)

  const recBMessageAppA = await fetch(`${baseUrl}/api/messages`, {
    method: 'POST',
    headers: { Authorization: REC_B_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ applicationId: appA.id, text: 'Cross company spoof attempt' })
  })
  assert.equal(recBMessageAppA.status, 403)

  // 6. Interview ownership & Cross-company interview isolation
  const intRes = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { Authorization: REC_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: appA.id,
      name: 'Alice Private',
      role: 'Alpha Security Engineer',
      date: '2026-12-30',
      round: 'Security Panel'
    })
  })
  assert.equal(intRes.status, 201)
  const interviewA = await intRes.json()

  // Seeker B cannot see or respond to Seeker A's interview
  const intsB = await (await fetch(`${baseUrl}/api/interviews`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!intsB.some((i) => i.id === interviewA.id))
  const intBRespond = await fetch(`${baseUrl}/api/interviews/${interviewA.id}/respond`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_B_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Confirmed' })
  })
  assert.equal(intBRespond.status, 403)

  // Recruiter B cannot update Alpha Corp's interview
  const recBUpdInt = await fetch(`${baseUrl}/api/interviews/${interviewA.id}`, {
    method: 'PUT',
    headers: { Authorization: REC_B_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes: 'Tampered' })
  })
  assert.equal(recBUpdInt.status, 403)

  // Seeker A CAN confirm her own interview
  const intARespond = await fetch(`${baseUrl}/api/interviews/${interviewA.id}/respond`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER_A_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Confirmed' })
  })
  assert.equal(intARespond.status, 200)

  // 7. Notification isolation (Seeker A got application & interview notifications; Seeker B cannot see or toggle them)
  const notifsA = await (await fetch(`${baseUrl}/api/notifications`, { headers: { Authorization: SEEKER_A_TOKEN } })).json()
  assert.ok(notifsA.length >= 1)
  const notifsB = await (await fetch(`${baseUrl}/api/notifications`, { headers: { Authorization: SEEKER_B_TOKEN } })).json()
  assert.ok(!notifsB.some((n) => n.id === notifsA[0].id))

  const toggleBAttempt = await fetch(`${baseUrl}/api/notifications/${notifsA[0].id}/toggle`, {
    method: 'POST',
    headers: { Authorization: SEEKER_B_TOKEN }
  })
  assert.equal(toggleBAttempt.status, 403)

  // 8. Cross-company Recruiter B overview isolation & Admin Authorization verification
  const recBOverview = await (await fetch(`${baseUrl}/api/stats/recruiter-overview`, { headers: { Authorization: REC_B_TOKEN } })).json()
  assert.equal(recBOverview.kpis.activeJobs, 0, 'Recruiter B overview must not count Alpha Corp jobs')
  assert.equal(recBOverview.kpis.portalApplicationsCount, 0, 'Recruiter B overview must not count Alpha Corp applications')

  const recReports = await fetch(`${baseUrl}/api/job-reports`, { headers: { Authorization: REC_A_TOKEN } })
  assert.equal(recReports.status, 403)
  const adminReports = await fetch(`${baseUrl}/api/job-reports`, { headers: { Authorization: ADMIN_TOKEN } })
  assert.equal(adminReports.status, 200)
})

test('Phase 1 Demo Isolation: Seeded candidates (1..5) and legacy messages are tagged and hidden outside demo mode', async () => {
  const prevDemo = process.env.ALLOW_DEMO_DATA
  delete process.env.ALLOW_DEMO_DATA

  try {
    // 1. Normal mode: Recruiter A & Recruiter B cannot access system demo candidates (1..5) or legacy messages (1..2)
    const candsA = await (await fetch(`${baseUrl}/api/candidates`, { headers: { Authorization: REC_A_TOKEN } })).json()
    assert.ok(!candsA.some((c) => [1, 2, 3, 4, 5].includes(c.id)), 'Normal recruiter must not see seeded demo candidates')

    const cand1Get = await fetch(`${baseUrl}/api/candidates/1`, { headers: { Authorization: REC_A_TOKEN } })
    assert.equal(cand1Get.status, 403)
    const cand1Put = await fetch(`${baseUrl}/api/candidates/1`, {
      method: 'PUT',
      headers: { Authorization: REC_B_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Rejected' })
    })
    assert.equal(cand1Put.status, 403)

    const msgsB = await (await fetch(`${baseUrl}/api/messages`, { headers: { Authorization: REC_B_TOKEN } })).json()
    assert.ok(!msgsB.some((m) => m.isDemoSeed === true || [1, 2].includes(m.id)), 'Normal recruiter must not see legacy demo messages')

    // 2. Records were preserved (not deleted): Admin sees tagged demo records cleanly
    const adminCands = await (await fetch(`${baseUrl}/api/candidates`, { headers: { Authorization: ADMIN_TOKEN } })).json()
    assert.equal(adminCands.filter((c) => c.companyId === SYSTEM_DEMO_COMPANY_ID).length, 5)

    // 3. Explicit demo mode (ALLOW_DEMO_DATA=true in non-production): marked demo records become visible
    process.env.ALLOW_DEMO_DATA = 'true'
    const demoCands = await (await fetch(`${baseUrl}/api/candidates`, { headers: { Authorization: REC_A_TOKEN } })).json()
    assert.equal(demoCands.filter((c) => c.isDemoSeed === true && c.companyId === SYSTEM_DEMO_COMPANY_ID).length, 5)

    const demoMsgs = await (await fetch(`${baseUrl}/api/messages?candidateId=1`, { headers: { Authorization: REC_A_TOKEN } })).json()
    assert.ok(demoMsgs.some((m) => m.isDemoSeed === true && m.companyId === SYSTEM_DEMO_COMPANY_ID))
  } finally {
    if (prevDemo === undefined) {
      delete process.env.ALLOW_DEMO_DATA
    } else {
      process.env.ALLOW_DEMO_DATA = prevDemo
    }
  }
})

test('Phase 1 Production Guard: Startup check refuses to boot in production when ALLOW_MOCK_AUTH=true or PII_ENCRYPTION_KEY is missing', () => {
  // Unit validation checks
  assert.throws(
    () => validateStartupConfig({ NODE_ENV: 'production', ALLOW_MOCK_AUTH: 'true', PII_ENCRYPTION_KEY: 'valid-secret-key-32-chars' }),
    /ALLOW_MOCK_AUTH=true/
  )
  assert.throws(
    () => validateStartupConfig({ NODE_ENV: 'production', ALLOW_MOCK_AUTH: 'false', PII_ENCRYPTION_KEY: '' }),
    /PII_ENCRYPTION_KEY/
  )
  assert.deepEqual(
    validateStartupConfig({ NODE_ENV: 'production', ALLOW_MOCK_AUTH: 'false', PII_ENCRYPTION_KEY: 'prod-secret-key' }),
    { ok: true, mode: 'production' }
  )
  assert.deepEqual(
    validateStartupConfig({ NODE_ENV: 'development', ALLOW_MOCK_AUTH: 'true' }),
    { ok: true, mode: 'development' }
  )

  // Real subprocess server.js startup refusal tests
  const serverPath = path.resolve(__dirname, '../../server.js')
  const cwd = path.resolve(__dirname, '../..')

  const mockAuthBoot = spawnSync(process.execPath, [serverPath], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ALLOW_MOCK_AUTH: 'true',
      PII_ENCRYPTION_KEY: 'prod-secret-key',
      PORT: '0'
    },
    encoding: 'utf-8',
    timeout: 8000
  })
  assert.notEqual(mockAuthBoot.status, 0, 'server.js must refuse to boot in production with ALLOW_MOCK_AUTH=true')
  assert.match(`${mockAuthBoot.stderr}\n${mockAuthBoot.stdout}`, /ALLOW_MOCK_AUTH=true/)

  const missingKeyBoot = spawnSync(process.execPath, [serverPath], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ALLOW_MOCK_AUTH: 'false',
      PII_ENCRYPTION_KEY: '',
      PORT: '0'
    },
    encoding: 'utf-8',
    timeout: 8000
  })
  assert.notEqual(missingKeyBoot.status, 0, 'server.js must refuse to boot in production without PII_ENCRYPTION_KEY')
  assert.match(`${missingKeyBoot.stderr}\n${missingKeyBoot.stdout}`, /PII_ENCRYPTION_KEY/)
})
