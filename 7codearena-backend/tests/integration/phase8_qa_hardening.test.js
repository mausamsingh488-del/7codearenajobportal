import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.ALLOW_MOCK_AUTH = 'true'
process.env.ALLOW_DEMO_DATA = 'false'

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), '7ca-phase8-'))
const dbPath = path.join(tmpDir, 'db.json')
fs.writeFileSync(
  dbPath,
  JSON.stringify({
    users: [{ uid: 'u-p8', email: 'qa@7ca.io', name: 'QA User', role: 'user', status: 'approved' }],
    jobs: [],
    applications: [],
    interviews: [],
    messages: [],
    notifications: [],
    tickets: [],
    settings: {}
  })
)
process.env.DB_JSON_PATH = dbPath

import express from 'express'
const { createApp } = await import('../../app.js')
const { getSessionCookieOptions, validateProductionEnvReport, validateStartupConfig } = await import('../../config/env.js')
const { createPerIpLimiter } = await import('../../middlewares/rateLimiter.js')
const { runPhase8IndexMigration } = await import('../../scripts/migrate-phase8-indexes.js')

const app = createApp()
let server
let baseUrl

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
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  }
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test('Phase 8 Security & Ops: GET /health exposes zero secrets, sets Helmet headers, enforces rate limits & cookie flags', async () => {
  const healthRes = await fetch(`${baseUrl}/health`)
  assert.equal(healthRes.status, 200)
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff')
  const healthBody = await healthRes.json()
  assert.equal(healthBody.ok, true)
  assert.equal(healthBody.status, 'online')
  assert.ok(healthBody.providers)

  const rawText = JSON.stringify(healthBody)
  assert.ok(!rawText.includes('MONGODB_URI'))
  assert.ok(!rawText.includes('PRIVATE_KEY'))
  assert.ok(!rawText.includes('PII_ENCRYPTION_KEY'))

  // Production cookie flags
  const prodCookie = getSessionCookieOptions(true)
  assert.equal(prodCookie.httpOnly, true)
  assert.equal(prodCookie.secure, true)
  assert.equal(prodCookie.sameSite, 'none')

  // Startup & production env validation guards
  assert.throws(
    () => validateStartupConfig({ NODE_ENV: 'production', ALLOW_MOCK_AUTH: 'false', ALLOW_DEMO_DATA: 'true', PII_ENCRYPTION_KEY: 'secret-32-chars' }),
    /ALLOW_DEMO_DATA=true/
  )
  const report = validateProductionEnvReport({
    ALLOW_MOCK_AUTH: 'false',
    ALLOW_DEMO_DATA: 'false',
    PII_ENCRYPTION_KEY: 'secret-32-chars',
    MONGODB_URI: 'mongodb+srv://cluster.example.net/db',
    JWT_SECRET_KEY: 'jwt-secret',
    CLIENT_URL: 'https://7codearena.com'
  })
  assert.equal(report.ready, true)
  assert.equal(report.missingRequired.length, 0)

  // Ticket & Message rate-limit headers active
  const token = 'mock-token:u-p8:qa@7ca.io:user'
  const tickRes = await fetch(`${baseUrl}/api/tickets`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'QA Rate Header Check', category: 'General', desc: 'Testing rate headers cleanly' })
  })
  assert.equal(tickRes.status, 201)
  assert.ok(Number(tickRes.headers.get('ratelimit-limit')) > 0)

  const msgRes = await fetch(`${baseUrl}/api/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ candidateId: 1, text: 'Rate limit header check' })
  })
  assert.equal(msgRes.status, 201)
  assert.ok(Number(msgRes.headers.get('ratelimit-limit')) > 0)

  // Rate limiter factory enforces 429 on threshold exceeded
  const testApp = express()
  testApp.get('/__test-rl', createPerIpLimiter({ windowMs: 60000, max: 2, message: 'Rate limited' }), (_req, res) => res.json({ ok: true }))
  await new Promise((resolve, reject) => {
    const s = testApp.listen(0, '127.0.0.1', async () => {
      try {
        const p = s.address().port
        const r1 = await fetch(`http://127.0.0.1:${p}/__test-rl`, { headers: { Connection: 'close' } })
        const r2 = await fetch(`http://127.0.0.1:${p}/__test-rl`, { headers: { Connection: 'close' } })
        const r3 = await fetch(`http://127.0.0.1:${p}/__test-rl`, { headers: { Connection: 'close' } })
        assert.equal(r1.status, 200)
        assert.equal(r2.status, 200)
        assert.equal(r3.status, 429)
        s.closeAllConnections?.()
        s.close(resolve)
      } catch (e) {
        s.closeAllConnections?.()
        s.close(() => reject(e))
      }
    })
  })
})

test('Phase 8 Index Migration supports --dry-run (zero writes), apply, and --rollback safely', async () => {
  const migPath = path.join(tmpDir, 'mig-p8.json')
  const before = JSON.stringify({ notifications: [{ id: 1 }] })
  fs.writeFileSync(migPath, before)

  const dry = await runPhase8IndexMigration({ dryRun: true, dbPath: migPath })
  assert.equal(dry.dryRun, true)
  assert.equal(dry.recordsDeleted, 0)
  assert.equal(fs.readFileSync(migPath, 'utf8'), before)

  const apply = await runPhase8IndexMigration({ dryRun: false, dbPath: migPath })
  assert.equal(apply.mode, 'apply')
  assert.ok(apply.syncedModels.includes('Notification'))
  assert.ok(JSON.parse(fs.readFileSync(migPath, 'utf8'))._phase8Indexes)

  const rb = await runPhase8IndexMigration({ rollback: true, dbPath: migPath })
  assert.equal(rb.mode, 'rollback')
  assert.equal(rb.recordsDeleted, 0)
  assert.equal(JSON.parse(fs.readFileSync(migPath, 'utf8'))._phase8Indexes, undefined)
})
