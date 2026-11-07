import { spawn, execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const processes = []

// Pre-flight: Kill any existing processes holding ports 5000, 5173, 5174
function freePorts() {
  if (process.platform === 'win32') {
    try {
      execSync('powershell -Command "Get-NetTCPConnection -LocalPort 5000,5173,5174 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"', { stdio: 'ignore' })
    } catch {}
  }
}

freePorts()

function launch(name, command, args, cwd) {
  console.log(`[Starting] ${name}...`)
  const proc = spawn(command, args, {
    cwd,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, FORCE_COLOR: '1' }
  })

  proc.on('error', (err) => {
    console.error(`[Error in ${name}]:`, err)
  })

  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.warn(`[${name}] exited with code ${code}`)
    }
  })

  processes.push(proc)
  return proc
}

console.log('====================================================')
console.log('   Starting 7CodeArena Full-Stack Platform')
console.log('====================================================')

// 1. Launch Backend
launch('Backend', 'node', ['backend/server.js'], __dirname)

// Wait 1.2s for backend to bind port 5000
setTimeout(() => {
  // 2. Launch Job Seeker Panel
  launch('Job Seeker Frontend', 'npm', ['run', 'dev'], path.join(__dirname, 'job-seeker'))

  // 3. Launch Recruiter Panel
  launch('Recruiter Panel Frontend', 'npm', ['run', 'dev'], path.join(__dirname, 'recruiter-panel'))

  setTimeout(() => {
    console.log('\n====================================================')
    console.log('   All 7CodeArena Services Are Up & Running!')
    console.log('====================================================')
    console.log('  🌐 Backend API:           http://localhost:5000/api')
    console.log('  💼 Job Seeker Panel:      http://localhost:5173')
    console.log('  🏢 Recruiter Panel:       http://localhost:5174')
    console.log('====================================================\n')
  }, 2500)
}, 1200)

function cleanup() {
  console.log('\nStopping all services...')
  for (const proc of processes) {
    try {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', proc.pid, '/f', '/t'], { stdio: 'ignore' })
      } else {
        proc.kill('SIGTERM')
      }
    } catch {}
  }
  process.exit(0)
}

process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)
