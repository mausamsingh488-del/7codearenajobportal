import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { connectDB } from './config/db.js'
import { seed } from './scripts/seed.js'

import systemRoutes from './routes/system.js'
import jobsRoutes from './routes/jobs.js'
import candidatesRoutes from './routes/candidates.js'
import applicationsRoutes from './routes/applications.js'
import savedJobsRoutes from './routes/savedJobs.js'
import assessmentsRoutes from './routes/assessments.js'
import interviewsRoutes from './routes/interviews.js'
import messagesRoutes from './routes/messages.js'
import notificationsRoutes from './routes/notifications.js'
import profileRoutes from './routes/profile.js'
import companyRoutes from './routes/company.js'
import resumesRoutes from './routes/resumes.js'
import ticketsRoutes from './routes/tickets.js'
import statsRoutes from './routes/stats.js'

const PORT = process.env.PORT || 5000
const app = express()

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept']
}))
app.use(express.json({ limit: '5mb' }))

// Malformed JSON bodies are treated as empty (same behaviour as the original server)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') { req.body = {}; return next() }
  next(err)
})

app.use(systemRoutes)
app.use('/api/jobs', jobsRoutes)
app.use('/api/candidates', candidatesRoutes)
app.use('/api/applications', applicationsRoutes)
app.use('/api/saved-jobs', savedJobsRoutes)
app.use('/api/assessments', assessmentsRoutes)
app.use('/api/interviews', interviewsRoutes)
app.use('/api/messages', messagesRoutes)
app.use('/api/notifications', notificationsRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/company', companyRoutes)
app.use('/api/resumes', resumesRoutes)
app.use('/api/tickets', ticketsRoutes)
app.use('/api/stats', statsRoutes)

// Fallback 404
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found', path: req.path, method: req.method })
})

// Error handler
app.use((err, req, res, _next) => {
  console.error('Server error on route ' + req.path, err)
  res.status(500).json({ error: 'Internal server error', message: err.message })
})

async function start() {
  const connected = await connectDB()
  if (connected) {
    try {
      await seed() // loads data/db.json into empty collections only
    } catch (seedErr) {
      console.warn('Auto-seed notice:', seedErr.message)
    }
  }
  app.listen(PORT, () => {
    console.log('=========================================')
    console.log('7CodeArena Backend Running! (Express + MongoDB)')
    console.log(`Port: ${PORT}`)
    console.log(`Health: http://localhost:${PORT}/api/health`)
    console.log(`Jobs: http://localhost:${PORT}/api/jobs`)
    console.log(`Candidates: http://localhost:${PORT}/api/candidates`)
    console.log('=========================================')
  })
}

start().catch(err => {
  console.error('Failed to start server:', err.message)
  process.exit(1)
})
