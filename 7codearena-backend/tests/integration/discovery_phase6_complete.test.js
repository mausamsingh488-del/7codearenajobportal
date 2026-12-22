import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../app.js'
import { clearJobViewDedupCache } from '../../services/jobService.js'
import { runPhase6IndexMigration } from '../../scripts/migrate-phase6-indexes.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_DB_JSON = path.resolve(__dirname, '../../data/db.json')
const TEMP_DB_JSON = path.resolve(__dirname, '../../data/.tmp-discovery-phase6.json')

let server
let baseUrl

function tok(uid, email, role) {
  return `Bearer mock-token:${uid}:${email}:${role}`
}

const SEEKER_TOK = tok('p6_seek_1', 'p6seeker@campus.io', 'user')

test.before(async () => {
  const seed = JSON.parse(fs.readFileSync(SOURCE_DB_JSON, 'utf8'))
  const futureDate = new Date(Date.now() + 20 * 86400000).toISOString()
  const pastDate = new Date(Date.now() - 3 * 86400000).toISOString()

  seed.users = [
    ...(seed.users || []),
    {
      uid: 'p6_seek_1',
      email: 'p6seeker@campus.io',
      name: 'Kavya Nair',
      role: 'user',
      status: 'approved',
      skills: ['React', 'TypeScript', 'Node.js']
    }
  ]

  seed.profile_p6_seek_1 = {
    ownerUid: 'p6_seek_1',
    name: 'Kavya Nair',
    email: 'p6seeker@campus.io',
    headline: 'Frontend React Engineer',
    city: 'Bengaluru',
    preferredLocations: 'Bengaluru, Remote',
    skills: ['React', 'TypeScript', 'GraphQL']
  }

  seed.companies = [
    ...(seed.companies || []),
    {
      id: 601,
      ownerUid: 'p6_rec_secret',
      name: 'Orion Quantum Systems',
      slug: 'orion-quantum-systems',
      industry: 'Cloud Infrastructure',
      size: '250-500 employees',
      about: 'Cloud-native developer infrastructure and distributed observability.',
      office: 'Bengaluru, India',
      website: 'https://orionquantum.example.com',
      verified: true,
      status: 'Verified',
      hrEmail: 'secret-hr@orionquantum.example.com',
      gstin: '29SECRETGSTIN1234',
      registrationNumber: 'CIN-SECRET-9988',
      verificationNotes: 'Internal admin notes'
    },
    {
      id: 602,
      ownerUid: 'p6_dup_1',
      name: 'Apex Duplicate Tech',
      industry: 'FinTech',
      office: 'Mumbai',
      verified: true,
      status: 'Verified'
    },
    {
      id: 603,
      ownerUid: 'p6_dup_2',
      name: 'Apex Duplicate Tech',
      industry: 'EdTech',
      office: 'Pune',
      verified: true,
      status: 'Verified'
    }
  ]

  seed.jobs = [
    ...(seed.jobs || []),
    {
      id: 6107,
      title: 'Apex FinTech Engineer',
      company: 'Apex Duplicate Tech',
      companyId: 602,
      createdBy: 'p6_dup_1',
      ownerUid: 'p6_dup_1',
      category: 'Engineering',
      loc: 'Mumbai',
      mode: 'Remote',
      type: 'Full-time',
      pay: '₹12 LPA',
      skills: ['Node.js'],
      status: 'Active',
      approvalStatus: 'Approved',
      isActive: true,
      verified: true,
      expiryDate: futureDate
    },
    {
      id: 6108,
      title: 'Apex EdTech Designer',
      company: 'Apex Duplicate Tech',
      companyId: 603,
      createdBy: 'p6_dup_2',
      ownerUid: 'p6_dup_2',
      category: 'Design',
      loc: 'Pune',
      mode: 'Hybrid',
      type: 'Full-time',
      pay: '₹10 LPA',
      skills: ['Figma'],
      status: 'Active',
      approvalStatus: 'Approved',
      isActive: true,
      verified: true,
      expiryDate: futureDate
    },
    {
      id: 6101,
      title: 'Senior React Platform Engineer',
      company: 'Orion Quantum Systems',
      companyId: 601,
      createdBy: 'p6_rec_secret',
      ownerUid: 'p6_rec_secret',
      category: 'Engineering',
      loc: 'Bengaluru',
      location: 'Bengaluru',
      mode: 'Hybrid',
      workMode: 'Hybrid',
      type: 'Full-time',
      employmentType: 'Full-time',
      expLevel: '1–3 yrs',
      experienceLevel: '1–3 yrs',
      pay: '₹18–24 LPA',
      salaryMin: 1800000,
      salaryMax: 2400000,
      skills: ['React', 'TypeScript', 'GraphQL'],
      postedHours: 4,
      status: 'Active',
      approvalStatus: 'Approved',
      isActive: true,
      verified: true,
      match: 80,
      expiryDate: futureDate,
      desc: 'Build scalable React dashboards and design systems.',
      rejectionReason: 'internal_none',
      adminNotes: 'private_audit_note'
    },
    {
      id: 6102,
      title: 'Backend Go Infrastructure Developer',
      company: 'Orion Quantum Systems',
      companyId: 601,
      createdBy: 'p6_rec_secret',
      ownerUid: 'p6_rec_secret',
      category: 'Engineering',
      loc: 'Remote',
      location: 'Remote',
      mode: 'Remote',
      workMode: 'Remote',
      type: 'Full-time',
      employmentType: 'Full-time',
      expLevel: '1–3 yrs',
      skills: ['Go', 'Kubernetes', 'React'],
      postedHours: 2,
      status: 'Active',
      approvalStatus: 'Approved',
      isActive: true,
      verified: true,
      match: 95,
      expiryDate: futureDate,
      desc: 'Microservices backend with occasional React internal tools.'
    },
    {
      id: 6103,
      title: 'Secret Draft Stealth Architect',
      company: 'Orion Quantum Systems',
      createdBy: 'p6_rec_secret',
      category: 'Engineering',
      loc: 'Bengaluru',
      mode: 'Remote',
      type: 'Full-time',
      skills: ['React'],
      status: 'Draft',
      approvalStatus: 'Approved',
      isActive: false,
      expiryDate: futureDate
    },
    {
      id: 6104,
      title: 'Pending Moderation Role',
      company: 'Orion Quantum Systems',
      createdBy: 'p6_rec_secret',
      category: 'Engineering',
      loc: 'Bengaluru',
      mode: 'Remote',
      type: 'Full-time',
      skills: ['React'],
      status: 'Pending',
      approvalStatus: 'Pending',
      isActive: true,
      expiryDate: futureDate
    },
    {
      id: 6105,
      title: 'Rejected Confidential Role',
      company: 'Orion Quantum Systems',
      createdBy: 'p6_rec_secret',
      category: 'Engineering',
      loc: 'Bengaluru',
      mode: 'Remote',
      type: 'Full-time',
      skills: ['React'],
      status: 'Rejected',
      approvalStatus: 'Rejected',
      isActive: false,
      expiryDate: futureDate
    },
    {
      id: 6106,
      title: 'Expired React Opening',
      company: 'Orion Quantum Systems',
      createdBy: 'p6_rec_secret',
      category: 'Engineering',
      loc: 'Bengaluru',
      mode: 'Remote',
      type: 'Full-time',
      skills: ['React'],
      status: 'Active',
      approvalStatus: 'Approved',
      isActive: true,
      expiryDate: pastDate
    }
  ]

  seed.companyReviews = [
    ...(seed.companyReviews || []),
    {
      id: 6201,
      company: 'Orion Quantum Systems',
      role: 'React Engineer',
      rating: 4.8,
      reviewerName: 'Arjun P.',
      pros: 'Clean architecture and mentorship',
      cons: 'Fast release cadence',
      interviewDifficulty: 'Moderate',
      interviewExperience: 'Live TypeScript & React architecture interview.',
      offerStatus: 'Accepted Offer'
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

test('1. Public keyword search works logged-out, ranks title relevance first, excludes non-public/expired jobs, and strips private fields', async () => {
  const res = await fetch(`${baseUrl}/api/jobs?q=React&company=Orion&sort=relevance&page=1&limit=10`)
  assert.equal(res.status, 200)
  assert.ok(res.headers.get('x-total-count'))

  const body = await res.json()
  assert.equal(body.jobs.length, 2)
  // Senior React Platform Engineer (title match) ranks above Backend Go (only skill match) despite lower base match
  assert.equal(body.jobs[0].id, 6101)
  assert.equal(body.jobs[1].id, 6102)

  const titles = body.jobs.map((j) => j.title)
  assert.ok(!titles.includes('Secret Draft Stealth Architect'))
  assert.ok(!titles.includes('Pending Moderation Role'))
  assert.ok(!titles.includes('Rejected Confidential Role'))
  assert.ok(!titles.includes('Expired React Opening'))

  // Ensure private internal moderation/owner fields never leak on public endpoint
  assert.equal(body.jobs[0].createdBy, undefined)
  assert.equal(body.jobs[0].ownerUid, undefined)
  assert.equal(body.jobs[0].adminNotes, undefined)
  assert.equal(body.jobs[0].rejectionReason, undefined)
  assert.equal(body.jobs[0].expiryRemindersSent, undefined)
  assert.equal(body.jobs[0].companySlug, 'orion-quantum-systems')
})

test('2. Multi-facet server filters, salary/newest sorting, and shared pagination cap (limit <= 100) work properly', async () => {
  // Filter by location, mode, experience, minSalary
  const fRes = await fetch(
    `${baseUrl}/api/jobs?location=Bengaluru&mode=Hybrid&exp=1%E2%80%933%20yrs&minSalary=1500000&sort=salary_high&page=1&limit=500`
  )
  assert.equal(fRes.status, 200)
  const fJson = await fRes.json()
  assert.ok(fJson.pagination.limit <= 100)
  assert.ok(fJson.jobs.some((j) => j.id === 6101))
  assert.ok(!fJson.jobs.some((j) => j.id === 6102))

  // Verify newest sorting puts id 6102 (postedHours: 2) before 6101 (postedHours: 4)
  const sortRes = await fetch(`${baseUrl}/api/jobs?company=Orion&sort=newest&page=1&limit=10`)
  const sortJson = await sortRes.json()
  assert.equal(sortJson.jobs[0].id, 6102)
  assert.equal(sortJson.jobs[1].id, 6101)

  // Verify logged-out /job/search also works publicly
  const legacyPublic = await fetch(`${baseUrl}/job/search?q=React&company=Orion`)
  assert.equal(legacyPublic.status, 200)
  const legacyJson = await legacyPublic.json()
  assert.equal(legacyJson.jobs[0].id, 6101)
})

test('3. Job detail & similar jobs enforce public visibility, return 410 for expired/draft, and strip non-public records', async () => {
  const detRes = await fetch(`${baseUrl}/api/jobs/6101`)
  assert.equal(detRes.status, 200)
  const detJson = await detRes.json()
  assert.equal(detJson.id, 6101)
  assert.equal(detJson.createdBy, undefined)

  // Draft and Expired direct accesses return 410 cleanly without leaking full descriptions
  const draftRes = await fetch(`${baseUrl}/api/jobs/6103`)
  assert.equal(draftRes.status, 410)
  const expRes = await fetch(`${baseUrl}/api/jobs/6106`)
  assert.equal(expRes.status, 410)

  // Similar jobs only return active, approved, non-expired public jobs
  const simRes = await fetch(`${baseUrl}/api/jobs/6101/similar`)
  assert.equal(simRes.status, 200)
  const simBody = await simRes.json()
  const simList = Array.isArray(simBody) ? simBody : simBody.jobs
  assert.ok(Array.isArray(simList))
  const simIds = simList.map((j) => j.id)
  assert.ok(!simIds.includes(6101))
  assert.ok(!simIds.includes(6103))
  assert.ok(!simIds.includes(6104))
  assert.ok(!simIds.includes(6105))
  assert.ok(!simIds.includes(6106))
})

test('4. Deterministic rule-based recommendations match seeker profile skills and explain why', async () => {
  const unauthRec = await fetch(`${baseUrl}/api/jobs/recommended`)
  assert.equal(unauthRec.status, 401)

  const recRes = await fetch(`${baseUrl}/api/jobs/recommended`, {
    headers: { Authorization: SEEKER_TOK }
  })
  assert.equal(recRes.status, 200)
  const recJson = await recRes.json()
  assert.ok(recJson.success)
  assert.ok(Array.isArray(recJson.jobs) && recJson.jobs.length > 0)

  const top = recJson.jobs.find((j) => j.id === 6101)
  assert.ok(top)
  assert.ok(top.matchScore >= 85)
  assert.ok(top.matchedSkills.includes('React'))
  assert.ok(top.matchedSkills.includes('TypeScript'))
  assert.match(top.matchReason, /Matches your/i)
  assert.equal(top.createdBy, undefined)
})

test('5. Public company directory and company profile page expose active jobs & reviews without leaking private HR/KYC fields', async () => {
  const listRes = await fetch(`${baseUrl}/api/companies?q=Orion&verified=true&page=1&limit=10`)
  assert.equal(listRes.status, 200)
  const listJson = await listRes.json()
  assert.equal(listJson.companies.length, 1)
  assert.equal(listJson.companies[0].slug, 'orion-quantum-systems')
  assert.equal(listJson.companies[0].activeJobsCount, 2)
  assert.equal(listJson.companies[0].hrEmail, undefined)
  assert.equal(listJson.companies[0].gstin, undefined)
  assert.equal(listJson.companies[0].registrationNumber, undefined)

  const detRes = await fetch(`${baseUrl}/api/companies/orion-quantum-systems`)
  assert.equal(detRes.status, 200)
  const detJson = await detRes.json()
  assert.equal(detJson.company.name, 'Orion Quantum Systems')
  assert.equal(detJson.activeJobs.length, 2)
  assert.equal(detJson.reviews.length, 1)
  assert.equal(detJson.stats.avgRating, 4.8)
  assert.equal(detJson.company.hrEmail, undefined)

  const missingRes = await fetch(`${baseUrl}/api/companies/does-not-exist-xyz`)
  assert.equal(missingRes.status, 404)
})

test('6. Phase 6 index & search-field migration supports dry-run, apply, and clean rollback without deleting records', async () => {
  const dry = await runPhase6IndexMigration({ dryRun: true, dbPath: TEMP_DB_JSON })
  assert.equal(dry.success, true)
  assert.equal(dry.dryRun, true)

  const apply = await runPhase6IndexMigration({ dryRun: false, dbPath: TEMP_DB_JSON })
  assert.equal(apply.success, true)
  assert.equal(apply.mode, 'apply')

  const afterApplyDb = JSON.parse(fs.readFileSync(TEMP_DB_JSON, 'utf8'))
  const j6102 = afterApplyDb.jobs.find((j) => j.id === 6102)
  assert.equal(j6102.companySlug, 'orion-quantum-systems')

  const rollback = await runPhase6IndexMigration({ dryRun: false, rollback: true, dbPath: TEMP_DB_JSON })
  assert.equal(rollback.success, true)
  assert.equal(rollback.mode, 'rollback')

  const afterRollbackDb = JSON.parse(fs.readFileSync(TEMP_DB_JSON, 'utf8'))
  assert.equal(afterRollbackDb.jobs.length, afterApplyDb.jobs.length)
})

test('7. Public discovery endpoints enforce per-IP rate limiting and deduplicate repeat views per visitor/IP', async () => {
  clearJobViewDedupCache()
  const ipHeadersA = { 'X-Forwarded-For': '203.0.113.10' }
  const ipHeadersB = { 'X-Forwarded-For': '203.0.113.20' }

  // 1st view from IP A increments views by +1
  const v1 = await fetch(`${baseUrl}/api/jobs/6101`, { headers: ipHeadersA })
  assert.equal(v1.status, 200)
  assert.ok(v1.headers.get('ratelimit-limit'))
  const j1 = await v1.json()
  const viewsAfterFirst = j1.views

  // Repeat hits from same IP A (on both /api/jobs/:id and /job/details/:id) do NOT inflate view count
  const v2 = await fetch(`${baseUrl}/api/jobs/6101`, { headers: ipHeadersA })
  const j2 = await v2.json()
  assert.equal(j2.views, viewsAfterFirst)

  const v3 = await fetch(`${baseUrl}/job/details/6101`, { headers: ipHeadersA })
  const j3 = await v3.json()
  assert.equal(j3.views, viewsAfterFirst)

  // View from distinct IP B increments views by +1
  const v4 = await fetch(`${baseUrl}/api/jobs/6101`, { headers: ipHeadersB })
  const j4 = await v4.json()
  assert.equal(j4.views, viewsAfterFirst + 1)

  // Rate limit header present across all public discovery endpoints
  for (const ep of ['/api/jobs', '/job/search?q=React', '/api/jobs/6101/similar', '/api/companies']) {
    const r = await fetch(`${baseUrl}${ep}`, { headers: ipHeadersB })
    assert.equal(r.status, 200)
    assert.ok(r.headers.get('ratelimit-limit'), `Missing RateLimit-Limit on ${ep}`)
  }

  // Verify 429 enforcement on burst over limit using isolated app with PUBLIC_DISCOVERY_RATE_LIMIT=3
  const prevLimit = process.env.PUBLIC_DISCOVERY_RATE_LIMIT
  process.env.PUBLIC_DISCOVERY_RATE_LIMIT = '3'
  const burstApp = createApp()
  let burstServer
  try {
    await new Promise((resolve) => {
      burstServer = burstApp.listen(0, resolve)
    })
    const burstUrl = `http://127.0.0.1:${burstServer.address().port}`
    const botHeaders = { 'X-Forwarded-For': '198.51.100.77' }
    assert.equal((await fetch(`${burstUrl}/api/jobs`, { headers: botHeaders })).status, 200)
    assert.equal((await fetch(`${burstUrl}/job/search?q=React`, { headers: botHeaders })).status, 200)
    assert.equal((await fetch(`${burstUrl}/api/companies`, { headers: botHeaders })).status, 200)
    const blocked = await fetch(`${burstUrl}/api/jobs/6101/similar`, { headers: botHeaders })
    assert.equal(blocked.status, 429)
    const blockedJson = await blocked.json()
    assert.equal(blockedJson.success, false)
  } finally {
    if (prevLimit !== undefined) process.env.PUBLIC_DISCOVERY_RATE_LIMIT = prevLimit
    else delete process.env.PUBLIC_DISCOVERY_RATE_LIMIT
    if (burstServer) await new Promise((resolve) => burstServer.close(resolve))
  }
})

test('8. Duplicate company names receive unique disambiguated slugs serving distinct jobs', async () => {
  const listRes = await fetch(`${baseUrl}/api/companies?q=Apex%20Duplicate&page=1&limit=10`)
  assert.equal(listRes.status, 200)
  const listJson = await listRes.json()
  assert.equal(listJson.companies.length, 2)

  const slugs = listJson.companies.map((c) => c.slug)
  assert.equal(new Set(slugs).size, 2, `Expected unique slugs, got ${JSON.stringify(slugs)}`)
  assert.ok(slugs.includes('apex-duplicate-tech'))
  assert.ok(slugs.includes('apex-duplicate-tech-2'))

  const d1 = await (await fetch(`${baseUrl}/api/companies/apex-duplicate-tech`)).json()
  const d2 = await (await fetch(`${baseUrl}/api/companies/apex-duplicate-tech-2`)).json()
  assert.notEqual(d1.activeJobs[0].id, d2.activeJobs[0].id)
  assert.equal(d1.company.industry, 'FinTech')
  assert.equal(d2.company.industry, 'EdTech')
})

test('9. No write operation is reachable without authentication on any optionalAuth or public discovery route', async () => {
  const writeChecks = [
    ['POST', '/api/jobs'],
    ['PUT', '/api/jobs/6101'],
    ['PATCH', '/api/jobs/6101/status'],
    ['DELETE', '/api/jobs/6101'],
    ['POST', '/job/create'],
    ['POST', '/job/save/6101'],
    ['DELETE', '/job/unsave/6101'],
    ['POST', '/api/faqs'],
    ['PATCH', '/api/faqs/1'],
    ['DELETE', '/api/faqs/1'],
    ['POST', '/api/companies'],
    ['PUT', '/api/company'],
    ['POST', '/job/application/apply']
  ]
  for (const [method, endpoint] of writeChecks) {
    const r = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method !== 'DELETE' ? JSON.stringify({ title: 'Unauthorized Probe' }) : undefined
    })
    assert.ok([401, 403, 404, 405].includes(r.status), `Expected blocked status for ${method} ${endpoint}, got ${r.status}`)
  }
})

test('Find Jobs filter metadata merges complete defaults when stored jobFilters is empty and normalizes mode/exp filters', async () => {
  const before = fs.readFileSync(TEMP_DB_JSON, 'utf8')
  try {
    const parsed = JSON.parse(before)
    parsed.jobFilters = { workModes: [], categories: ['Security'] }
    parsed.jobs = [
      ...(parsed.jobs || []),
      {
        id: 6109,
        title: 'Graduate Cloud Support Engineer',
        company: 'Orion Quantum Systems',
        companyId: 601,
        createdBy: 'p6_rec_secret',
        ownerUid: 'p6_rec_secret',
        category: 'Engineering',
        loc: 'Bengaluru',
        location: 'Bengaluru',
        mode: 'Onsite',
        workMode: 'On-site',
        type: 'Full-time',
        employmentType: 'Full-time',
        expLevel: 'Fresher',
        skills: ['Linux', 'SQL'],
        postedHours: 1,
        status: 'Active',
        approvalStatus: 'Approved',
        isActive: true,
        verified: true,
        expiryDate: new Date(Date.now() + 10 * 86400000).toISOString(),
        desc: 'Entry-level cloud engineering role.'
      }
    ]
    fs.writeFileSync(TEMP_DB_JSON, JSON.stringify(parsed, null, 2))

    for (const endpoint of ['/api/jobs/filters', '/api/jobs/metadata']) {
      const res = await fetch(`${baseUrl}${endpoint}`)
      assert.equal(res.status, 200)
      const data = await res.json()
      assert.deepEqual(data.workModes, ['Remote', 'Hybrid', 'On-site'])
      assert.deepEqual(data.jobTypes, ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance'])
      assert.deepEqual(data.expLevels, ['Fresher/Entry', '1-3 years', '3-5 years', '5+ years'])
      assert.deepEqual(data.categories, ['Security'])
      assert.ok(Array.isArray(data.popularCities) && data.popularCities.length > 0)
      assert.ok(Array.isArray(data.popularSkills) && data.popularSkills.length > 0)
      assert.ok(Array.isArray(data.educationOptions) && data.educationOptions.length > 0)
      assert.ok(Array.isArray(data.companyTypes) && data.companyTypes.length > 0)
      assert.ok(Array.isArray(data.industries) && data.industries.length > 0)
    }

    const expRemoteRes = await fetch(`${baseUrl}/api/jobs?exp=${encodeURIComponent('1-3 years')}&mode=Remote&page=1`)
    assert.equal(expRemoteRes.status, 200)
    const expRemoteBody = await expRemoteRes.json()
    assert.ok(expRemoteBody.jobs.some((j) => Number(j.id) === 6102), 'Expected 1-3 years + Remote filter to match 1–3 yrs Remote job')

    const fresherOnsiteRes = await fetch(`${baseUrl}/api/jobs?exp=${encodeURIComponent('Fresher/Entry')}&mode=${encodeURIComponent('On-site')}&page=1`)
    assert.equal(fresherOnsiteRes.status, 200)
    const fresherOnsiteBody = await fresherOnsiteRes.json()
    assert.ok(fresherOnsiteBody.jobs.some((j) => Number(j.id) === 6109), 'Expected Fresher/Entry + On-site filter to match Fresher Onsite job')
  } finally {
    fs.writeFileSync(TEMP_DB_JSON, before)
  }
})
