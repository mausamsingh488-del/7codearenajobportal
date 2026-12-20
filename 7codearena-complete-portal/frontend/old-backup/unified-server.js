import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from './backend/db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const API_PORT = process.env.API_PORT || 5000
const SEEKER_PORT = process.env.SEEKER_PORT || 5173
const RECRUITER_PORT = process.env.RECRUITER_PORT || 5174

const JS_DIST = path.join(__dirname, 'job-seeker', 'dist')
const RP_DIST = path.join(__dirname, 'recruiter-panel', 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept')
}

function sendJson(res, statusCode, data) {
  setCors(res)
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data, null, 2))
}

function sendHtml(res, statusCode, html) {
  setCors(res)
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(html)
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', chunk => { body += chunk })
    req.on('end', () => {
      if (!body) return resolve({})
      try { resolve(JSON.parse(body)) } catch { resolve({}) }
    })
  })
}

// Static File Server with SPA Fallback
function serveStatic(req, res, distDir) {
  const parsed = new URL(req.url, `http://${req.headers.host}`)
  let pathname = parsed.pathname

  if (pathname.startsWith('/api')) {
    // Proxy API call to API server
    proxyRequest(req, res, API_PORT)
    return
  }

  let filePath = path.join(distDir, pathname === '/' ? 'index.html' : pathname)

  // Security check: ensure within distDir
  if (!filePath.startsWith(distDir)) {
    res.statusCode = 403
    res.end('Forbidden')
    return
  }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase()
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
      fs.createReadStream(filePath).pipe(res)
    } else {
      // SPA Fallback: serve index.html for non-asset routes
      const indexPath = path.join(distDir, 'index.html')
      fs.stat(indexPath, (err2, stats2) => {
        if (!err2 && stats2.isFile()) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          fs.createReadStream(indexPath).pipe(res)
        } else {
          res.statusCode = 404
          res.end('Static dist/index.html not found. Please build frontends first.')
        }
      })
    }
  })
}

function proxyRequest(req, res, targetPort) {
  const options = {
    hostname: '127.0.0.1',
    port: targetPort,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `localhost:${targetPort}` }
  }

  const pReq = http.request(options, (pRes) => {
    setCors(res)
    res.writeHead(pRes.statusCode, pRes.headers)
    pRes.pipe(res)
  })

  pReq.on('error', (err) => {
    sendJson(res, 502, { error: 'API Gateway Proxy Error', details: err.message })
  })

  req.pipe(pReq)
}

// ==========================================
// CENTRAL PORTAL HTML
// ==========================================
function getPortalHtml() {
  const data = db.get()
  const activeJobs = (data.jobs || []).filter(j => j.status === 'Active').length
  const totalApps = (data.applications || []).length
  const totalCands = (data.candidates || []).length

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>7CodeArena Platform · Central Command Hub</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f293d;
      --accent-blue: #3b82f6;
      --accent-purple: #8b5cf6;
      --accent-green: #10b981;
      --text: #f3f4f6;
      --text-muted: #9ca3af;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      padding: 24px 32px;
      border-bottom: 1px solid var(--card-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(17, 24, 39, 0.8);
      backdrop-filter: blur(12px);
    }
    .logo-area { display: flex; align-items: center; gap: 14px; }
    .logo-icon {
      width: 42px; height: 42px;
      background: linear-gradient(135deg, #2563eb, #7c3aed);
      border-radius: 10px;
      display: grid; place-items: center;
      font-weight: 800; font-size: 20px; color: #fff;
      box-shadow: 0 4px 14px rgba(37, 99, 235, 0.4);
    }
    .logo-title h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
    .logo-title p { font-size: 13px; color: var(--text-muted); }
    .status-badge {
      display: inline-flex; align-items: center; gap: 8px;
      background: rgba(16, 185, 129, 0.12);
      color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3);
      padding: 6px 14px; border-radius: 9999px;
      font-size: 13px; font-weight: 600;
    }
    .status-dot {
      width: 8px; height: 8px; background: #10b981;
      border-radius: 50%; box-shadow: 0 0 10px #10b981;
    }
    main {
      flex: 1; max-width: 1200px; width: 100%; margin: 0 auto;
      padding: 40px 24px; display: flex; flex-direction: column; gap: 32px;
    }
    .hero {
      text-align: center; max-width: 720px; margin: 0 auto;
    }
    .hero h2 {
      font-size: 34px; font-weight: 800; letter-spacing: -0.03em;
      margin-bottom: 12px;
      background: linear-gradient(135deg, #ffffff 40%, #94a3b8);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .hero p { font-size: 16px; color: var(--text-muted); line-height: 1.6; }
    
    .portals-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 24px;
    }
    .portal-card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 18px;
      padding: 28px;
      display: flex; flex-direction: column;
      position: relative; overflow: hidden;
      transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
    }
    .portal-card:hover {
      transform: translateY(-4px);
      border-color: #3b82f6;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
    }
    .portal-card.recruiter:hover {
      border-color: #8b5cf6;
    }
    .portal-card::before {
      content: ""; position: absolute; top: 0; left: 0; right: 0; height: 4px;
      background: linear-gradient(90deg, #3b82f6, #60a5fa);
    }
    .portal-card.recruiter::before {
      background: linear-gradient(90deg, #8b5cf6, #c084fc);
    }
    .portal-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .portal-tag {
      font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
      padding: 4px 10px; border-radius: 6px;
      background: rgba(59, 130, 246, 0.15); color: #60a5fa;
    }
    .portal-card.recruiter .portal-tag {
      background: rgba(139, 92, 246, 0.15); color: #c084fc;
    }
    .port-num { font-family: 'JetBrains Mono', monospace; font-size: 13px; color: var(--text-muted); }
    .portal-card h3 { font-size: 22px; font-weight: 700; margin-bottom: 8px; }
    .portal-card p { font-size: 14px; color: var(--text-muted); line-height: 1.5; margin-bottom: 24px; flex: 1; }
    .features-list { list-style: none; margin-bottom: 24px; display: flex; flex-direction: column; gap: 8px; }
    .features-list li {
      font-size: 13px; color: #cbd5e1; display: flex; align-items: center; gap: 8px;
    }
    .features-list li::before {
      content: "✔"; color: #10b981; font-weight: bold; font-size: 12px;
    }
    .btn-launch {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: #2563eb; color: #fff; text-decoration: none;
      padding: 13px 20px; border-radius: 10px;
      font-weight: 600; font-size: 15px;
      transition: background 0.15s;
    }
    .btn-launch:hover { background: #1d4ed8; }
    .portal-card.recruiter .btn-launch {
      background: #7c3aed;
    }
    .portal-card.recruiter .btn-launch:hover {
      background: #6d28d9;
    }

    .stats-row {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
    }
    .stat-card {
      background: var(--card-bg); border: 1px solid var(--card-border);
      border-radius: 12px; padding: 20px;
    }
    .stat-val { font-size: 28px; font-weight: 800; color: #fff; }
    .stat-lbl { font-size: 13px; color: var(--text-muted); margin-top: 4px; }

    .api-preview {
      background: var(--card-bg); border: 1px solid var(--card-border);
      border-radius: 16px; padding: 24px;
    }
    .api-preview-header {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;
    }
    .api-preview-header h3 { font-size: 18px; font-weight: 700; }
    .endpoints-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 10px;
    }
    .ep-link {
      background: #0d121f; border: 1px solid #1e293b;
      padding: 10px 14px; border-radius: 8px;
      text-decoration: none; color: #94a3b8; font-size: 13px;
      font-family: 'JetBrains Mono', monospace;
      display: flex; align-items: center; justify-content: space-between;
      transition: all 0.15s;
    }
    .ep-link:hover {
      border-color: #38bdf8; color: #38bdf8; background: #131b2e;
    }
    .ep-method {
      font-size: 11px; font-weight: 700; padding: 2px 6px; border-radius: 4px;
      background: #1e293b; color: #38bdf8;
    }
  </style>
</head>
<body>
  <header>
    <div class="logo-area">
      <div class="logo-icon">7</div>
      <div class="logo-title">
        <h1>7CodeArena Full-Stack Platform</h1>
        <p>Unified Portal & High-Performance Microservices</p>
      </div>
    </div>
    <div class="status-badge">
      <div class="status-dot"></div>
      Backend Online · Port ${API_PORT}
    </div>
  </header>

  <main>
    <section class="hero">
      <h2>Complete Recruitment & Candidate Ecosystem</h2>
      <p>Job Seeker and Recruiter portals synchronized in real time with an atomic REST API and persistence layer.</p>
    </section>

    <section class="stats-row">
      <div class="stat-card">
        <div class="stat-val">${activeJobs}</div>
        <div class="stat-lbl">Active Job Postings</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${totalApps}</div>
        <div class="stat-lbl">Total Applications</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${totalCands}</div>
        <div class="stat-lbl">Active Candidates</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${(data.interviews || []).length}</div>
        <div class="stat-lbl">Scheduled Interviews</div>
      </div>
    </section>

    <section class="portals-grid">
      <!-- Job Seeker Card -->
      <article class="portal-card seeker">
        <div class="portal-header">
          <span class="portal-tag">Candidate Experience</span>
          <span class="port-num">Port ${SEEKER_PORT}</span>
        </div>
        <h3>💼 Job Seeker Panel</h3>
        <p>Candidate workspace for browsing curated roles, tracking application statuses, completing coding assessments, and direct recruiter chat.</p>
        <ul class="features-list">
          <li>Search & filter verified jobs with match scoring</li>
          <li>Real-time multi-stage application tracker</li>
          <li>Interactive coding & MCQ assessment engine</li>
          <li>Direct chat with hiring managers</li>
        </ul>
        <a href="http://localhost:${SEEKER_PORT}" target="_blank" class="btn-launch">
          Open Job Seeker Panel ➜
        </a>
      </article>

      <!-- Recruiter Card -->
      <article class="portal-card recruiter">
        <div class="portal-header">
          <span class="portal-tag">Hiring Team</span>
          <span class="port-num">Port ${RECRUITER_PORT}</span>
        </div>
        <h3>🏢 Recruiter Panel</h3>
        <p>Complete hiring suite for creating job openings, reviewing candidates, managing recruitment pipelines, and scheduling interviews.</p>
        <ul class="features-list">
          <li>Post and manage job openings in seconds</li>
          <li>Review candidate resumes & ATS match scores</li>
          <li>One-click Shortlist & Reject with candidate notifications</li>
          <li>Assessment grading & interview scheduler</li>
        </ul>
        <a href="http://localhost:${RECRUITER_PORT}" target="_blank" class="btn-launch">
          Open Recruiter Panel ➜
        </a>
      </article>
    </section>

    <!-- API Endpoints Explorer -->
    <section class="api-preview">
      <div class="api-preview-header">
        <h3>⚡ Live REST API Explorer</h3>
        <span style="font-size: 13px; color: var(--text-muted);">Atomic in-memory JSON store</span>
      </div>
      <div class="endpoints-grid">
        <a href="/api/health" target="_blank" class="ep-link"><span>/api/health</span><span class="ep-method">GET</span></a>
        <a href="/api/jobs" target="_blank" class="ep-link"><span>/api/jobs</span><span class="ep-method">GET/POST</span></a>
        <a href="/api/candidates" target="_blank" class="ep-link"><span>/api/candidates</span><span class="ep-method">GET/PUT</span></a>
        <a href="/api/applications" target="_blank" class="ep-link"><span>/api/applications</span><span class="ep-method">GET/POST</span></a>
        <a href="/api/assessments" target="_blank" class="ep-link"><span>/api/assessments</span><span class="ep-method">GET/POST</span></a>
        <a href="/api/interviews" target="_blank" class="ep-link"><span>/api/interviews</span><span class="ep-method">GET/POST</span></a>
        <a href="/api/messages" target="_blank" class="ep-link"><span>/api/messages</span><span class="ep-method">GET/POST</span></a>
        <a href="/api/profile" target="_blank" class="ep-link"><span>/api/profile</span><span class="ep-method">GET/PUT</span></a>
        <a href="/api/stats/recruiter" target="_blank" class="ep-link"><span>/api/stats/recruiter</span><span class="ep-method">GET</span></a>
        <a href="/api/stats/jobseeker" target="_blank" class="ep-link"><span>/api/stats/jobseeker</span><span class="ep-method">GET</span></a>
      </div>
    </section>
  </main>
</body>
</html>`
}

// ==========================================
// REST API HANDLER
// ==========================================
async function handleApiRequest(req, res) {
  setCors(res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost:5000'}`)
  const pathname = parsed.pathname
  const query = Object.fromEntries(parsed.searchParams.entries())
  const method = req.method
  const data = db.get()

  try {
    // Portal Hub (if explicitly requested)
    if (pathname === '/portal') {
      return sendHtml(res, 200, getPortalHtml())
    }

    // Static SPA Asset & Page Serving on Port 5000
    if (!pathname.startsWith('/api')) {
      return serveStatic(req, res, JS_DIST)
    }

    if (pathname === '/api' || pathname === '/api/' || pathname === '/api/health') {
      return sendJson(res, 200, {
        status: 'online',
        service: '7CodeArena Unified API Server',
        port: API_PORT,
        seekerUrl: `http://localhost:${SEEKER_PORT}`,
        recruiterUrl: `http://localhost:${RECRUITER_PORT}`,
        timestamp: new Date().toISOString()
      })
    }

    // JOBS API
    if (pathname === '/api/jobs' && method === 'GET') {
      let jobs = [...data.jobs]
      if (query.q) {
        const q = String(query.q).toLowerCase()
        jobs = jobs.filter(j =>
          (j.title + ' ' + j.company + ' ' + (j.skills || []).join(' ') + ' ' + (j.desc || '')).toLowerCase().includes(q)
        )
      }
      if (query.mode && query.mode !== 'All') jobs = jobs.filter(j => j.mode === query.mode)
      if (query.type && query.type !== 'All') jobs = jobs.filter(j => j.type === query.type)
      if (query.status && query.status !== 'All') jobs = jobs.filter(j => j.status === query.status)
      return sendJson(res, 200, jobs)
    }

    const jobMatch = pathname.match(/^\/api\/jobs\/(\d+)$/)
    if (jobMatch && method === 'GET') {
      const id = parseInt(jobMatch[1], 10)
      const job = data.jobs.find(j => j.id === id)
      if (!job) return sendJson(res, 404, { error: 'Job not found' })
      return sendJson(res, 200, job)
    }

    if (pathname === '/api/jobs' && method === 'POST') {
      const body = await readBody(req)
      const maxId = data.jobs.reduce((m, j) => Math.max(m, j.id || 0), 0)
      const newJob = {
        id: maxId + 1,
        title: body.title || 'Untitled Role',
        company: body.company || data.company.name || '7CodeArena Partner',
        dept: body.dept || 'Engineering',
        loc: body.location || body.loc || 'Remote',
        mode: body.mode || 'Hybrid',
        type: body.type || 'Full-time',
        exp: body.exp || '0–2 years',
        pay: body.salary || body.pay || '₹6–10 LPA',
        skills: Array.isArray(body.skills) && body.skills.length ? body.skills : ['React', 'Node.js'],
        deadline: body.deadline || '31 Dec 2026',
        status: body.status || 'Active',
        match: Math.floor(75 + Math.random() * 20),
        why: 'Matches required technical criteria',
        verified: true,
        elig: `Min CGPA ${body.cgpa || '7.0'} · Max backlogs ${body.backlogs || '0'}`,
        openings: parseInt(body.openings || '1', 10),
        cgpa: body.cgpa || '7.0',
        backlogs: body.backlogs || '0',
        apps: 0,
        desc: body.desc || body.responsibilities || 'Join our team to build scalable software solutions.'
      }

      db.update(d => ({ ...d, jobs: [newJob, ...d.jobs] }))
      return sendJson(res, 201, newJob)
    }

    if (jobMatch && method === 'PUT') {
      const id = parseInt(jobMatch[1], 10)
      const updates = await readBody(req)
      let updated = null
      db.update(d => {
        const next = d.jobs.map(j => {
          if (j.id === id) {
            updated = { ...j, ...updates }
            return updated
          }
          return j
        })
        return { ...d, jobs: next }
      })
      if (!updated) return sendJson(res, 404, { error: 'Job not found' })
      return sendJson(res, 200, updated)
    }

    // CANDIDATES API
    if (pathname === '/api/candidates' && method === 'GET') {
      let list = [...data.candidates]
      if (query.role) list = list.filter(c => c.role.toLowerCase().includes(query.role.toLowerCase()))
      if (query.status) list = list.filter(c => c.status === query.status)
      if (query.q) {
        const q = query.q.toLowerCase()
        list = list.filter(c => (c.name + ' ' + c.role + ' ' + (c.skills || []).join(' ')).toLowerCase().includes(q))
      }
      return sendJson(res, 200, list)
    }

    const candMatch = pathname.match(/^\/api\/candidates\/(\d+)$/)
    if (candMatch && method === 'PUT') {
      const id = parseInt(candMatch[1], 10)
      const updates = await readBody(req)
      let updated = null
      db.update(d => {
        const next = d.candidates.map(c => {
          if (c.id === id) {
            updated = { ...c, ...updates }
            return updated
          }
          return c
        })
        // Cross-sync: if candidate status updated, reflect in applications
        let nextApps = d.applications
        if (updates.status) {
          nextApps = d.applications.map(a => {
            if (a.candidateId === id || id === 1) {
              return { ...a, status: updates.status, updated: 'Just now' }
            }
            return a
          })
        }
        return { ...d, candidates: next, applications: nextApps }
      })
      if (!updated) return sendJson(res, 404, { error: 'Candidate not found' })
      return sendJson(res, 200, updated)
    }

    // APPLICATIONS API
    if (pathname === '/api/applications' && method === 'GET') {
      return sendJson(res, 200, data.applications)
    }

    if (pathname === '/api/applications' && method === 'POST') {
      const body = await readBody(req)
      const job = data.jobs.find(j => j.id === body.jobId) || { title: 'General Application', company: '7CodeArena Partner' }
      const newId = `APP-${1000 + data.applications.length + 1}`

      const newApp = {
        id: newId,
        jobId: body.jobId,
        role: job.title,
        company: job.company,
        applied: 'Today',
        status: 'Applied',
        next: 'Under employer review',
        updated: 'Today',
        match: job.match || 88,
        resume: body.resume || 'Aarav_Mehta_Resume.pdf'
      }

      // Also create candidate entry in recruiter panel if not present
      const newCandidate = {
        id: data.candidates.length + 1,
        name: data.profile.name || 'Aarav Mehta',
        role: job.title,
        score: job.match || 88,
        status: 'Screened',
        exp: '0–1 yr',
        skills: data.profile.skills || ['React', 'JavaScript', 'Node.js'],
        cgpa: data.profile.cgpa || '8.2',
        source: 'Portal'
      }

      db.update(d => {
        const updatedJobs = d.jobs.map(j => j.id === body.jobId ? { ...j, apps: (j.apps || 0) + 1 } : j)
        return {
          ...d,
          jobs: updatedJobs,
          applications: [newApp, ...d.applications],
          candidates: [newCandidate, ...d.candidates]
        }
      })

      return sendJson(res, 201, newApp)
    }

    const appMatch = pathname.match(/^\/api\/applications\/(APP-\d+|\d+)$/)
    if (appMatch && method === 'PUT') {
      const appId = appMatch[1]
      const updates = await readBody(req)
      let updated = null
      db.update(d => {
        const next = d.applications.map(a => {
          if (a.id === appId) {
            updated = { ...a, ...updates }
            return updated
          }
          return a
        })
        return { ...d, applications: next }
      })
      if (!updated) return sendJson(res, 404, { error: 'Application not found' })
      return sendJson(res, 200, updated)
    }

    // SAVED JOBS API
    if (pathname === '/api/saved-jobs' && method === 'GET') {
      return sendJson(res, 200, data.savedJobIds || [])
    }

    if (pathname === '/api/saved-jobs/toggle' && method === 'POST') {
      const body = await readBody(req)
      const jId = body.jobId
      let current = data.savedJobIds || []
      const next = current.includes(jId) ? current.filter(x => x !== jId) : [...current, jId]
      db.update(d => ({ ...d, savedJobIds: next }))
      return sendJson(res, 200, { saved: next })
    }

    // ASSESSMENTS API
    if (pathname === '/api/assessments' && method === 'GET') {
      return sendJson(res, 200, data.assessments)
    }

    if (pathname === '/api/assessments/submissions' && method === 'GET') {
      return sendJson(res, 200, data.assessmentSubmissions || [])
    }

    if (pathname === '/api/assessments/submit' && method === 'POST') {
      const body = await readBody(req)
      const sub = {
        id: `SUB-${100 + (data.assessmentSubmissions || []).length + 1}`,
        testId: body.testId,
        score: Math.floor(75 + Math.random() * 25),
        tabSwitches: body.tabSwitches || 0,
        date: 'Today',
        status: 'Completed'
      }
      db.update(d => ({ ...d, assessmentSubmissions: [sub, ...(d.assessmentSubmissions || [])] }))
      return sendJson(res, 201, sub)
    }

    // INTERVIEWS API
    if (pathname === '/api/interviews' && method === 'GET') {
      return sendJson(res, 200, data.interviews)
    }

    if (pathname === '/api/interviews' && method === 'POST') {
      const body = await readBody(req)
      const newInterview = {
        id: (data.interviews.length + 1),
        round: body.round || 'Technical Round 1',
        interviewer: body.interviewer || 'Senior Lead',
        date: body.date || 'Tomorrow',
        time: body.time || '3:00 PM IST',
        link: body.link || 'https://meet.google.com/new',
        status: 'Scheduled'
      }
      db.update(d => ({ ...d, interviews: [...d.interviews, newInterview] }))
      return sendJson(res, 201, newInterview)
    }

    const intMatch = pathname.match(/^\/api\/interviews\/(\d+)$/)
    if (intMatch && method === 'PUT') {
      const id = parseInt(intMatch[1], 10)
      const updates = await readBody(req)
      let updated = null
      db.update(d => {
        const next = d.interviews.map(i => {
          if (i.id === id) {
            updated = { ...i, ...updates }
            return updated
          }
          return i
        })
        return { ...d, interviews: next }
      })
      if (!updated) return sendJson(res, 404, { error: 'Interview not found' })
      return sendJson(res, 200, updated)
    }

    // MESSAGES API
    if (pathname === '/api/messages' && method === 'GET') {
      return sendJson(res, 200, data.messages || [])
    }

    if (pathname === '/api/messages' && method === 'POST') {
      const body = await readBody(req)
      const msg = {
        id: (data.messages.length + 1),
        sender: body.sender || 'candidate',
        senderName: body.senderName || (body.sender === 'recruiter' ? 'Talent Team' : 'Aarav Mehta'),
        text: body.text || '',
        time: 'Just now'
      }
      db.update(d => ({ ...d, messages: [...(d.messages || []), msg] }))
      return sendJson(res, 201, msg)
    }

    // NOTIFICATIONS API
    if (pathname === '/api/notifications' && method === 'GET') {
      return sendJson(res, 200, data.notifications || [])
    }

    // PROFILE API
    if (pathname === '/api/profile' && method === 'GET') {
      return sendJson(res, 200, data.profile)
    }

    if (pathname === '/api/profile' && method === 'PUT') {
      const updates = await readBody(req)
      let updated = null
      db.update(d => {
        updated = { ...d.profile, ...updates }
        return { ...d, profile: updated }
      })
      return sendJson(res, 200, updated)
    }

    // COMPANY API
    if (pathname === '/api/company' && method === 'GET') {
      return sendJson(res, 200, data.company || {})
    }

    if (pathname === '/api/company' && method === 'PUT') {
      const updates = await readBody(req)
      let updated = null
      db.update(d => {
        updated = { ...d.company, ...updates }
        return { ...d, company: updated }
      })
      return sendJson(res, 200, updated)
    }

    // DASHBOARD STATS API
    if (pathname === '/api/stats/jobseeker' && method === 'GET') {
      return sendJson(res, 200, {
        totalApplied: data.applications.length,
        inReview: data.applications.filter(a => a.status === 'Applied' || a.status === 'Screened').length,
        interviews: data.interviews.length,
        shortlisted: data.applications.filter(a => a.status === 'Shortlisted').length
      })
    }

    if (pathname === '/api/stats/recruiter' && method === 'GET') {
      return sendJson(res, 200, {
        activeJobs: data.jobs.filter(j => j.status === 'Active').length,
        totalApplicants: data.candidates.length,
        shortlisted: data.candidates.filter(c => c.status === 'Shortlisted').length,
        interviews: data.interviews.length
      })
    }

    // Fallback 404
    return sendJson(res, 404, { error: 'Endpoint not found', path: pathname })

  } catch (err) {
    console.error('API Error:', err)
    return sendJson(res, 500, { error: 'Internal Server Error', details: err.message })
  }
}

// ==========================================
// START ALL 3 SERVERS
// ==========================================
export function startPlatform() {
  // 1. Central API + Portal Server (Port 5000)
  const apiServer = http.createServer(handleApiRequest)
  apiServer.listen(API_PORT, '0.0.0.0', () => {
    console.log(`\x1b[32m✔ [Backend API & Portal]\x1b[0m Running on http://localhost:${API_PORT}`)
  })

  // 2. Job Seeker Frontend Server (Port 5173)
  const seekerServer = http.createServer((req, res) => {
    serveStatic(req, res, JS_DIST)
  })
  seekerServer.listen(SEEKER_PORT, '0.0.0.0', () => {
    console.log(`\x1b[34m✔ [Job Seeker Panel]\x1b[0m     Running on http://localhost:${SEEKER_PORT}`)
  })

  // 3. Recruiter Panel Frontend Server (Port 5174)
  const recruiterServer = http.createServer((req, res) => {
    serveStatic(req, res, RP_DIST)
  })
  recruiterServer.listen(RECRUITER_PORT, '0.0.0.0', () => {
    console.log(`\x1b[35m✔ [Recruiter Panel]\x1b[0m      Running on http://localhost:${RECRUITER_PORT}`)
  })

  console.log('\n=============================================================')
  console.log('🚀 7CodeArena Full-Stack Platform Active & Connected!')
  console.log(`🌐 Central Command Hub:  http://localhost:${API_PORT}`)
  console.log(`💼 Job Seeker Panel:     http://localhost:${SEEKER_PORT}`)
  console.log(`🏢 Recruiter Panel:      http://localhost:${RECRUITER_PORT}`)
  console.log(`⚡ REST API Base:        http://localhost:${API_PORT}/api`)
  console.log('=============================================================\n')

  return { apiServer, seekerServer, recruiterServer }
}

// Direct execution
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startPlatform()
}
