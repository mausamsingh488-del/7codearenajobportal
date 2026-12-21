import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'
import {
  _resetSchedulerStateForTest,
  getSchedulerStatus,
  runJobExpirySweep
} from '../../services/jobExpiryScheduler.js'
import {
  MS_PER_DAY,
  calculateExpiryDate,
  getJobExpiryTimestamp,
  isJobExpired,
  normalizeJobStatus
} from '../../utils/jobExpiry.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-expiry-test-db.json')

let server
let baseUrl

const SUPER_TOKEN = 'Bearer mock-token:usr-exp-super:boss@7codearena.dev:super_admin'
const ADMIN_TOKEN = 'Bearer mock-token:usr-exp-admin:admin@7codearena.dev:admin'
const RECRUITER_TOKEN = 'Bearer mock-token:usr-exp-rec:recruiter@expiry.dev:recruiter'
const SEEKER_TOKEN = 'Bearer mock-token:usr-exp-seeker:candidate@expiry.dev:user'

test.before(async () => {
  fs.copyFileSync(SOURCE_DB_JSON, TEMP_DB_JSON)
  process.env.DB_JSON_PATH = TEMP_DB_JSON
  _resetSchedulerStateForTest()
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
  _resetSchedulerStateForTest()
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  delete process.env.DB_JSON_PATH
  if (fs.existsSync(TEMP_DB_JSON)) {
    fs.unlinkSync(TEMP_DB_JSON)
  }
})

test('UTC helpers validate expiry durations, timezone offsets (+05:30 vs Z), and status casing', () => {
  const pubUtc = new Date('2026-12-01T10:00:00.000Z')
  const exp15 = calculateExpiryDate(pubUtc, 15)
  assert.equal(exp15.toISOString(), '2026-12-16T10:00:00.000Z')

  // Job created using IST (+05:30) timestamp expires at exact equivalent UTC instant
  const tzJob = {
    status: 'ACTIVE',
    expiryDate: '2026-12-10T23:30:00+05:30' // 18:00:00.000Z
  }
  assert.equal(getJobExpiryTimestamp(tzJob), Date.parse('2026-12-10T18:00:00.000Z'))
  assert.equal(isJobExpired(tzJob, new Date('2026-12-10T17:59:59.000Z')), false)
  assert.equal(isJobExpired(tzJob, new Date('2026-12-10T18:00:01.000Z')), true)

  for (const raw of ['DRAFT', 'PENDING', 'ACTIVE', 'PAUSED', 'EXPIRED', 'CLOSED', 'REJECTED']) {
    assert.ok(normalizeJobStatus(raw, '') !== '')
  }
})

test('Full Job Expiry Lifecycle: create -> approve -> 3d reminder -> expire -> block apply -> renew -> preserve apps -> admin audit', async () => {
  // 1. Register & approve recruiter
  const regRec = await fetch(`${baseUrl}/api/auth/register-profile`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'recruiter@expiry.dev',
      name: 'Expiry Recruiter',
      role: 'recruiter',
      companyName: 'Orbit Systems'
    })
  })
  assert.equal(regRec.status, 201)

  const approveRec = await fetch(`${baseUrl}/api/admin/users/usr-exp-rec/status`, {
    method: 'PATCH',
    headers: { Authorization: SUPER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  })
  assert.equal(approveRec.status, 200)

  // Reject invalid expiry duration
  const invalidDuration = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Invalid Duration Role', expiryDurationDays: 22 })
  })
  assert.equal(invalidDuration.status, 400)

  // 2. Recruiter creates a PENDING job with 15-day expiry duration
  const createPending = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Backend Engineer Expiry Test',
      company: 'Orbit Systems',
      category: 'Engineering',
      mode: 'Remote',
      type: 'Full-time',
      pay: '₹12 LPA',
      skills: ['Node.js', 'MongoDB'],
      expiryDurationDays: 15,
      status: 'PENDING'
    })
  })
  assert.equal(createPending.status, 201)
  const pendingJob = await createPending.json()
  assert.equal(pendingJob.status, 'Pending')
  assert.equal(pendingJob.expiryDurationDays, 15)
  assert.equal(pendingJob.publishedAt, null)

  // Pending job must not appear in public active jobs
  const publicBefore = await (await fetch(`${baseUrl}/api/jobs?q=Backend+Engineer+Expiry+Test`)).json()
  assert.equal(publicBefore.some((j) => j.id === pendingJob.id), false)

  // 3. Admin approves the pending job -> publishedAt & UTC expiryDate calculated (+15 days)
  const approveJob = await fetch(`${baseUrl}/api/admin/jobs/${pendingJob.id}/moderate`, {
    method: 'PATCH',
    headers: { Authorization: ADMIN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Active', expiryDurationDays: 15 })
  })
  assert.equal(approveJob.status, 200)
  const activeJob = (await approveJob.json()).job
  assert.equal(activeJob.status, 'Active')
  assert.ok(activeJob.publishedAt)
  assert.ok(activeJob.expiryDate)
  const diffDays = Math.round((Date.parse(activeJob.expiryDate) - Date.parse(activeJob.publishedAt)) / MS_PER_DAY)
  assert.equal(diffDays, 15)

  // Candidate submits an application while job is Active
  const applyActive = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: activeJob.id, resume: 'Candidate_Active.pdf', coverNote: 'Applying on time.' })
  })
  assert.equal(applyActive.status, 201)
  const historicalApp = await applyActive.json()

  // 4. Recruiter receives 3-day pre-expiry reminder (and no duplicates on repeated sweep)
  const expiryMs = Date.parse(activeJob.expiryDate)
  const twoDaysBefore = new Date(expiryMs - 2 * MS_PER_DAY)

  const sweep3dFirst = await runJobExpirySweep({ now: twoDaysBefore })
  assert.equal(sweep3dFirst.threeDayRemindersSent, 1)

  const sweep3dSecond = await runJobExpirySweep({ now: new Date(expiryMs - 1 * MS_PER_DAY) })
  assert.equal(sweep3dSecond.threeDayRemindersSent, 0) // Duplicate prevented!

  // 5. Job pauses and resumes cleanly
  const pauseRes = await fetch(`${baseUrl}/api/jobs/${activeJob.id}/status`, {
    method: 'PATCH',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'PAUSED' })
  })
  assert.equal(pauseRes.status, 200)
  assert.equal((await pauseRes.json()).status, 'Paused')

  const publicPaused = await (await fetch(`${baseUrl}/api/jobs?q=Backend+Engineer+Expiry+Test`)).json()
  assert.equal(publicPaused.some((j) => j.id === activeJob.id), false)

  const resumeRes = await fetch(`${baseUrl}/api/jobs/${activeJob.id}/status`, {
    method: 'PATCH',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'ACTIVE' })
  })
  assert.equal(resumeRes.status, 200)
  assert.equal((await resumeRes.json()).status, 'Active')

  // 6. Advance time past UTC expiryDate -> scheduler auto-expires job & sends expiry reminder
  const afterExpiry = new Date(expiryMs + 60 * 1000)
  const sweepExpire = await runJobExpirySweep({ now: afterExpiry })
  assert.ok(sweepExpire.expiredCount >= 1)
  assert.equal(sweepExpire.expiryDayRemindersSent, 1)

  // Repeat sweep -> zero duplicate expiry notifications
  const sweepExpireRepeat = await runJobExpirySweep({ now: new Date(expiryMs + 120 * 1000) })
  assert.equal(sweepExpireRepeat.expiryDayRemindersSent, 0)

  // 7. Expired job disappears from active listings & public direct link returns 410 Expired
  const publicAfterExpiry = await (await fetch(`${baseUrl}/api/jobs?q=Backend+Engineer+Expiry+Test`)).json()
  assert.equal(publicAfterExpiry.some((j) => j.id === activeJob.id), false)

  const mainGetAllAfter = await (await fetch(`${baseUrl}/job/getalljobs`)).json()
  assert.equal(mainGetAllAfter.jobs.some((j) => j.id === activeJob.id), false)

  const directPublic = await fetch(`${baseUrl}/api/jobs/${activeJob.id}`, {
    headers: { Authorization: SEEKER_TOKEN }
  })
  assert.equal(directPublic.status, 410)
  const directErr = await directPublic.json()
  assert.equal(directErr.details?.expired, true)

  // Candidate cannot apply to expired job
  const applyAfterExpiry = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: activeJob.id, resume: 'Late_Apply.pdf' })
  })
  assert.equal(applyAfterExpiry.status, 400)

  // Historical application remains preserved in candidate dashboard
  const seekerApps = await (await fetch(`${baseUrl}/api/applications`, {
    headers: { Authorization: SEEKER_TOKEN }
  })).json()
  assert.ok(seekerApps.some((a) => a.id === historicalApp.id))

  // 8. Recruiter sees expired job in scoped list & renews it for 45 days
  const scopedJobs = await (await fetch(`${baseUrl}/api/jobs?scope=recruiter`, {
    headers: { Authorization: RECRUITER_TOKEN }
  })).json()
  assert.ok(scopedJobs.some((j) => j.id === activeJob.id && j.status === 'Expired'))

  const renewRes = await fetch(`${baseUrl}/api/jobs/${activeJob.id}/renew`, {
    method: 'POST',
    headers: { Authorization: RECRUITER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiryDurationDays: 45, notes: 'Q1 extension' })
  })
  assert.equal(renewRes.status, 200)
  const renewed = (await renewRes.json()).job
  assert.equal(renewed.status, 'Active')
  assert.equal(renewed.expiryDurationDays, 45)
  assert.equal(renewed.renewalCount, 1)
  assert.equal(renewed.renewalHistory.length, 1)
  assert.equal(renewed.renewalHistory[0].notes, 'Q1 extension')

  // Public listing shows renewed job again
  const publicAfterRenew = await (await fetch(`${baseUrl}/api/jobs?q=Backend+Engineer+Expiry+Test`)).json()
  assert.ok(publicAfterRenew.some((j) => j.id === activeJob.id))

  // 9. Admin dashboard & scheduler sweep endpoint reflect renewal & expiry telemetry
  const adminDash = await (await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Authorization: ADMIN_TOKEN }
  })).json()
  assert.ok(adminDash.data.totalRenewals >= 1)

  const manualSweep = await fetch(`${baseUrl}/api/admin/jobs/run-expiry-sweep`, {
    method: 'POST',
    headers: { Authorization: ADMIN_TOKEN }
  })
  assert.equal(manualSweep.status, 200)
})

test('Application API independently blocks stale Active job past UTC expiry even before scheduler runs', async () => {
  const pastIso = new Date(Date.now() - 3600 * 1000).toISOString()
  const staleRes = await fetch(`${baseUrl}/api/jobs`, {
    method: 'POST',
    headers: { Authorization: SUPER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Stale Unswept Role',
      company: 'Orbit Systems',
      expiryDurationDays: 30,
      expiryDate: pastIso
    })
  })
  assert.equal(staleRes.status, 201)
  const staleJob = await staleRes.json()

  // Application fails independently before any sweep runs
  const lateApply = await fetch(`${baseUrl}/api/applications`, {
    method: 'POST',
    headers: { Authorization: SEEKER_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId: staleJob.id, resume: 'Late.pdf' })
  })
  assert.equal(lateApply.status, 400)
})

test('Scheduler handles transient failures cleanly without leaving lock stuck', async () => {
  await assert.rejects(
    runJobExpirySweep({
      jobLoader: async () => {
        throw new Error('Simulated DB connection drop')
      }
    }),
    /Simulated DB connection drop/
  )
  const statusAfterFailure = getSchedulerStatus()
  assert.equal(statusAfterFailure.isRunning, false)
  assert.equal(statusAfterFailure.lastError, 'Simulated DB connection drop')

  // Subsequent sweep recovers cleanly
  const recovered = await runJobExpirySweep()
  assert.equal(getSchedulerStatus().isRunning, false)
  assert.equal(getSchedulerStatus().lastError, null)
  assert.ok(recovered.scanned >= 1)
})
