import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.ALLOW_MOCK_AUTH = 'true'
process.env.ALLOW_DEMO_DATA = 'false'

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), '7ca-phase7-'))
const dbPath = path.join(tmpDir, 'db.json')
fs.writeFileSync(
  dbPath,
  JSON.stringify(
    {
      users: [
        { uid: 'u-seeker-1', email: 'priya.nair@example.com', name: 'Priya Nair', role: 'user', status: 'approved' },
        { uid: 'u-seeker-2', email: 'rohan@example.com', name: 'Rohan Das', role: 'user', status: 'approved' },
        {
          uid: 'u-rec-1',
          email: 'hr@acme.io',
          name: 'Meera HR',
          role: 'recruiter',
          status: 'approved',
          recruiterStatus: 'approved',
          companyId: 'cmp-acme',
          companyName: 'Acme Cloud'
        },
        {
          uid: 'u-rec-2',
          email: 'hr@other.io',
          name: 'Other HR',
          role: 'recruiter',
          status: 'approved',
          recruiterStatus: 'approved',
          companyId: 'cmp-other',
          companyName: 'Other Corp'
        },
        { uid: 'u-admin-1', email: 'admin@7ca.io', name: 'Platform Admin', role: 'admin', status: 'approved' }
      ],
      jobs: [
        {
          id: 901,
          title: 'Senior React Developer',
          company: 'Acme Cloud',
          companyId: 'cmp-acme',
          createdBy: 'u-rec-1',
          loc: 'Bengaluru',
          mode: 'Remote',
          type: 'Full-time',
          pay: '₹12–16 LPA',
          skills: ['React', 'TypeScript', 'Node.js'],
          status: 'Active',
          approvalStatus: 'Approved',
          isActive: true,
          expiryDate: new Date(Date.now() + 15 * 86400000).toISOString(),
          postedHours: 1
        },
        {
          id: 902,
          title: 'Pending React Architect',
          company: 'Acme Cloud',
          companyId: 'cmp-acme',
          createdBy: 'u-rec-1',
          loc: 'Remote',
          mode: 'Remote',
          type: 'Full-time',
          pay: '₹18–22 LPA',
          skills: ['React', 'Architecture'],
          status: 'Pending',
          approvalStatus: 'Pending',
          isActive: false
        },
        {
          id: 903,
          title: 'Expired React Role',
          company: 'Acme Cloud',
          companyId: 'cmp-acme',
          createdBy: 'u-rec-1',
          loc: 'Delhi',
          mode: 'Hybrid',
          type: 'Full-time',
          pay: '₹10–14 LPA',
          skills: ['React'],
          status: 'Active',
          approvalStatus: 'Approved',
          isActive: true,
          expiryDate: new Date(Date.now() - 2 * 86400000).toISOString()
        },
        {
          id: 905,
          title: 'Platform UI Specialist',
          company: 'Acme Cloud',
          companyId: 'cmp-acme',
          createdBy: 'u-rec-1',
          loc: 'Bengaluru',
          mode: 'On-site',
          type: 'Full-time',
          pay: '₹10–14 LPA',
          skills: ['CSS', 'Design Systems'],
          status: 'Active',
          approvalStatus: 'Approved',
          isActive: true,
          expiryDate: new Date(Date.now() + 15 * 86400000).toISOString()
        }
      ],
      applications: [],
      interviews: [],
      messages: [],
      notifications: [],
      resumes: [],
      resumeProfiles: [],
      jobAlerts: [],
      tickets: [],
      settings: {},
      auditLogs: []
    },
    null,
    2
  )
)
process.env.DB_JSON_PATH = dbPath

const { createApp } = await import('../../app.js')
const { emitNotification } = await import('../../services/notificationService.js')
const { renderEmailTemplate } = await import('../../services/email/emailTemplates.js')
const { enqueueEmail, resetEmailQueueForTest, getEmailQueueStats } = await import('../../services/email/emailService.js')
const { runJobAlertSweep } = await import('../../services/jobAlertScheduler.js')
const { getLlmAdapterStatus, generateWithLlmAdapter } = await import('../../services/ai/llmAdapter.js')
const { assertSafeFilename, localDiskAdapter } = await import('../../services/storage/localDiskAdapter.js')
const { registerStorageAdapter, saveUploadedFile } = await import('../../services/storage/storageAdapter.js')
const { runPhase7Migration } = await import('../../scripts/migrate-phase7.js')

const app = createApp()
let server
let baseUrl

async function apiReq(route, { method = 'GET', token = null, body = null } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  let reqBody = body
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    reqBody = JSON.stringify(body)
  }
  const res = await fetch(`${baseUrl}${route}`, { method, headers, body: reqBody })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: res.status, headers: res.headers, body: json, rawText: text }
}

const SEEKER_1_TOKEN = 'mock-token:u-seeker-1:priya.nair@example.com:user'
const SEEKER_2_TOKEN = 'mock-token:u-seeker-2:rohan@example.com:user'
const REC_1_TOKEN = 'mock-token:u-rec-1:hr@acme.io:recruiter'
const REC_2_TOKEN = 'mock-token:u-rec-2:hr@other.io:recruiter'
const ADMIN_TOKEN = 'mock-token:u-admin-1:admin@7ca.io:admin'

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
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
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test('1. Notifications: event-driven triggers, dedupKey idempotency, explicit read/unread/delete & ownership', async () => {
  // Application submit creates notifications for applicant & job owner
  const applyRes = await apiReq('/job/application/apply', {
    method: 'POST',
    token: SEEKER_1_TOKEN,
    body: { jobId: 901, fullName: 'Priya Nair', email: 'priya.nair@example.com', skills: ['React'] }
  })
  assert.equal(applyRes.status, 201)
  const appId = applyRes.body.application.id

  // Status update creates notification in local-JSON mode too
  const statusRes = await apiReq(`/job/application/${appId}/status`, {
    method: 'PUT',
    token: REC_1_TOKEN,
    body: { status: 'Shortlisted' }
  })
  assert.equal(statusRes.status, 200)

  // Schedule interview -> notifies seeker; candidate responds -> notifies recruiter
  const ivCreate = await apiReq('/api/interviews', {
    method: 'POST',
    token: REC_1_TOKEN,
    body: { applicationId: appId, name: 'Priya Nair', role: 'Senior React Developer', date: '2026-12-28', time: '11:00 AM IST' }
  })
  assert.equal(ivCreate.status, 201)

  const ivResp = await apiReq(`/api/interviews/${ivCreate.body.id}/respond`, {
    method: 'PATCH',
    token: SEEKER_1_TOKEN,
    body: { status: 'Confirmed', candidateNote: 'Ready to join' }
  })
  assert.equal(ivResp.status, 200)

  // Direct message -> notifies recipient
  const msgRes = await apiReq('/api/messages', {
    method: 'POST',
    token: REC_1_TOKEN,
    body: { applicationId: appId, text: 'Looking forward to meeting you.' }
  })
  assert.equal(msgRes.status, 201)

  // Ticket + admin ticket update -> notifies ticket owner
  const tickRes = await apiReq('/api/tickets', {
    method: 'POST',
    token: SEEKER_1_TOKEN,
    body: { subject: 'Resume Preview Help', category: 'General', desc: 'Need help' }
  })
  assert.equal(tickRes.status, 201)
  const tickUpd = await apiReq(`/api/admin/tickets/${tickRes.body.id}`, {
    method: 'PATCH',
    token: ADMIN_TOKEN,
    body: { status: 'Resolved', adminNotes: 'Resolved.' }
  })
  assert.equal(tickUpd.status, 200)

  // Job moderation -> notifies recruiter owner
  const jobMod = await apiReq('/api/admin/jobs/902/moderate', {
    method: 'PATCH',
    token: ADMIN_TOKEN,
    body: { action: 'reject', reason: 'Duplicate listing' }
  })
  assert.equal(jobMod.status, 200)

  // Verify dedupKey blocks duplicates cleanly
  const firstDedup = await emitNotification({ recipientUid: 'u-seeker-1', title: 'Unique test event', dedupKey: 'test-dedup-1' })
  const secondDedup = await emitNotification({ recipientUid: 'u-seeker-1', title: 'Unique test event', dedupKey: 'test-dedup-1' })
  assert.equal(firstDedup.created, true)
  assert.equal(secondDedup.created, false)
  assert.equal(secondDedup.duplicate, true)

  // List paginated notifications for seeker 1
  const listRes = await apiReq('/api/notifications?page=1&limit=20', { token: SEEKER_1_TOKEN })
  assert.equal(listRes.status, 200)
  const titles = listRes.body.notifications.map((n) => n.title)
  assert.ok(titles.some((t) => t.includes('submitted')))
  assert.ok(titles.some((t) => t.includes('Shortlisted')))
  assert.ok(titles.some((t) => t.includes('Interview scheduled')))
  assert.ok(titles.some((t) => t.includes('New message')))
  assert.ok(titles.some((t) => t.includes('Support ticket')))

  const recList = await apiReq('/api/notifications?page=1&limit=20', { token: REC_1_TOKEN })
  assert.ok(recList.body.notifications.some((n) => n.title.includes('Candidate responded')))
  assert.ok(recList.body.notifications.some((n) => n.title.includes('rejected')))

  // Explicit read / unread + cross-user ownership block
  const targetNotifId = listRes.body.notifications[0].id
  const markRead = await apiReq(`/api/notifications/${targetNotifId}/read`, { method: 'PATCH', token: SEEKER_1_TOKEN })
  assert.equal(markRead.status, 200)
  assert.equal(markRead.body.read, true)

  const markUnread = await apiReq(`/api/notifications/${targetNotifId}/unread`, { method: 'PATCH', token: SEEKER_1_TOKEN })
  assert.equal(markUnread.status, 200)
  assert.equal(markUnread.body.read, false)

  const crossRead = await apiReq(`/api/notifications/${targetNotifId}/read`, { method: 'PATCH', token: SEEKER_2_TOKEN })
  assert.equal(crossRead.status, 403)

  const crossDel = await apiReq(`/api/notifications/${targetNotifId}`, { method: 'DELETE', token: SEEKER_2_TOKEN })
  assert.equal(crossDel.status, 403)

  const ownerDel = await apiReq(`/api/notifications/${targetNotifId}`, { method: 'DELETE', token: SEEKER_1_TOKEN })
  assert.equal(ownerDel.status, 200)
})

test('2. Email adapter: HTML escaping, console logging without PII, smtp no-SDK stub, retry & preference toggles', async () => {
  resetEmailQueueForTest()

  // XSS escaping across templates + unsubscribe link
  const rendered = renderEmailTemplate('status_update', {
    recipientName: '<script>alert(1)</script>',
    entityLabel: 'App & "Test"',
    status: '<img src=x onerror=alert(1)>',
    details: 'See dashboard'
  })
  assert.ok(!rendered.html.includes('<script>'))
  assert.ok(!rendered.html.includes('<img'))
  assert.ok(rendered.html.includes('&lt;script&gt;'))
  assert.ok(rendered.html.includes('unsubscribe'))

  // Console adapter never logs PII (recipient email or candidate name)
  const logs = []
  const captureLogger = {
    info: (m) => logs.push(String(m)),
    error: (m) => logs.push(String(m))
  }

  const consoleRes = await enqueueEmail(
    {
      recipientUid: 'u-seeker-1',
      to: 'secret-candidate@example.com',
      template: 'team_invite',
      data: { memberName: 'Priya Secret', companyName: 'Acme' }
    },
    { logger: captureLogger, provider: 'console' }
  )
  assert.equal(consoleRes.delivered, true)
  assert.equal(consoleRes.loggedOnly, true)
  assert.ok(!logs.join('\n').includes('secret-candidate@example.com'))
  assert.ok(!logs.join('\n').includes('Priya Secret'))

  // SMTP adapter stub fails cleanly without SMTP_* vars
  const prevHost = process.env.SMTP_HOST
  delete process.env.SMTP_HOST
  const smtpMissing = await enqueueEmail(
    { to: 'secret-candidate@example.com', template: 'verification', unsubscribeOverride: true },
    { provider: 'smtp', maxRetries: 1, retryDelayMs: 1, logger: captureLogger }
  )
  assert.equal(smtpMissing.failed, true)
  assert.match(smtpMissing.error, /SMTP/i)
  assert.ok(!logs.join('\n').includes('secret-candidate@example.com'))
  if (prevHost !== undefined) process.env.SMTP_HOST = prevHost

  // Retry succeeds when transient error resolves on attempt 2
  let attempts = 0
  process.env.SMTP_HOST = 'smtp.test.local'
  process.env.SMTP_PORT = '587'
  process.env.SMTP_USER = 'user'
  process.env.SMTP_PASS = 'pass'
  process.env.SMTP_FROM = 'no-reply@7ca.io'
  const retryRes = await enqueueEmail(
    { to: 'recover@example.com', template: 'interview_invite', unsubscribeOverride: true },
    {
      provider: 'smtp',
      maxRetries: 3,
      retryDelayMs: 1,
      logger: captureLogger,
      smtpTransport: async () => {
        attempts += 1
        if (attempts === 1) throw new Error('Transient socket error')
      }
    }
  )
  assert.equal(retryRes.delivered, true)
  assert.equal(retryRes.attempts, 2)
  assert.ok(!logs.join('\n').includes('recover@example.com'))

  delete process.env.SMTP_HOST
  delete process.env.SMTP_PORT
  delete process.env.SMTP_USER
  delete process.env.SMTP_PASS
  delete process.env.SMTP_FROM

  // Preferences toggle emailAlerts=false skips non-mandatory email
  const prefPatch = await apiReq('/api/auth/preferences', {
    method: 'PATCH',
    token: SEEKER_2_TOKEN,
    body: { emailAlerts: false }
  })
  assert.equal(prefPatch.status, 200)

  const skippedRes = await enqueueEmail(
    { recipientUid: 'u-seeker-2', to: 'rohan@example.com', template: 'job_alert_digest', data: { matches: [] } },
    { logger: captureLogger, provider: 'console' }
  )
  assert.equal(skippedRes.skipped, true)
  assert.equal(skippedRes.reason, 'preference_disabled')
  assert.ok(getEmailQueueStats().totalQueued >= 3)
})

test('3. Job alert matching sweep: ignores old jobs before alert creation, matches new public active jobs, stays idempotent', async () => {
  const createAlert = await apiReq('/api/job-alerts', {
    method: 'POST',
    token: SEEKER_1_TOKEN,
    body: { title: 'React Remote', keyword: 'React', workMode: 'Remote', channels: ['Email', 'In-App'] }
  })
  assert.equal(createAlert.status, 201)

  // First sweep: Job 901 existed BEFORE alert creation (and lacks newer timestamp) -> 0 notifications!
  const firstSweep = await runJobAlertSweep()
  assert.equal(firstSweep.newMatchesFound, 0)
  assert.equal(firstSweep.notificationsCreated, 0)

  // Now create & publish a brand-new job AFTER alert creation time
  const newJobCreated = await apiReq('/api/jobs', {
    method: 'POST',
    token: REC_1_TOKEN,
    body: {
      title: 'Principal React Staff Engineer',
      company: 'Acme Cloud',
      loc: 'Bengaluru',
      mode: 'Remote',
      type: 'Full-time',
      pay: '₹22–28 LPA',
      skills: ['React', 'TypeScript'],
      desc: 'Lead frontend architecture for distributed cloud applications.',
      elig: 'B.Tech or equivalent'
    }
  })
  assert.equal(newJobCreated.status, 201)
  const newJobId = newJobCreated.body.id || newJobCreated.body.job?.id
  const approvedJob = await apiReq(`/api/admin/jobs/${newJobId}/moderate`, {
    method: 'PATCH',
    token: ADMIN_TOKEN,
    body: { action: 'approve', expiryDurationDays: 30 }
  })
  assert.equal(approvedJob.status, 200)

  // Sweep now matches ONLY the newly created active public job
  const secondSweep = await runJobAlertSweep({ now: new Date(Date.now() + 5000) })
  assert.equal(secondSweep.newMatchesFound, 1)
  assert.equal(secondSweep.notificationsCreated, 1)

  // Subsequent sweep (and simulated restart) produces 0 duplicates
  const thirdSweep = await runJobAlertSweep({ now: new Date(Date.now() + 10000) })
  assert.equal(thirdSweep.newMatchesFound, 0)
  assert.equal(thirdSweep.notificationsCreated, 0)

  const seekerNotifs = await apiReq('/api/notifications?page=1&limit=50', { token: SEEKER_1_TOKEN })
  const alertMatches = seekerNotifs.body.notifications.filter((n) => n.type === 'job_alert')
  assert.equal(alertMatches.length, 1)
  assert.ok(alertMatches[0].title.includes('Principal React Staff Engineer'))
  assert.ok(!alertMatches[0].title.includes('Senior React Developer'))
})

test('4. Storage adapter: validation, filename sanitization, path traversal blocking, ownership on download & adapter seam', async () => {
  // Invalid file type rejected
  const badForm = new FormData()
  badForm.append('resume', new Blob(['malicious'], { type: 'application/x-msdownload' }), 'malware.exe')
  badForm.append('name', 'Bad File')
  const badRes = await fetch(`${baseUrl}/api/resumes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SEEKER_1_TOKEN}` },
    body: badForm
  })
  assert.equal(badRes.status, 400)

  // Path traversal attempt in download blocked
  const travRes = await apiReq('/api/files/resumes/..%2F..%2Fpackage.json', { token: SEEKER_1_TOKEN })
  assert.equal(travRes.status, 400)
  assert.throws(() => assertSafeFilename('../../etc/passwd'), /path traversal/i)

  // Upload valid PDF resume via storage adapter
  const goodForm = new FormData()
  goodForm.append('resume', new Blob(['%PDF-1.4 fake pdf'], { type: 'application/pdf' }), '../../evil-name/Priya Resume?.pdf')
  goodForm.append('name', 'Priya Resume')
  const upRes = await fetch(`${baseUrl}/api/resumes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SEEKER_1_TOKEN}` },
    body: goodForm
  })
  assert.equal(upRes.status, 201)
  const upJson = await upRes.json()
  assert.equal(upJson.storageProvider, 'local')
  assert.ok(upJson.storageKey.startsWith('resumes/'))
  assert.ok(upJson.fileUrl.startsWith('/api/files/resumes/'))
  // Never expose raw OS filesystem paths
  assert.ok(!JSON.stringify(upJson).includes('C:\\'))
  assert.ok(!upJson.storageKey.includes('..'))

  // Unauthenticated download rejected
  const unauthDl = await apiReq(upJson.fileUrl)
  assert.equal(unauthDl.status, 401)

  // Cross-user download rejected (403)
  const crossUserDl = await apiReq(upJson.fileUrl, { token: SEEKER_2_TOKEN })
  assert.equal(crossUserDl.status, 403)

  // Owner download succeeds (200)
  const ownerDl = await apiReq(upJson.fileUrl, { token: SEEKER_1_TOKEN })
  assert.equal(ownerDl.status, 200)
  assert.ok(ownerDl.rawText.includes('%PDF-1.4'))

  // Logged-out visitor CAN fetch public company logos with safe headers, while resumes/applications stay protected
  const logoForm = new FormData()
  logoForm.append('logo', new Blob([Buffer.from('fake-png-bytes')], { type: 'image/png' }), 'acme-logo.png')
  const logoUp = await fetch(`${baseUrl}/api/company/logo`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REC_1_TOKEN}` },
    body: logoForm
  })
  assert.equal(logoUp.status, 200)
  const logoJson = await logoUp.json()
  assert.ok(logoJson.logoUrl.startsWith('/api/files/logos/'))

  const publicLogoRes = await apiReq(logoJson.logoUrl)
  assert.equal(publicLogoRes.status, 200)
  assert.equal(publicLogoRes.headers.get('x-content-type-options'), 'nosniff')
  assert.match(publicLogoRes.headers.get('content-type') || '', /^image\/png/)
  assert.match(publicLogoRes.headers.get('cache-control') || '', /public/)

  // Cross-company recruiter blocked on application resume while owning company permitted
  const appForm = new FormData()
  appForm.append('jobId', '901')
  appForm.append('fullName', 'Rohan Das')
  appForm.append('email', 'rohan@example.com')
  appForm.append('resume', new Blob(['%PDF-1.4 app resume'], { type: 'application/pdf' }), 'rohan-cv.pdf')
  const appUpload = await fetch(`${baseUrl}/job/application/apply`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SEEKER_2_TOKEN}` },
    body: appForm
  })
  assert.equal(appUpload.status, 201)
  const appJson = await appUpload.json()
  const appFileUrl = appJson.application.resumeUrl
  assert.ok(appFileUrl.startsWith('/api/files/applications/'))

  assert.equal((await apiReq(appFileUrl)).status, 401)
  assert.equal((await apiReq(appFileUrl, { token: REC_2_TOKEN })).status, 403)
  assert.equal((await apiReq(appFileUrl, { token: REC_1_TOKEN })).status, 200)

  // Candidate applying with Resume Library file allows owning company recruiter and blocks cross-company recruiter
  const libApply = await apiReq('/job/application/apply', {
    method: 'POST',
    token: SEEKER_1_TOKEN,
    body: { jobId: 905, fullName: 'Priya Nair', email: 'priya.nair@example.com', resumeUrl: upJson.fileUrl, resumeName: 'Priya Resume' }
  })
  assert.equal(libApply.status, 201)
  assert.equal((await apiReq(upJson.fileUrl, { token: REC_1_TOKEN })).status, 200)
  assert.equal((await apiReq(upJson.fileUrl, { token: REC_2_TOKEN })).status, 403)

  // Legacy pre-adapter files (stored under uploads/applications/ with no storageKey or no companyId on application)
  const legacyResumeSaved = await localDiskAdapter.saveFile({
    buffer: Buffer.from('%PDF-1.4 legacy cv'),
    originalName: 'legacy-cv.pdf',
    category: 'applications',
    prefix: 'legacy'
  })
  const dbSnapshot = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
  dbSnapshot.resumes.push({
    id: 777,
    ownerUid: 'u-seeker-1',
    name: 'legacy-cv.pdf',
    fileUrl: `/uploads/${legacyResumeSaved.storageKey}`
  })
  dbSnapshot.applications.push({
    id: 'APP-LEGACY-1',
    userId: 'u-seeker-2',
    jobId: 901, // only jobId points to Acme Cloud (no companyId on app)
    fullName: 'Rohan Legacy',
    email: 'rohan@example.com',
    resumeUrl: `/uploads/${legacyResumeSaved.storageKey}`
  })
  fs.writeFileSync(dbPath, JSON.stringify(dbSnapshot, null, 2))

  // Owner & owning-company recruiter can access legacy /uploads/applications/... link; unauth & unrelated blocked
  assert.equal((await apiReq(`/uploads/${legacyResumeSaved.storageKey}`)).status, 401)
  assert.equal((await apiReq(`/uploads/${legacyResumeSaved.storageKey}`, { token: SEEKER_1_TOKEN })).status, 200)
  assert.equal((await apiReq(`/uploads/${legacyResumeSaved.storageKey}`, { token: REC_1_TOKEN })).status, 200)
  assert.equal((await apiReq(`/uploads/${legacyResumeSaved.storageKey}`, { token: REC_2_TOKEN })).status, 403)

  // Delete cleans up stored file cleanly
  const delRes = await apiReq(`/api/resumes/${upJson.id}`, { method: 'DELETE', token: SEEKER_1_TOKEN })
  assert.equal(delRes.status, 200)
  await assert.rejects(() => localDiskAdapter.readFile(upJson.storageKey), /not found/i)

  // Clean up test-generated files in uploads/
  await localDiskAdapter.deleteFile(appJson.application.resumeStorageKey).catch(() => {})
  await localDiskAdapter.deleteFile(logoJson.company?.logoStorageKey).catch(() => {})
  await localDiskAdapter.deleteFile(legacyResumeSaved.storageKey).catch(() => {})

  // Custom provider adapter seam works without SDK installation
  registerStorageAdapter('mockcloud', {
    providerName: 'mockcloud',
    async saveFile({ category, originalName }) {
      return { storageProvider: 'mockcloud', storageKey: `${category}/${originalName}`, filename: originalName }
    },
    async readFile() { return Buffer.from('ok') },
    getFileStream() { return null },
    async deleteFile() { return true }
  })
  const cloudSaved = await saveUploadedFile(
    { buffer: Buffer.from('img'), originalname: 'logo.png', mimetype: 'image/png', size: 3 },
    { kind: 'logo', provider: 'mockcloud' }
  )
  assert.equal(cloudSaved.storageProvider, 'mockcloud')
  assert.equal(cloudSaved.fileUrl, '/api/files/logos/logo.png')
})

test('5. LLM adapter disabled by default & data-driven rule-based ATS computes real scores without hardcoded numbers', async () => {
  const status = getLlmAdapterStatus()
  assert.equal(status.enabled, false)
  assert.equal(status.mode, 'rule-based')

  const llmOut = await generateWithLlmAdapter({ prompt: 'Hello' })
  assert.equal(llmOut.enabled, false)
  assert.equal(llmOut.usedFallback, true)

  // User with no profile data gets null atsScore (no fake 86%)
  const emptyAts = await apiReq('/api/ai/seeker-ats', { token: SEEKER_2_TOKEN })
  assert.equal(emptyAts.status, 200)
  assert.equal(emptyAts.body.engine, 'rule-based')
  assert.equal(emptyAts.body.llm.enabled, false)
  assert.equal(emptyAts.body.hasResumeData, false)
  assert.equal(emptyAts.body.atsScore, null)

  // Save real profile data & confirm deterministic rule-based ATS updates
  await apiReq('/api/profile', {
    method: 'PUT',
    token: SEEKER_2_TOKEN,
    body: {
      name: 'Rohan Das',
      email: 'rohan@example.com',
      headline: 'Backend Node.js Developer',
      skills: ['Node.js', 'Express', 'MongoDB', 'Docker'],
      links: { github: 'https://github.com/rohan' },
      projects: [{ name: 'API Gateway', url: 'https://example.com' }]
    }
  })

  const scoredAts = await apiReq('/api/ai/seeker-ats', { token: SEEKER_2_TOKEN })
  assert.equal(scoredAts.status, 200)
  assert.equal(scoredAts.body.hasResumeData, true)
  assert.ok(typeof scoredAts.body.atsScore === 'number' && scoredAts.body.atsScore > 0)
  assert.match(scoredAts.body.explanation, /Rule-based ATS score/i)

  // Overview greeting uses real name and data-driven ATS
  const overviewRes = await apiReq('/api/stats/seeker-overview', { token: SEEKER_2_TOKEN })
  assert.equal(overviewRes.status, 200)
  assert.equal(overviewRes.body.profileSummary.name, 'Rohan Das')
  assert.equal(overviewRes.body.profileSummary.aiEngine, 'rule-based')
})

test('6. Phase 7 migration supports --dry-run (zero writes), apply, and --rollback without deleting records', async () => {
  const migDbPath = path.join(tmpDir, 'mig-phase7.json')
  const initialJson = JSON.stringify({
    notifications: [{ id: 1, recipientUid: 'u1', title: 'Alert', read: false }],
    jobAlerts: [{ id: 1, userId: 'u1', title: 'React', active: true }],
    resumes: [{ id: 1, ownerUid: 'u1', name: 'cv.pdf', fileUrl: '/uploads/applications/cv.pdf' }]
  })
  fs.writeFileSync(migDbPath, initialJson)

  const dry = await runPhase7Migration({ dryRun: true, dbPath: migDbPath })
  assert.equal(dry.dryRun, true)
  assert.equal(dry.updatedNotifications, 1)
  assert.equal(dry.updatedJobAlerts, 1)
  assert.equal(dry.updatedResumes, 1)
  assert.equal(dry.recordsDeleted, 0)
  assert.equal(fs.readFileSync(migDbPath, 'utf8'), initialJson)

  const applied = await runPhase7Migration({ dryRun: false, dbPath: migDbPath })
  assert.equal(applied.dryRun, false)
  assert.equal(applied.recordsDeleted, 0)

  const saved = JSON.parse(fs.readFileSync(migDbPath, 'utf8'))
  assert.equal(saved.notifications[0].type, 'general')
  assert.deepEqual(saved.jobAlerts[0].lastMatchedJobIds, [])
  assert.equal(saved.resumes[0].storageProvider, 'local')
  assert.equal(saved.resumes[0].storageKey, 'applications/cv.pdf')

  const rolledBack = await runPhase7Migration({ rollback: true, dbPath: migDbPath })
  assert.equal(rolledBack.mode, 'rollback')
  assert.equal(rolledBack.recordsDeleted, 0)
  const restored = JSON.parse(fs.readFileSync(migDbPath, 'utf8'))
  assert.equal(restored.notifications[0]._phase7Snapshot, undefined)
  assert.equal(restored.jobAlerts[0]._phase7Snapshot, undefined)
  assert.equal(restored.resumes[0]._phase7Snapshot, undefined)
  assert.equal(restored.notifications[0].type, undefined)
  assert.equal(restored.jobAlerts[0].lastMatchedJobIds, undefined)
  assert.equal(restored.resumes[0].storageProvider, undefined)
  assert.equal(restored.resumes[0].storageKey, undefined)
})
