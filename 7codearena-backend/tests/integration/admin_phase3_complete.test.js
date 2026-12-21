import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-phase3-admin-complete.json')

let server
let baseUrl

function tok(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
}

test.before(async () => {
  const seed = JSON.parse(fs.readFileSync(SOURCE_DB_JSON, 'utf8'))
  // Seed a candidate user with raw Aadhaar digits to verify masking across admin views
  seed.users = [
    ...(seed.users || []),
    {
      uid: 'p3_seeker_aadhaar',
      email: 'p3_aadhaar@example.com',
      name: 'P3 Aadhaar User',
      role: 'user',
      status: 'approved',
      aadhaarNumber: '998877665544',
      aadhaarEncrypted: 'enc:v1:deadbeef:cafebabe:1234'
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

test('1. Admin vs SuperAdmin permissions enforced on new and governance endpoints', async () => {
  const adminTok = tok('p3_admin_1', 'admin1@7codearena.com', 'admin')
  const superTok = tok('p3_super_1', 'super1@7codearena.com', 'superadmin')
  const recTok = tok('p3_rec_1', 'rec1@acme.io', 'recruiter')
  const seekTok = tok('p3_seek_1', 'seek1@acme.io', 'job_seeker')

  // Register recruiter & seeker
  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ uid: 'p3_rec_1', email: 'rec1@acme.io', name: 'Acme Recruiter', role: 'recruiter', companyName: 'Acme Corp' })
  })
  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ uid: 'p3_seek_1', email: 'seek1@acme.io', name: 'Acme Seeker', role: 'job_seeker' })
  })

  // Recruiter & Seeker blocked from admin endpoints (403)
  for (const token of [recTok, seekTok]) {
    const r1 = await fetch(`${baseUrl}/api/admin/tickets`, { headers: { Authorization: token } })
    assert.equal(r1.status, 403)
    const r2 = await fetch(`${baseUrl}/api/admin/settings`, { headers: { Authorization: token } })
    assert.equal(r2.status, 403)
    const r3 = await fetch(`${baseUrl}/api/admin/subscriptions`, { headers: { Authorization: token } })
    assert.equal(r3.status, 403)
  }

  // Plain Admin can read settings, tickets, reports, subscriptions, but CANNOT mutate global settings, roles, permissions, or delete users
  const adminGetSet = await fetch(`${baseUrl}/api/admin/settings`, { headers: { Authorization: adminTok } })
  assert.equal(adminGetSet.status, 200)

  const adminPutSet = await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ requireJobApproval: true })
  })
  assert.equal(adminPutSet.status, 403)

  const adminRolePut = await fetch(`${baseUrl}/api/admin/users/p3_seek_1/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ role: 'recruiter' })
  })
  assert.equal(adminRolePut.status, 403)

  const adminDelUser = await fetch(`${baseUrl}/api/admin/users/p3_seek_1`, {
    method: 'DELETE',
    headers: { Authorization: adminTok }
  })
  assert.equal(adminDelUser.status, 403)

  // Super Admin CAN update platform settings
  const superPutSet = await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: superTok },
    body: JSON.stringify({ requireJobApproval: true, defaultJobExpiryDays: 45, maintenanceBanner: 'Scheduled window' })
  })
  assert.equal(superPutSet.status, 200)
  const superSetBody = await superPutSet.json()
  assert.equal(superSetBody.settings.requireJobApproval, true)
  assert.equal(superSetBody.settings.defaultJobExpiryDays, 45)
})

test('2. Admin Tickets, FAQs CRUD, Reports pagination, Pause moderation, Subscriptions & Aadhaar masking', async () => {
  const adminTok = tok('p3_admin_1', 'admin1@7codearena.com', 'admin')
  const seekTok = tok('p3_seek_1', 'seek1@acme.io', 'job_seeker')

  // Create support ticket as seeker -> Admin lists & resolves it
  const createTk = await fetch(`${baseUrl}/api/tickets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ category: 'Account', subject: 'Need resume review help', desc: 'My uploaded PDF failed to preview.' })
  })
  assert.equal(createTk.status, 201)
  const tk = await createTk.json()

  const listTk = await fetch(`${baseUrl}/api/admin/tickets?page=1&limit=5&status=Open&search=resume`, {
    headers: { Authorization: adminTok }
  })
  assert.equal(listTk.status, 200)
  assert.ok(listTk.headers.get('x-total-count'))
  const listTkBody = await listTk.json()
  assert.ok(listTkBody.tickets.some((t) => String(t.id) === String(tk.id)))

  const updTk = await fetch(`${baseUrl}/api/admin/tickets/${tk.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Resolved', adminNotes: 'Re-upload PDF under 5MB.' })
  })
  assert.equal(updTk.status, 200)
  const updTkBody = await updTk.json()
  assert.equal(updTkBody.ticket.status, 'Resolved')
  assert.equal(updTkBody.ticket.adminNotes, 'Re-upload PDF under 5MB.')

  // FAQ full CRUD (Create -> IncludeInactive -> Patch hide -> Public filter -> Delete)
  const cFaq = await fetch(`${baseUrl}/api/faqs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ category: 'Trust', audience: 'seeker', question: 'Are companies verified?', answer: 'Yes, by admins.' })
  })
  assert.equal(cFaq.status, 201)
  const faq = (await cFaq.json()).faq

  const hideFaq = await fetch(`${baseUrl}/api/faqs/${faq.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ isActive: false })
  })
  assert.equal(hideFaq.status, 200)

  const pubFaqs = await fetch(`${baseUrl}/api/faqs`)
  const pubFaqsBody = await pubFaqs.json()
  assert.equal(pubFaqsBody.faqs.some((f) => String(f.id) === String(faq.id)), false)

  const admFaqs = await fetch(`${baseUrl}/api/faqs?includeInactive=true`, {
    headers: { Authorization: adminTok }
  })
  const admFaqsBody = await admFaqs.json()
  assert.equal(admFaqsBody.faqs.some((f) => String(f.id) === String(faq.id)), true)

  const dFaq = await fetch(`${baseUrl}/api/faqs/${faq.id}`, {
    method: 'DELETE',
    headers: { Authorization: adminTok }
  })
  assert.equal(dFaq.status, 200)

  // Paginated Fraud Reports
  const repRes = await fetch(`${baseUrl}/api/admin/reports?page=1&limit=5`, {
    headers: { Authorization: adminTok }
  })
  assert.equal(repRes.status, 200)
  const repBody = await repRes.json()
  assert.ok(Array.isArray(repBody.reports))

  // Admin job moderation Pause status fix (was 400 before)
  const jobsRes = await fetch(`${baseUrl}/api/admin/jobs?page=1&limit=1`, { headers: { Authorization: adminTok } })
  const firstJob = (await jobsRes.json()).jobs[0]
  assert.ok(firstJob)
  const pauseRes = await fetch(`${baseUrl}/api/admin/jobs/${firstJob.id}/moderate`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Paused', isActive: false })
  })
  assert.equal(pauseRes.status, 200)
  assert.equal((await pauseRes.json()).job.status, 'Paused')

  // Admin Subscriptions queue
  const subsRes = await fetch(`${baseUrl}/api/admin/subscriptions?page=1&limit=10`, {
    headers: { Authorization: adminTok }
  })
  assert.equal(subsRes.status, 200)
  const subsBody = await subsRes.json()
  assert.ok(Array.isArray(subsBody.subscriptions))

  // Aadhaar masked strictly & /api/admin/users capped at 100 max limit
  const usersRes = await fetch(`${baseUrl}/api/admin/users?limit=500&search=p3_aadhaar`, {
    headers: { Authorization: adminTok }
  })
  assert.equal(usersRes.status, 200)
  const usersBody = await usersRes.json()
  assert.ok(usersBody.limit <= 100)
  const matched = usersBody.users.find((u) => u.uid === 'p3_seeker_aadhaar')
  assert.ok(matched)
  assert.equal(matched.aadhaarNumber, 'XXXX-XXXX-5544')
  assert.equal(matched.aadhaarEncrypted, undefined)

  const seekersRes = await fetch(`${baseUrl}/api/admin/job-seekers?search=p3_aadhaar`, {
    headers: { Authorization: adminTok }
  })
  const seekersBody = await seekersRes.json()
  const matchedSeeker = seekersBody.jobSeekers.find((u) => u.uid === 'p3_seeker_aadhaar')
  assert.ok(matchedSeeker)
  assert.equal(matchedSeeker.aadhaarNumber, 'XXXX-XXXX-5544')
  assert.equal(matchedSeeker.aadhaarEncrypted, undefined)

  // Verify audit logs recorded new admin actions
  const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs?action=TICKET_UPDATED`, {
    headers: { Authorization: adminTok }
  })
  const logsBody = await logsRes.json()
  assert.ok(logsBody.data.some((l) => l.action === 'TICKET_UPDATED'))
})

test('3. Recruiters/seekers sending override:true are blocked; every admin override writes AuditLog', async () => {
  const superTok = tok('p3_super_1', 'super1@7codearena.com', 'superadmin')
  const adminTok = tok('p3_admin_1', 'admin1@7codearena.com', 'admin')
  const recTok = tok('p3_rec_ov', 'rec_ov@acme.io', 'recruiter')
  const seekTok = tok('p3_seek_ov', 'seek_ov@acme.io', 'job_seeker')

  // Reset public registration & enable clean settings first
  await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: superTok },
    body: JSON.stringify({ allowPublicRegistration: true, requireJobApproval: false, maxActiveJobsPerRecruiter: 25 })
  })

  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ uid: 'p3_rec_ov', email: 'rec_ov@acme.io', name: 'Override Rec', role: 'recruiter', companyName: 'OvCorp' })
  })
  await fetch(`${baseUrl}/api/admin/users/p3_rec_ov/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'approved' })
  })
  await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ uid: 'p3_seek_ov', email: 'seek_ov@acme.io', name: 'Override Seeker', role: 'job_seeker' })
  })

  const jRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ title: 'Override Audit Role', company: 'OvCorp', status: 'Active' })
  })
  assert.equal(jRes.status, 201)
  const job = await jRes.json()

  const aRes = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ jobId: job.id, coverNote: 'Apply for override audit check' })
  })
  assert.equal(aRes.status, 201)
  const appDoc = await aRes.json()

  // Move application to terminal status Hired
  const hiredRes = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Hired' })
  })
  assert.equal(hiredRes.status, 200)

  // Recruiter sending override: true must still be blocked (400)
  const recAppOv = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Applied', override: true })
  })
  assert.equal(recAppOv.status, 400)

  // Seeker sending override: true on application status must be blocked (403)
  const seekAppOv = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ status: 'Applied', override: true })
  })
  assert.equal(seekAppOv.status, 403)

  // Admin override on Application succeeds & logs STATUS_TRANSITION_OVERRIDE with who/what/from/to
  const admAppOv = await fetch(`${baseUrl}/api/applications/${appDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Selected', override: true, adminNotes: 'Reopened by admin' })
  })
  assert.equal(admAppOv.status, 200)

  // Schedule & complete interview, then verify recruiter/seeker override:true blocked, admin override succeeds & logs
  const iRes = await fetch(`${baseUrl}/api/interviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ applicationId: appDoc.id, name: 'Override Seeker', role: 'Override Audit Role', date: '2026-12-28', time: '10:00 AM' })
  })
  assert.equal(iRes.status, 201)
  const intDoc = await iRes.json()

  await fetch(`${baseUrl}/api/interviews/${intDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Completed' })
  })

  const seekIntOv = await fetch(`${baseUrl}/api/interviews/${intDoc.id}/respond`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: seekTok },
    body: JSON.stringify({ status: 'Confirmed', override: true })
  })
  assert.equal(seekIntOv.status, 400)

  const recIntOv = await fetch(`${baseUrl}/api/interviews/${intDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: recTok },
    body: JSON.stringify({ status: 'Scheduled', override: true })
  })
  assert.equal(recIntOv.status, 400)

  const admIntOv = await fetch(`${baseUrl}/api/interviews/${intDoc.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Scheduled', override: true, notes: 'Reopened interview round' })
  })
  assert.equal(admIntOv.status, 200)

  // Admin job status override (Rejected -> Active) also logs STATUS_TRANSITION_OVERRIDE
  await fetch(`${baseUrl}/api/jobs/${job.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Rejected', reason: 'Temp reject' })
  })
  const admJobOv = await fetch(`${baseUrl}/api/jobs/${job.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: adminTok },
    body: JSON.stringify({ status: 'Active', override: true, reason: 'Admin restore' })
  })
  assert.equal(admJobOv.status, 200)

  const ovLogsRes = await fetch(`${baseUrl}/api/admin/audit-logs?action=STATUS_TRANSITION_OVERRIDE&limit=20`, {
    headers: { Authorization: adminTok }
  })
  assert.equal(ovLogsRes.status, 200)
  const ovLogs = (await ovLogsRes.json()).data || []
  const appLog = ovLogs.find((l) => l.metadata?.entityType === 'Application' && String(l.metadata?.entityId) === String(appDoc.id))
  assert.ok(appLog, 'Application admin override must be written to AuditLog')
  assert.equal(appLog.metadata.fromStatus, 'Hired')
  assert.equal(appLog.metadata.toStatus, 'Selected')
  assert.ok(appLog.emailId || appLog.username)

  const intLog = ovLogs.find((l) => l.metadata?.entityType === 'Interview' && String(l.metadata?.entityId) === String(intDoc.id))
  assert.ok(intLog, 'Interview admin override must be written to AuditLog')
  assert.equal(intLog.metadata.fromStatus, 'Completed')
  assert.equal(intLog.metadata.toStatus, 'Scheduled')

  const jobLog = ovLogs.find((l) => l.metadata?.entityType === 'Job' && String(l.metadata?.entityId) === String(job.id))
  assert.ok(jobLog, 'Job admin override must be written to AuditLog')
  assert.equal(jobLog.metadata.fromStatus, 'Rejected')
  assert.equal(jobLog.metadata.toStatus, 'Active')
})

test('4. All 6 Platform Settings are genuinely enforced at runtime', async () => {
  const superTok = tok('p3_super_1', 'super1@7codearena.com', 'superadmin')

  // 1) maintenanceBanner + allowPublicRegistration exposed on public /api/platform-status
  await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: superTok },
    body: JSON.stringify({
      allowPublicRegistration: false,
      maintenanceBanner: 'Database maintenance tonight at 11 PM IST'
    })
  })
  const pubStatus = await fetch(`${baseUrl}/api/platform-status`)
  assert.equal(pubStatus.status, 200)
  const pubBody = await pubStatus.json()
  assert.equal(pubBody.allowPublicRegistration, false)
  assert.equal(pubBody.maintenanceBanner, 'Database maintenance tonight at 11 PM IST')

  // New user registration rejected 403 when allowPublicRegistration=false
  const blockedReg = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: tok('blocked_new_u', 'blocked@new.io', 'job_seeker') },
    body: JSON.stringify({ uid: 'blocked_new_u', email: 'blocked@new.io', name: 'Blocked Signup', role: 'user' })
  })
  assert.equal(blockedReg.status, 403)

  // 2) requireRecruiterApproval=false auto-approves new recruiter signup
  await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: superTok },
    body: JSON.stringify({ allowPublicRegistration: true, requireRecruiterApproval: false })
  })
  const autoRecTok = tok('p3_auto_rec', 'autorec@corp.io', 'recruiter')
  const autoReg = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: autoRecTok },
    body: JSON.stringify({ uid: 'p3_auto_rec', email: 'autorec@corp.io', name: 'Auto Approved Rec', role: 'recruiter', companyName: 'AutoCorp' })
  })
  assert.equal(autoReg.status, 201)
  assert.equal((await autoReg.json()).user.status, 'approved')

  // 3) defaultJobExpiryDays=45 + maxActiveJobsPerRecruiter=1 enforced on createJob
  await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: superTok },
    body: JSON.stringify({ defaultJobExpiryDays: 45, maxActiveJobsPerRecruiter: 1, requireJobApproval: false })
  })
  const firstAutoJob = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: autoRecTok },
    body: JSON.stringify({ title: 'First Active Quota Job', company: 'AutoCorp', status: 'Active' })
  })
  assert.equal(firstAutoJob.status, 201)
  const firstAutoBody = await firstAutoJob.json()
  assert.equal(firstAutoBody.expiryDurationDays, 45)

  // 2nd Active job exceeds maxActiveJobsPerRecruiter=1 -> blocked 400
  const secondQuotaBlocked = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: autoRecTok },
    body: JSON.stringify({ title: 'Second Over Quota Job', company: 'AutoCorp', status: 'Active' })
  })
  assert.equal(secondQuotaBlocked.status, 400)

  // 4) requireJobApproval=true forces newly posted recruiter job to Pending
  await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: superTok },
    body: JSON.stringify({ requireJobApproval: true, maxActiveJobsPerRecruiter: 25 })
  })
  const pendingForcedJob = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: autoRecTok },
    body: JSON.stringify({ title: 'Needs Admin Approval Job', company: 'AutoCorp', status: 'Active' })
  })
  assert.equal(pendingForcedJob.status, 201)
  assert.equal((await pendingForcedJob.json()).status, 'Pending')
})
