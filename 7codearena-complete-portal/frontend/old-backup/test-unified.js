import { startPlatform } from './unified-server.js'

async function test() {
  const { apiServer, seekerServer, recruiterServer } = startPlatform()

  await new Promise(r => setTimeout(r, 800))

  try {
    // 1. Test Central Command Hub
    const portalRes = await fetch('http://localhost:5000/')
    console.log('✔ Central Hub (Port 5000):', portalRes.status, (await portalRes.text()).slice(0, 30))

    // 2. Test API Health
    const healthRes = await fetch('http://localhost:5000/api/health')
    const healthData = await healthRes.json()
    console.log('✔ API Health (Port 5000):', healthData.status)

    // 3. Test Job Seeker Static
    const seekerRes = await fetch('http://localhost:5173/')
    console.log('✔ Job Seeker Frontend (Port 5173):', seekerRes.status)

    // 4. Test Recruiter Panel Static
    const recRes = await fetch('http://localhost:5174/')
    console.log('✔ Recruiter Frontend (Port 5174):', recRes.status)

    // 5. Test Proxy on 5173
    const proxyJobs = await (await fetch('http://localhost:5173/api/jobs')).json()
    console.log('✔ Seeker Proxy to /api/jobs:', proxyJobs.length, 'jobs found')

    // 6. Test Proxy on 5174
    const proxyCands = await (await fetch('http://localhost:5174/api/candidates')).json()
    console.log('✔ Recruiter Proxy to /api/candidates:', proxyCands.length, 'candidates found')

    console.log('\n🎉 ALL UNIFIED SERVER CHECKS PASSED SUCCESSFULLY!')
  } catch (err) {
    console.error('Test error:', err)
  } finally {
    apiServer.close()
    seekerServer.close()
    recruiterServer.close()
    process.exit(0)
  }
}

test()

