import 'dotenv/config'
import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { connectDB } from './config/db.js'
import { seed } from './scripts/seed.js'
import { User } from './models/index.js'
import { firebaseAuth, isFirebaseConfigured } from './config/firebase.js'
import { getUserByEmail, upsertUser } from './utils/helpers.js'

import authRoutes from './routes/auth.js'
import adminRoutes from './routes/admin.js'
import superAdminRoutes from './routes/superAdminRoute.js'
import systemRoutes from './routes/system.js'
import jobsRoutes from './routes/jobs.js'
import candidatesRoutes from './routes/candidates.js'
import applicationsRoutes from './routes/applications.js'
import jobApplicationRoutes from './routes/jobApplicationRoutes.js'
import jobRouteMain from './routes/jobRoute.js'
import jobEligibilityCodeRoutes from './routes/jobEligibilityCodeRoute.js'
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
import aiRoutes from './routes/ai.js'
import campusRoutes from './routes/campus.js'
import seekerRoutes from './routes/seeker.js'
import resumeStudioRoutes from './routes/resumeStudio.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 5000
const app = express()

// Security Headers
app.use(helmet({
  crossOriginResourcePolicy: false // Allows assets/avatars to load on frontends
}))

// CORS Configuration - Restrict to CLIENT_URL / FRONTEND_URL or fallback to local dev origins
const corsEnv = process.env.CLIENT_URL || process.env.FRONTEND_URL
const allowedOrigins = corsEnv
  ? corsEnv.split(',').map(s => s.trim())
  : ['http://localhost:5173', 'http://localhost:5174']

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. curl, postman) or matching allowed origins
    if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
      return callback(null, true)
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept']
}))

app.use(express.json({ limit: '5mb' }))
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

// Rate limiting on Authentication endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per 15 mins
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 15 minutes.' }
})
app.use('/api/auth', authLimiter)

// Malformed JSON bodies are treated as empty
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') { req.body = {}; return next() }
  next(err)
})

// System & Public Routes
app.use(systemRoutes)

// Authentication & Superadmin Routes
app.use('/api/auth', authRoutes)
app.use('/api/admin', adminRoutes)
app.use('/superadmin', superAdminRoutes)
app.use('/api/superadmin', superAdminRoutes)

// Core Application Endpoints
app.use('/api/jobs', jobsRoutes)
app.use('/api/candidates', candidatesRoutes)
app.use('/api/applications', applicationsRoutes)
// Main 7CodeArena Platform Routes (/job/application mounted before /job so subpaths match cleanly)
app.use('/job/application', jobApplicationRoutes)
app.use('/api/job/application', jobApplicationRoutes)
app.use('/job', jobRouteMain)
app.use('/api/job', jobRouteMain)
app.use('/jobEligibilityCode', jobEligibilityCodeRoutes)
app.use('/api/jobEligibilityCode', jobEligibilityCodeRoutes)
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
app.use('/api/ai', aiRoutes)
app.use('/api/campus-drives', campusRoutes)
app.use('/api', seekerRoutes)
app.use('/api', resumeStudioRoutes)

// Fallback 404
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found', path: req.path, method: req.method })
})

// Error handler
app.use((err, req, res, _next) => {
  console.error('Server error on route ' + req.path, err)
  res.status(500).json({ error: 'Internal server error', message: err.message })
})

// Superadmin Bootstrap Helper
async function bootstrapSuperAdmin() {
  const superadminEmail = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase()
  if (!superadminEmail) return

  try {
    const existing = await getUserByEmail(User, superadminEmail)
    if (existing && (existing.role !== 'superadmin' || existing.status !== 'approved')) {
      await upsertUser(User, existing.uid, { role: 'superadmin', status: 'approved' })
      console.log(`✔ Bootstrap: Promoted ${superadminEmail} to superadmin.`)

      if (isFirebaseConfigured && firebaseAuth && existing.uid) {
        try {
          await firebaseAuth.setCustomUserClaims(existing.uid, {
            role: 'superadmin',
            status: 'approved'
          })
        } catch (e) {
          console.warn('Bootstrap claims warning:', e.message)
        }
      }
    }
  } catch (err) {
    console.warn('Bootstrap superadmin notice:', err.message)
  }
}

async function start() {
  const connected = await connectDB()
  if (connected) {
    try {
      await seed() // loads data/db.json into empty collections only
      await bootstrapSuperAdmin()
    } catch (seedErr) {
      console.warn('Auto-seed notice:', seedErr.message)
    }
  }
  app.listen(PORT, () => {
    console.log('=========================================')
    console.log('7CodeArena Backend Running! (Express + MongoDB)')
    console.log(`Port: ${PORT}`)
    console.log(`Health: http://localhost:${PORT}/api/health`)
    console.log(`Auth API: http://localhost:${PORT}/api/auth/me`)
    console.log(`Admin API: http://localhost:${PORT}/api/admin/users`)
    console.log(`Jobs: http://localhost:${PORT}/api/jobs`)
    console.log('=========================================')
  })
}

start().catch(err => {
  console.error('Failed to start server:', err.message)
  process.exit(1)
})
