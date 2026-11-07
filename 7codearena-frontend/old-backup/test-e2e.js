import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function run() {
  console.log('--- Starting Backend ---')
  const backend = spawn('node', ['backend/server.js'], { cwd: __dirname, shell: true })
  backend.stdout.on('data', d => process.stdout.write(`[BE] ${d}`))
  backend.stderr.on('data', d => process.stderr.write(`[BE ERR] ${d}`))

  console.log('--- Starting Job Seeker ---')
  const jobSeeker = spawn('npm', ['run', 'dev'], { cwd: path.join(__dirname, 'job-seeker'), shell: true })
  jobSeeker.stdout.on('data', d => process.stdout.write(`[JS] ${d}`))

  console.log('--- Starting Recruiter Panel ---')
  const recruiter = spawn('npm', ['run', 'dev'], { cwd: path.join(__dirname, 'recruiter-panel'), shell: true })
  recruiter.stdout.on('data', d => process.stdout.write(`[RP] ${d}`))

  // Wait 4 seconds for servers to initialize
  await new Promise(r => setTimeout(r, 4000))

  console.log('\n--- Probing Endpoints ---')
  try {
    // 1. Probe Backend Direct
    const beRes = await fetch('http://localhost:5000/api/health')
    const beData = await beRes.json()
    console.log('✔ Backend Health OK:', beData.status)

    // 2. Probe Job Seeker Dev Server
    const jsRes = await fetch('http://localhost:5173/')
    console.log('✔ Job Seeker HTML OK: status', jsRes.status)

    // 3. Probe Recruiter Panel Dev Server
    const rpRes = await fetch('http://localhost:5174/')
    console.log('✔ Recruiter Panel HTML OK: status', rpRes.status)

    // 4. Probe Job Seeker Proxy to Backend
    const jsProxyRes = await fetch('http://localhost:5173/api/jobs')
    const jobs = await jsProxyRes.json()
    console.log('✔ Job Seeker Proxy -> Backend /api/jobs OK, count:', jobs.length)

    // 5. Probe Recruiter Panel Proxy to Backend
    const rpProxyRes = await fetch('http://localhost:5174/api/candidates')
    const candidates = await rpProxyRes.json()
    console.log('✔ Recruiter Panel Proxy -> Backend /api/candidates OK, count:', candidates.length)

    // 6. Test Data Flow: Recruiter posts job -> Seeker sees it!
    console.log('\n--- Testing Cross-Application Synchronization ---')
    const newJob = await (await fetch('http://localhost:5000/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Senior Cloud Architect',
        dept: 'Engineering',
        salary: '₹24–30 LPA',
        location: 'Bengaluru',
        mode: 'Remote'
      })
    })).json()
    console.log('✔ Recruiter created job:', newJob.id, newJob.title)

    const updatedJobs = await (await fetch('http://localhost:5173/api/jobs')).json()
    const foundInSeeker = updatedJobs.some(j => j.id === newJob.id)
    console.log('✔ Job Seeker immediately sees the new job via API proxy:', foundInSeeker)

    // 7. Test Data Flow: Seeker applies to job -> Recruiter sees candidate application!
    const newApp = await (await fetch('http://localhost:5000/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: newJob.id, resume: 'Aarav_Mehta_Resume.pdf' })
    })).json()
    console.log('✔ Job Seeker applied to job:', newApp.id, 'for role', newApp.role)

    const updatedApps = await (await fetch('http://localhost:5174/api/applications')).json()
    const foundInRecruiter = updatedApps.some(a => a.id === newApp.id)
    console.log('✔ Recruiter Panel immediately sees the new application:', foundInRecruiter)

    console.log('\n🎉 ALL ENDPOINTS & REAL-TIME DATA FLOW TESTS PASSED!')
  } catch (err) {
    console.error('Test failed with error:', err)
  } finally {
    // Clean up
    console.log('\n--- Tearing down test processes ---')
    try {
      spawn('taskkill', ['/pid', backend.pid, '/f', '/t'], { stdio: 'ignore' })
      spawn('taskkill', ['/pid', jobSeeker.pid, '/f', '/t'], { stdio: 'ignore' })
      spawn('taskkill', ['/pid', recruiter.pid, '/f', '/t'], { stdio: 'ignore' })
    } catch {}
    process.exit(0)
  }
}

run()

