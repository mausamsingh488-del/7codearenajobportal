import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-seeker-phase5.json')

let server
let baseUrl

function tok(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
}

const ADMIN_TOK = tok('p5_admin', 'p5admin@7ca.dev', 'admin')
const REC_TOK = tok('p5_rec_1', 'p5rec@alpha.io', 'recruiter')
const SEEKER1_TOK = tok('p5_seek_1', 'priya@campus.io', 'user')
const SEEKER2_TOK = tok('p5_seek_2', 'rohan@campus.io', 'user')

test.before(async () => {
  const seed = JSON.parse(fs.readFileSync(SOURCE_DB_JSON, 'utf8'))
  seed.users = [
    ...(seed.users || []),
    {
      uid: 'p5_admin',
      email: 'p5admin@7ca.dev',
      name: 'P5 Admin',
      role: 'admin',
      status: 'approved'
    },
    {
      uid: 'p5_rec_1',
      email: 'p5rec@alpha.io',
      name: 'P5 Recruiter',
      role: 'recruiter',
      status: 'approved',
      companyId: 'comp_p5_alpha',
      companyName: 'Alpha Systems'
    },
    {
      uid: 'p5_seek_1',
      email: 'priya@campus.io',
      name: 'Priya Seeker',
      role: 'user',
      status: 'approved'
    },
    {
      uid: 'p5_seek_2',
      email: 'rohan@campus.io',
      name: 'Rohan Seeker',
      role: 'user',
      status: 'approved'
    }
  ]
  seed.notifications = [
    ...(seed.notifications || []),
    { id: 9501, recipientUid: 'p5_seek_1', title: 'Interview invite from Alpha Systems', type: 'interview', read: false, time: 'Just now' },
    { id: 9502, recipientUid: 'p5_seek_2', title: 'Application received for Backend Intern', type: 'application', read: true, time: '1h ago' },
    { _id: '657f1f77bcf86cd799439011', recipientUid: 'p5_seek_1', title: 'Mongo ObjectId Notification', type: 'system', read: false, time: 'Just now' }
  ]
  seed.jobAlerts = [
    ...(seed.jobAlerts || []),
    { _id: '657f1f77bcf86cd799439022', userId: 'p5_seek_1', title: 'ObjectId Alert', keyword: 'React', location: 'Remote', active: true }
  ]
  seed.referrals = [
    ...(seed.referrals || []),
    { _id: '657f1f77bcf86cd799439033', referrerUid: 'p5_seek_1', candidateName: 'ObjectId Peer', candidateEmail: 'oid@example.com', role: 'SWE', status: 'Invited' }
  ]
  seed.resumeProfiles = [
    ...(seed.resumeProfiles || []),
    { _id: '657f1f77bcf86cd799439044', userId: 'p5_seek_1', title: 'ObjectId Resume', targetRole: 'Backend Dev', template: 'modern' }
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

test('1. Profile Aadhaar masking/encryption and public-profile slug lookup + PII stripping + ownership isolation', async () => {
  const saveRes = await fetch(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Priya Sharma',
      email: 'priya@campus.io',
      mobile: '+91 9811122233',
      headline: 'Full Stack Developer',
      publicSlug: 'priya-sharma-p5',
      aadhaarNumber: '987654321098',
      skills: ['React', 'Node.js', 'MongoDB'],
      links: { github: 'https://github.com/priya', visibility: 'Public' }
    })
  })
  assert.equal(saveRes.status, 200)
  const savedBody = await saveRes.json()
  assert.equal(savedBody.aadhaarMasked, 'XXXX-XXXX-1098')
  assert.equal(savedBody.aadhaarNumber, 'XXXX-XXXX-1098')
  assert.equal(savedBody.hasAadhaar, true)
  assert.equal(savedBody.aadhaarEncrypted, undefined)
  assert.ok(!JSON.stringify(savedBody).includes('987654321098'))

  const getProf = await fetch(`${baseUrl}/api/profile`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(getProf.status, 200)
  const profJson = await getProf.json()
  assert.equal(profJson.aadhaarMasked, 'XXXX-XXXX-1098')
  assert.ok(!JSON.stringify(profJson).includes('987654321098'))

  const pubRes = await fetch(`${baseUrl}/api/public-profile/priya-sharma-p5`)
  assert.equal(pubRes.status, 200)
  const pubJson = await pubRes.json()
  assert.equal(pubJson.name, 'Priya Sharma')
  assert.equal(pubJson.email, undefined)
  assert.equal(pubJson.mobile, undefined)
  assert.equal(pubJson.aadhaarNumber, undefined)
  assert.equal(pubJson.aadhaarMasked, undefined)

  // Verify Private toggle blocks public exposure
  const privSave = await fetch(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ links: { visibility: 'Private' } })
  })
  assert.equal(privSave.status, 200)
  const privCheck = await fetch(`${baseUrl}/api/public-profile/priya-sharma-p5`)
  const privJson = await privCheck.json()
  assert.equal(privJson.private, true)

  // Verify Seeker 2 sees isolated profile (does not see Priya's profile)
  const s2Prof = await fetch(`${baseUrl}/api/profile`, {
    headers: { Authorization: SEEKER2_TOK }
  })
  const s2Json = await s2Prof.json()
  assert.notEqual(s2Json.name, 'Priya Sharma')
  assert.notEqual(s2Json.publicSlug, 'priya-sharma-p5')
})

test('2. Duplicate & expired job apply checks, candidate application withdraw ownership & status transition guards', async () => {
  // Recruiter creates an active job and an already-expired job
  const activeCreate = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: REC_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'P5 Frontend Engineer',
      company: 'Alpha Systems',
      location: 'Remote',
      pay: '₹12 LPA',
      status: 'Active',
      expiryDurationDays: 30
    })
  })
  assert.equal(activeCreate.status, 201)
  const activeJob = (await activeCreate.json()).job

  const expiredCreate = await fetch(`${baseUrl}/job/create`, {
    method: 'POST',
    headers: { Authorization: REC_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'P5 Expired Opening',
      company: 'Alpha Systems',
      location: 'Remote',
      pay: '₹10 LPA',
      status: 'Expired',
      expiryDate: new Date(Date.now() - 86400000).toISOString()
    })
  })
  assert.equal(expiredCreate.status, 201)
  const expiredJob = (await expiredCreate.json()).job

  // Apply to active job -> 201
  const apply1 = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: activeJob.id, coverNote: 'Excited to contribute!' })
  })
  assert.equal(apply1.status, 201)
  const app1 = (await apply1.json()).application

  // Duplicate apply -> 400
  const applyDup = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: activeJob.id, coverNote: 'Duplicate attempt' })
  })
  assert.ok([400, 409].includes(applyDup.status))

  // Apply to expired job -> 400
  const applyExp = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: expiredJob.id })
  })
  assert.equal(applyExp.status, 400)

  // Seeker 2 cannot withdraw Seeker 1's application
  const hijackWithdraw = await fetch(`${baseUrl}/job/application/${app1.id}/withdraw`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER2_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Malicious withdraw' })
  })
  assert.equal(hijackWithdraw.status, 403)

  // Seeker 1 withdraws their own application -> 200
  const ownWithdraw = await fetch(`${baseUrl}/job/application/${app1.id}/withdraw`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Accepted another offer' })
  })
  assert.equal(ownWithdraw.status, 200)
  const withdrawnJson = await ownWithdraw.json()
  assert.equal(withdrawnJson.status, 'Withdrawn')

  // Recruiter cannot advance a terminal Withdrawn application without override
  const advanceAfterWithdraw = await fetch(`${baseUrl}/job/application/${app1.id}/status`, {
    method: 'PUT',
    headers: { Authorization: REC_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Shortlisted' })
  })
  assert.equal(advanceAfterWithdraw.status, 400)
})

test('3. Job alerts filters/edit/ownership & notifications filter + delete ownership isolation', async () => {
  const createAlert = await fetch(`${baseUrl}/api/job-alerts`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'React Bengaluru Alerts',
      keyword: 'React',
      location: 'Bengaluru',
      frequency: 'daily'
    })
  })
  assert.equal(createAlert.status, 201)
  const alertObj = await createAlert.json()

  // Edit alert
  const editAlert = await fetch(`${baseUrl}/api/job-alerts/${alertObj.id}`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ frequency: 'instant', keyword: 'Node' })
  })
  assert.equal(editAlert.status, 200)
  const editedJson = await editAlert.json()
  assert.equal(editedJson.frequency, 'instant')

  // Cross-user alert edit & delete blocked
  const hijackAlert = await fetch(`${baseUrl}/api/job-alerts/${alertObj.id}`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER2_TOK }
  })
  assert.equal(hijackAlert.status, 403)

  // Filtered alert list
  const filterAlerts = await fetch(`${baseUrl}/api/job-alerts?page=1&limit=10&frequency=instant`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(filterAlerts.status, 200)
  const filteredAlertsJson = await filterAlerts.json()
  assert.ok(filteredAlertsJson.jobAlerts.some((a) => a.id === alertObj.id))

  // Notifications: Seeker 1 sees only own, filter by unread, and Seeker 2 cannot delete 9501 or ObjectId
  const n1Res = await fetch(`${baseUrl}/api/notifications?read=unread`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(n1Res.status, 200)
  const n1List = await n1Res.json()
  assert.ok(n1List.some((n) => n.id === 9501))
  assert.ok(n1List.some((n) => n._id === '657f1f77bcf86cd799439011'))
  assert.ok(!n1List.some((n) => n.id === 9502))

  // Toggle + Delete with MongoDB ObjectId string id
  const hijackToggleOid = await fetch(`${baseUrl}/api/notifications/657f1f77bcf86cd799439011/toggle`, {
    method: 'POST',
    headers: { Authorization: SEEKER2_TOK }
  })
  assert.equal(hijackToggleOid.status, 403)

  const toggleOid = await fetch(`${baseUrl}/api/notifications/657f1f77bcf86cd799439011/toggle`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(toggleOid.status, 200)
  const toggledOidJson = await toggleOid.json()
  assert.equal(toggledOidJson.read, true)

  const hijackOidDel = await fetch(`${baseUrl}/api/notifications/657f1f77bcf86cd799439011`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER2_TOK }
  })
  assert.equal(hijackOidDel.status, 403)

  const ownOidDel = await fetch(`${baseUrl}/api/notifications/657f1f77bcf86cd799439011`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(ownOidDel.status, 200)

  // Verify ObjectId string IDs also work with ownership across job-alerts, referrals & resume-profiles
  assert.equal((await fetch(`${baseUrl}/api/job-alerts/657f1f77bcf86cd799439022`, { method: 'PATCH', headers: { Authorization: SEEKER2_TOK, 'Content-Type': 'application/json' }, body: JSON.stringify({ active: false }) })).status, 403)
  assert.equal((await fetch(`${baseUrl}/api/job-alerts/657f1f77bcf86cd799439022`, { method: 'DELETE', headers: { Authorization: SEEKER1_TOK } })).status, 200)
  assert.equal((await fetch(`${baseUrl}/api/referrals/657f1f77bcf86cd799439033`, { method: 'DELETE', headers: { Authorization: SEEKER2_TOK } })).status, 403)
  assert.equal((await fetch(`${baseUrl}/api/referrals/657f1f77bcf86cd799439033`, { method: 'DELETE', headers: { Authorization: SEEKER1_TOK } })).status, 200)
  assert.equal((await fetch(`${baseUrl}/api/resume-profiles/657f1f77bcf86cd799439044`, { method: 'PUT', headers: { Authorization: SEEKER2_TOK, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Hijack' }) })).status, 403)
  assert.equal((await fetch(`${baseUrl}/api/resume-profiles/657f1f77bcf86cd799439044`, { method: 'DELETE', headers: { Authorization: SEEKER1_TOK } })).status, 200)

  // Delete with numeric id
  const hijackNotifDel = await fetch(`${baseUrl}/api/notifications/9501`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER2_TOK }
  })
  assert.equal(hijackNotifDel.status, 403)

  const ownNotifDel = await fetch(`${baseUrl}/api/notifications/9501`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(ownNotifDel.status, 200)
})

test('4. Seeker assessments (submit & my-submissions), referrals, FAQs & preferences cross-user isolation', async () => {
  // Seeker 1 cannot access recruiter /api/assessments/submissions
  const forbiddenRecSub = await fetch(`${baseUrl}/api/assessments/submissions`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(forbiddenRecSub.status, 403)

  // Seeker 1 submits an assessment
  const submitRes = await fetch(`${baseUrl}/api/assessments/submit`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      testId: 1,
      testTitle: 'Frontend Technical Challenge',
      answers: { '1': '0' },
      code: 'export const solve = (arr) => arr.reduce((a, b) => a + b, 0);'
    })
  })
  assert.equal(submitRes.status, 201)
  const subJson = await submitRes.json()
  assert.equal(subJson.candidateUid, 'p5_seek_1')
  assert.equal(typeof subJson.score, 'number')

  // Seeker 1 sees own submission on /my-submissions; Seeker 2 does not
  const mySub1 = await fetch(`${baseUrl}/api/assessments/my-submissions?page=1&limit=10`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(mySub1.status, 200)
  const mySub1Json = await mySub1.json()
  assert.ok(mySub1Json.submissions.some((s) => s.id === subJson.id))

  const mySub2 = await fetch(`${baseUrl}/api/assessments/my-submissions?page=1&limit=10`, {
    headers: { Authorization: SEEKER2_TOK }
  })
  const mySub2Json = await mySub2.json()
  assert.ok(!mySub2Json.submissions.some((s) => s.id === subJson.id))

  // Referrals CRUD + isolation
  const refCreate = await fetch(`${baseUrl}/api/referrals`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      candidateName: 'Ananya Sen',
      candidateEmail: 'ananya@example.com',
      role: 'Backend Developer'
    })
  })
  assert.equal(refCreate.status, 201)
  const refItem = (await refCreate.json()).referral

  const s2RefDel = await fetch(`${baseUrl}/api/referrals/${refItem.id}`, {
    method: 'DELETE',
    headers: { Authorization: SEEKER2_TOK }
  })
  assert.equal(s2RefDel.status, 403)

  const s1RefList = await fetch(`${baseUrl}/api/referrals?q=Ananya`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  const s1RefJson = await s1RefList.json()
  assert.ok(s1RefJson.referrals.some((r) => r.id === refItem.id))

  // Account preferences isolation
  const prefSave = await fetch(`${baseUrl}/api/auth/preferences`, {
    method: 'PATCH',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailAlerts: false, guidanceRoadmap: [0, 1] })
  })
  assert.equal(prefSave.status, 200)

  const prefCheck2 = await fetch(`${baseUrl}/api/auth/preferences`, {
    headers: { Authorization: SEEKER2_TOK }
  })
  const pref2Json = await prefCheck2.json()
  assert.equal(pref2Json.preferences.emailAlerts, true)

  // Public FAQs for seeker audience
  const faqRes = await fetch(`${baseUrl}/api/faqs?audience=seeker`)
  assert.equal(faqRes.status, 200)
  const faqJson = await faqRes.json()
  assert.ok(Array.isArray(faqJson.faqs) && faqJson.faqs.length > 0)

  // Admin can verify seeker audit/profile list works cleanly too
  const admRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Authorization: ADMIN_TOK }
  })
  assert.equal(admRes.status, 200)
})

test('5. GET /api/assessments/questions strips all answer keys and grades only on backend', async () => {
  const qRes = await fetch(`${baseUrl}/api/assessments/questions`, {
    headers: { Authorization: SEEKER1_TOK }
  })
  assert.equal(qRes.status, 200)
  const questions = await qRes.json()
  assert.ok(Array.isArray(questions) && questions.length > 0)

  const forbiddenAnswerFields = [
    'a', 'ans', 'answer', 'correct', 'correctAnswer',
    'correctOption', 'solution', 'explanation', 'expectedOutput'
  ]
  for (const item of questions) {
    for (const key of forbiddenAnswerFields) {
      assert.equal(Object.prototype.hasOwnProperty.call(item, key), false, `Answer field "${key}" leaked to seeker`)
    }
  }

  // Server-side grading computes score accurately from stored answer keys (right > wrong)
  const wrongSubmit = await fetch(`${baseUrl}/api/assessments/submit`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      testId: 1,
      answers: { '1': '0', '2': '0', '3': '0', '4': '0', '5': '0' }
    })
  })
  assert.equal(wrongSubmit.status, 201)
  const wrongJson = await wrongSubmit.json()

  const rightSubmit = await fetch(`${baseUrl}/api/assessments/submit`, {
    method: 'POST',
    headers: { Authorization: SEEKER1_TOK, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      testId: 1,
      answers: { '1': '1', '2': '1', '3': '2', '4': '1', '5': '1' }
    })
  })
  assert.equal(rightSubmit.status, 201)
  const rightJson = await rightSubmit.json()
  assert.ok(rightJson.score > wrongJson.score, `Expected right score (${rightJson.score}) > wrong score (${wrongJson.score})`)
  assert.equal(rightJson.score, 100)
})

test('6. With PII_ENCRYPTION_KEY unset in non-production, raw Aadhaar is never stored or returned in plain form', async () => {
  const prevKey = process.env.PII_ENCRYPTION_KEY
  delete process.env.PII_ENCRYPTION_KEY

  try {
    // 1. Create a fresh active job for application check
    const jobCreate = await fetch(`${baseUrl}/job/create`, {
      method: 'POST',
      headers: { Authorization: REC_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'P5 Aadhaar Encryption Check Job',
        company: 'Alpha Systems',
        location: 'Remote',
        pay: '₹14 LPA',
        status: 'Active',
        expiryDurationDays: 30
      })
    })
    assert.equal(jobCreate.status, 201)
    const testJob = (await jobCreate.json()).job

    // 2. Save profile Aadhaar & submit job application Aadhaar while PII_ENCRYPTION_KEY is unset
    const profRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: { Authorization: SEEKER2_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Rohan NoKey',
        email: 'rohan@campus.io',
        aadhaarNumber: '776655443322'
      })
    })
    assert.equal(profRes.status, 200)
    const profBody = await profRes.json()
    assert.equal(profBody.aadhaarMasked, 'XXXX-XXXX-3322')
    assert.ok(!JSON.stringify(profBody).includes('776655443322'))

    const appRes = await fetch(`${baseUrl}/job/application/apply`, {
      method: 'POST',
      headers: { Authorization: SEEKER2_TOK, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: testJob.id,
        fullName: 'Rohan NoKey',
        aadhaarNumber: '889977665544'
      })
    })
    assert.equal(appRes.status, 201)
    const appBody = await appRes.json()
    assert.equal(appBody.aadhaarMasked, 'XXXX-XXXX-5544')
    assert.ok(!JSON.stringify(appBody).includes('889977665544'))

    // 3. Inspect persisted storage directly: no plain 12-digit numbers on disk, only enc:v1: ciphertext + masked display
    const persistedRaw = fs.readFileSync(TEMP_DB_JSON, 'utf8')
    assert.ok(!persistedRaw.includes('776655443322'), 'Raw profile Aadhaar stored in plain form')
    assert.ok(!persistedRaw.includes('889977665544'), 'Raw application Aadhaar stored in plain form')
    const parsedDb = JSON.parse(persistedRaw)
    assert.match(String(parsedDb.profile_p5_seek_2?.aadhaarEncrypted || ''), /^enc:v1:/)
    const storedApp = (parsedDb.applications || []).find((a) => String(a.id) === String(appBody.application.id))
    assert.match(String(storedApp?.aadhaarEncrypted || ''), /^enc:v1:/)
  } finally {
    if (prevKey !== undefined) {
      process.env.PII_ENCRYPTION_KEY = prevKey
    }
  }
})
