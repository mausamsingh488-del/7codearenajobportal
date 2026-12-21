import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'
import { redactSensitiveText } from '../../middlewares/errorMiddleware.js'
import { runPhase2Migration } from '../../scripts/migrate-phase2-schema.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-phase2-test-db.json')
const MIGRATION_DB_JSON = path.resolve(__dirname, '../../data/.tmp-phase2-mig-db.json')

let server
let baseUrl

function tok(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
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
  for (const tmp of [TEMP_DB_JSON, MIGRATION_DB_JSON]) {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
  }
})

test('1. Validation returns unified 400 VALIDATION_ERROR on invalid payloads', async () => {
  const recTok = tok('phase2_rec1', 'rec1@beta.io', 'recruiter')
  const seekTok = tok('phase2_seek1', 'seek1@beta.io', 'job_seeker')

  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ uid: 'phase2_rec1', email: 'rec1@beta.io', name: 'Rec One', role: 'recruiter', companyName: 'BetaCorp' })
  })
  // Approve recruiter via superadmin
  const appRec1 = await fetch(`${baseUrl}/api/admin/users/phase2_rec1/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: tok('sa_1', 'admin@7codearena.com', 'superadmin') },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(appRec1.status, 200)

  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ uid: 'phase2_seek1', email: 'seek1@beta.io', name: 'Seek One', role: 'job_seeker' })
  })

  // Invalid email in profile update
  const badProf = await fetch(`${baseUrl}/api/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ email: 'not-an-email' })
  })
  assert.equal(badProf.status, 400)
  const badProfBody = await badProf.json()
  assert.equal(badProfBody.success, false)
  assert.equal(badProfBody.code, 'VALIDATION_ERROR')

  // Invalid team invite missing email
  const badTeam = await fetch(`${baseUrl}/api/company/team`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ name: 'A', role: 'InvalidRole' })
  })
  assert.equal(badTeam.status, 400)

  // Invalid subscription plan (tested as admin so RBAC allows through to Zod validator)
  const adminTok = tok('sa_1', 'admin@7codearena.com', 'superadmin')
  const badSub = await fetch(`${baseUrl}/api/company/subscription`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ plan: 'UltraMegaPlan' })
  })
  assert.equal(badSub.status, 400)

  // Invalid saved-job toggle without jobId
  const badSave = await fetch(`${baseUrl}/api/saved-jobs/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({})
  })
  assert.equal(badSave.status, 400)

  // Invalid referral without role/email
  const badRef = await fetch(`${baseUrl}/api/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ name: 'X' })
  })
  assert.equal(badRef.status, 400)
})

test('2. Pagination works with envelope + headers while preserving legacy bare arrays', async () => {
  const legacyRes = await fetch(`${baseUrl}/api/jobs`)
  assert.equal(legacyRes.status, 200)
  assert.ok(legacyRes.headers.get('x-total-count'))
  const legacyBody = await legacyRes.json()
  assert.ok(Array.isArray(legacyBody), 'Legacy /api/jobs without page must remain array')

  const pagedRes = await fetch(`${baseUrl}/api/jobs?page=1&limit=2`)
  assert.equal(pagedRes.status, 200)
  assert.equal(pagedRes.headers.get('x-page'), '1')
  assert.equal(pagedRes.headers.get('x-limit'), '2')
  const pagedBody = await pagedRes.json()
  assert.equal(pagedBody.success, true)
  assert.ok(Array.isArray(pagedBody.jobs))
  assert.ok(pagedBody.jobs.length <= 2)
  assert.equal(pagedBody.pagination.page, 1)
  assert.equal(pagedBody.pagination.limit, 2)

  const mainPaged = await fetch(`${baseUrl}/job/getalljobs?page=1&limit=3`)
  assert.equal(mainPaged.status, 200)
  const mainBody = await mainPaged.json()
  assert.equal(mainBody.success, true)
  assert.ok(mainBody.jobs.length <= 3)
  assert.equal(mainBody.pagination.limit, 3)

  const seekTok = tok('phase2_seek1', 'seek1@beta.io', 'job_seeker')
  const notifPaged = await fetch(`${baseUrl}/api/notifications?page=1&limit=5`, {
    headers: { Authorization: seekTok }
  })
  assert.equal(notifPaged.status, 200)
  const notifBody = await notifPaged.json()
  assert.equal(notifBody.success, true)
  assert.ok(Array.isArray(notifBody.notifications))
})

test('3. Status transitions and orphan preservation on job deletion', async () => {
  const recTok = tok('phase2_rec1', 'rec1@beta.io', 'recruiter')
  const seekTok = tok('phase2_seek1', 'seek1@beta.io', 'job_seeker')
  const adminTok = tok('sa_1', 'admin@7codearena.com', 'superadmin')

  // Recruiter creates job -> approve if pending -> candidate applies
  const jobRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({
      title: 'Backend Integrity Engineer',
      company: 'BetaCorp',
      skills: ['Node.js', 'MongoDB'],
      status: 'Active'
    })
  })
  assert.equal(jobRes.status, 201)
  const job = await jobRes.json()

  // Apply
  const appRes = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ jobId: job.id, coverNote: 'Strong backend fit' })
  })
  assert.equal(appRes.status, 201)
  const appDoc = await appRes.json()

  // Schedule interview for this application
  const intRes = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({
      applicationId: appDoc.id,
      name: 'Seek One',
      role: 'Backend Integrity Engineer',
      date: '2026-12-25',
      time: '11:00 AM'
    })
  })
  assert.equal(intRes.status, 201)
  const interview = await intRes.json()

  // Valid candidate confirmation: Scheduled -> Confirmed
  const confirmRes = await fetch(`${baseUrl}/api/interviews/${interview.id}/respond`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ status: 'Confirmed', candidateNote: 'Available!' })
  })
  assert.equal(confirmRes.status, 200)

  // Recruiter completes interview: Confirmed -> Completed
  const compRes = await fetch(`${baseUrl}/api/interviews/${interview.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Completed' })
  })
  assert.equal(compRes.status, 200)

  // Candidate cannot revert a Completed interview back to Confirmed (even with override: true)
  const badIntResp = await fetch(`${baseUrl}/api/interviews/${interview.id}/respond`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ status: 'Confirmed', override: true })
  })
  assert.equal(badIntResp.status, 400)
  const badIntBody = await badIntResp.json()
  assert.equal(badIntBody.code, 'INVALID_STATUS_TRANSITION')

  // Recruiter sending override: true on a Completed interview is ALSO blocked
  const recIntOverride = await fetch(`${baseUrl}/api/interviews/${interview.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Scheduled', override: true })
  })
  assert.equal(recIntOverride.status, 400)
  const recIntOverrideBody = await recIntOverride.json()
  assert.equal(recIntOverrideBody.code, 'INVALID_STATUS_TRANSITION')

  // Move application: Applied -> Shortlisted -> Hired
  const s1 = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Shortlisted' })
  })
  assert.equal(s1.status, 200)

  const s2 = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Hired' })
  })
  assert.equal(s2.status, 200)

  // Recruiter cannot transition Hired -> Applied even when sending override: true
  const badAppTrans = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Applied', override: true })
  })
  assert.equal(badAppTrans.status, 400)
  const badAppBody = await badAppTrans.json()
  assert.equal(badAppBody.code, 'INVALID_STATUS_TRANSITION')

  const badCanonicalAppTrans = await fetch(`${baseUrl}/job/application/${appDoc.id}/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Applied', override: true })
  })
  assert.equal(badCanonicalAppTrans.status, 400)
  const badCanonicalAppBody = await badCanonicalAppTrans.json()
  assert.equal(badCanonicalAppBody.code, 'INVALID_STATUS_TRANSITION')

  // Job Seeker sending override: true on application status is blocked (403)
  const seekAppOverride = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ status: 'Applied', override: true })
  })
  assert.equal(seekAppOverride.status, 403)

  // Admin override works explicitly (both admin and superadmin)
  const plainAdminTok = tok('adm_1', 'adm@7codearena.com', 'admin')
  const adminOverride = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: plainAdminTok },
    body: JSON.stringify({ status: 'Selected', override: true })
  })
  assert.equal(adminOverride.status, 200)

  const superOverride = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Hired', override: true })
  })
  assert.equal(superOverride.status, 200)

  // Delete job -> application must remain preserved & marked isOrphaned: true
  const delJob = await fetch(`${baseUrl}/api/jobs/${job.id}`, {
    method: 'DELETE',
    headers: { Authorization: recTok }
  })
  assert.equal(delJob.status, 200)

  const historyRes = await fetch(`${baseUrl}/job/application/applied`, {
    headers: { Authorization: seekTok }
  })
  assert.equal(historyRes.status, 200)
  const historyBody = await historyRes.json()
  const preserved = historyBody.applications.find((a) => String(a.id) === String(appDoc.id))
  assert.ok(preserved, 'Deleted job application history must be preserved')
  assert.equal(preserved.isOrphaned, true)
  assert.equal(preserved.jobDeleted, true)
})

test('4. New missing core endpoints (team, settings, subscription, preferences, referrals, faqs) + isolation', async () => {
  const recTok = tok('phase2_rec1', 'rec1@beta.io', 'recruiter')
  const otherRecTok = tok('phase2_rec2', 'rec2@gamma.io', 'recruiter')
  const seekTok = tok('phase2_seek1', 'seek1@beta.io', 'job_seeker')
  const otherSeekTok = tok('phase2_seek2', 'seek2@beta.io', 'job_seeker')
  const adminTok = tok('sa_1', 'admin@7codearena.com', 'superadmin')

  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: otherRecTok },
    body: JSON.stringify({ uid: 'phase2_rec2', email: 'rec2@gamma.io', name: 'Rec Two', role: 'recruiter', companyName: 'GammaOrg' })
  })
  const appRec2 = await fetch(`${baseUrl}/api/admin/users/phase2_rec2/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(appRec2.status, 200)

  // Team members CRUD & cross-company isolation
  const invRes = await fetch(`${baseUrl}/api/company/team`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ name: 'Riya Lead', email: 'riya@beta.io', role: 'Interviewer' })
  })
  assert.equal(invRes.status, 201)
  const invBody = await invRes.json()

  const rec2DeleteTeam = await fetch(`${baseUrl}/api/company/team/${invBody.member.id}`, {
    method: 'DELETE',
    headers: { Authorization: otherRecTok }
  })
  assert.equal(rec2DeleteTeam.status, 403)

  const seekerTeamDenied = await fetch(`${baseUrl}/api/company/team`, {
    headers: { Authorization: seekTok }
  })
  assert.equal(seekerTeamDenied.status, 403)

  // Settings & Subscription
  const setRes = await fetch(`${baseUrl}/api/company/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ autoShortlistThreshold: 80, defaultExpiryDays: 45 })
  })
  assert.equal(setRes.status, 200)
  const setBody = await setRes.json()
  assert.equal(setBody.settings.defaultExpiryDays, 45)

  // Subscription: Recruiters get read-only GET access; PUT/PATCH strictly restricted to admin/superadmin
  const recSubGet = await fetch(`${baseUrl}/api/company/subscription`, {
    headers: { Authorization: recTok }
  })
  assert.equal(recSubGet.status, 200)

  const recSubPutBlocked = await fetch(`${baseUrl}/api/company/subscription`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ plan: 'Growth' })
  })
  assert.equal(recSubPutBlocked.status, 403)

  const recSubPatchBlocked = await fetch(`${baseUrl}/api/company/subscription`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ plan: 'Enterprise' })
  })
  assert.equal(recSubPatchBlocked.status, 403)

  const seekSubBlocked = await fetch(`${baseUrl}/api/company/subscription`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ plan: 'Growth' })
  })
  assert.equal(seekSubBlocked.status, 403)

  const adminSubPut = await fetch(`${baseUrl}/api/company/subscription`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ plan: 'Growth', ownerUid: 'phase2_rec1' })
  })
  assert.equal(adminSubPut.status, 200)
  const adminSubBody = await adminSubPut.json()
  assert.equal(adminSubBody.subscription.plan, 'Growth')

  const recSubReadUpdated = await fetch(`${baseUrl}/api/company/subscription`, {
    headers: { Authorization: recTok }
  })
  assert.equal(recSubReadUpdated.status, 200)
  const recSubReadBody = await recSubReadUpdated.json()
  assert.equal(recSubReadBody.subscription.plan, 'Growth')

  const plainAdminTok = tok('adm_1', 'adm@7codearena.com', 'admin')
  const adminSubPatch = await fetch(`${baseUrl}/api/company/subscription`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: plainAdminTok },
    body: JSON.stringify({ plan: 'Enterprise', ownerUid: 'phase2_rec1' })
  })
  assert.equal(adminSubPatch.status, 200)
  const adminSubPatchBody = await adminSubPatch.json()
  assert.equal(adminSubPatchBody.subscription.plan, 'Enterprise')

  // User preferences
  const prefRes = await fetch(`${baseUrl}/api/auth/preferences`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ emailAlerts: false, publicPortfolioVisible: false })
  })
  assert.equal(prefRes.status, 200)
  const prefGet = await fetch(`${baseUrl}/api/auth/preferences`, {
    headers: { Authorization: seekTok }
  })
  const prefGetBody = await prefGet.json()
  assert.equal(prefGetBody.preferences.emailAlerts, false)

  // Referrals & isolation
  const refCreate = await fetch(`${baseUrl}/api/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ candidateName: 'Karan Dev', candidateEmail: 'karan@example.com', role: 'React Engineer' })
  })
  assert.equal(refCreate.status, 201)
  const refBody = await refCreate.json()

  const otherRefList = await fetch(`${baseUrl}/api/referrals`, {
    headers: { Authorization: otherSeekTok }
  })
  const otherRefBody = await otherRefList.json()
  assert.equal(otherRefBody.referrals.some((r) => r.id === refBody.referral.id), false)

  const otherRefDel = await fetch(`${baseUrl}/api/referrals/${refBody.referral.id}`, {
    method: 'DELETE',
    headers: { Authorization: otherSeekTok }
  })
  assert.equal(otherRefDel.status, 403)

  // FAQs (public GET, admin POST/DELETE)
  const faqList = await fetch(`${baseUrl}/api/faqs?audience=seeker`)
  assert.equal(faqList.status, 200)
  const faqListBody = await faqList.json()
  assert.ok(faqListBody.faqs.length >= 1)

  const nonAdminFaq = await fetch(`${baseUrl}/api/faqs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ question: 'Unauthorized FAQ?', answer: 'Should fail 403' })
  })
  assert.equal(nonAdminFaq.status, 403)

  const adminFaq = await fetch(`${baseUrl}/api/faqs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ category: 'General', question: 'How fast do recruiters respond?', answer: 'Usually within 3-5 business days.' })
  })
  assert.equal(adminFaq.status, 201)
})

test('5. Sensitive log redaction and reversible dry-run/apply/rollback migration', async () => {
  const dirty = 'Bearer eyJhbGci.1234.abcd failed for user@domain.com with Aadhaar 123456789012 mock-token:u1:a@b.c:user'
  const cleaned = redactSensitiveText(dirty)
  assert.equal(cleaned.includes('eyJhbGci'), false)
  assert.equal(cleaned.includes('user@domain.com'), false)
  assert.equal(cleaned.includes('123456789012'), false)
  assert.equal(cleaned.includes('mock-token:u1'), false)

  const seedSnapshot = {
    jobs: [{ id: 101, title: 'Legacy Role', loc: 'Pune', mode: 'Remote', type: 'Full-time', desc: 'Legacy job description', createdBy: 'u_legacy' }],
    applications: [
      { id: 'APP-900', jobId: 101, status: 'Applied' },
      { id: 'APP-901', jobId: 99999, status: 'Applied' }
    ]
  }
  fs.writeFileSync(MIGRATION_DB_JSON, JSON.stringify(seedSnapshot, null, 2))

  // Dry run must NOT modify disk
  const dryRes = await runPhase2Migration({ dryRun: true, dbPath: MIGRATION_DB_JSON })
  assert.equal(dryRes.dryRun, true)
  assert.equal(dryRes.jobsNormalized, 1)
  assert.equal(dryRes.orphansDetected, 1)
  const afterDry = JSON.parse(fs.readFileSync(MIGRATION_DB_JSON, 'utf8'))
  assert.equal(afterDry.jobs[0].location, undefined)

  // Apply migration
  const applyRes = await runPhase2Migration({ dryRun: false, dbPath: MIGRATION_DB_JSON })
  assert.equal(applyRes.recordsDeleted, 0)
  const afterApply = JSON.parse(fs.readFileSync(MIGRATION_DB_JSON, 'utf8'))
  assert.equal(afterApply.jobs[0].location, 'Pune')
  assert.equal(afterApply.jobs[0].workMode, 'Remote')
  assert.equal(afterApply.jobs[0].ownerUid, 'u_legacy')
  assert.equal(afterApply.applications.length, 2)
  assert.equal(afterApply.applications[1].isOrphaned, true)

  // Rollback migration
  const rbRes = await runPhase2Migration({ rollback: true, dbPath: MIGRATION_DB_JSON })
  assert.equal(rbRes.jobsRolledBack, 1)
  assert.equal(rbRes.orphansReverted, 1)
  assert.equal(rbRes.recordsDeleted, 0)
  const afterRb = JSON.parse(fs.readFileSync(MIGRATION_DB_JSON, 'utf8'))
  assert.equal(afterRb.jobs[0].location, undefined)
  assert.equal(afterRb.jobs[0].ownerUid, undefined)
  assert.equal(afterRb.applications.length, 2)
  assert.equal(afterRb.applications[1].isOrphaned, undefined)
})

test('6. List endpoints enforce default maximum page size (100) even when ?page is omitted', async () => {
  const snapshot = JSON.parse(fs.readFileSync(TEMP_DB_JSON, 'utf8'))
  const existingJobs = Array.isArray(snapshot.jobs) ? snapshot.jobs : []
  const extraJobs = Array.from({ length: 120 }, (_, i) => ({
    id: 9000 + i,
    title: `Scale Role ${i + 1}`,
    company: 'ScaleCorp',
    status: 'Active',
    isActive: true,
    approvalStatus: 'Approved',
    skills: ['Node.js'],
    createdAt: new Date(Date.now() - i * 1000).toISOString()
  }))
  const extraNotifs = Array.from({ length: 115 }, (_, i) => ({
    id: 9000 + i,
    recipientUid: 'phase2_seek1',
    title: `Notification #${i + 1}`,
    read: false,
    time: 'Just now'
  }))
  fs.writeFileSync(
    TEMP_DB_JSON,
    JSON.stringify(
      {
        ...snapshot,
        jobs: [...existingJobs, ...extraJobs],
        notifications: [...(snapshot.notifications || []), ...extraNotifs]
      },
      null,
      2
    )
  )

  // /api/jobs without ?page or ?limit returns legacy bare array capped at 100 items
  const uncappedAttempt = await fetch(`${baseUrl}/api/jobs`)
  assert.equal(uncappedAttempt.status, 200)
  assert.equal(uncappedAttempt.headers.get('x-limit'), '100')
  assert.ok(Number(uncappedAttempt.headers.get('x-total-count')) >= 120)
  const uncappedJobs = await uncappedAttempt.json()
  assert.ok(Array.isArray(uncappedJobs))
  assert.equal(uncappedJobs.length, 100)

  // /api/jobs?limit=500 without ?page still enforces 100 max ceiling
  const highLimitRes = await fetch(`${baseUrl}/api/jobs?limit=500`)
  assert.equal(highLimitRes.status, 200)
  const highLimitJobs = await highLimitRes.json()
  assert.equal(highLimitJobs.length, 100)

  // /job/getalljobs without ?page or ?limit returns max 100 items with full total
  const mainUncapped = await fetch(`${baseUrl}/job/getalljobs`)
  assert.equal(mainUncapped.status, 200)
  const mainBody = await mainUncapped.json()
  assert.equal(mainBody.success, true)
  assert.equal(mainBody.jobs.length, 100)
  assert.ok(mainBody.total >= 120)
  assert.equal(mainBody.pagination.limit, 100)
  assert.equal(mainBody.pagination.hasNextPage, true)

  // /api/notifications without ?page caps bare array at 100 items
  const seekTok = tok('phase2_seek1', 'seek1@beta.io', 'job_seeker')
  const notifRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Authorization: seekTok }
  })
  assert.equal(notifRes.status, 200)
  const notifs = await notifRes.json()
  assert.ok(Array.isArray(notifs))
  assert.equal(notifs.length, 100)
})
