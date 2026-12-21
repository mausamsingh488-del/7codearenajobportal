import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import helmet from 'helmet'
import ENV from './config/env.js'
import { authLimiter, createPublicDiscoveryLimiter } from './middlewares/rateLimiter.js'
import { globalErrorHandler, notFoundHandler } from './middlewares/errorMiddleware.js'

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
import companiesRoutes from './routes/companies.js'
import resumesRoutes from './routes/resumes.js'
import ticketsRoutes from './routes/tickets.js'
import statsRoutes from './routes/stats.js'
import aiRoutes from './routes/ai.js'
import campusRoutes from './routes/campus.js'
import seekerRoutes from './routes/seeker.js'
import resumeStudioRoutes from './routes/resumeStudio.js'
import referralsRoutes from './routes/referrals.js'
import faqsRoutes from './routes/faqs.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export function createApp() {
  const app = express()

  // Security headers aligned with Seven Code Arena
  app.use(helmet({ crossOriginResourcePolicy: false }))

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || ENV.CORS_ORIGINS.includes(origin) || ENV.CORS_ORIGINS.includes('*')) {
        return callback(null, true)
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`))
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept']
  }))

  app.use(express.json({ limit: '5mb' }))
  app.use(express.urlencoded({ extended: true, limit: '5mb' }))
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

  // Rate limiting on auth and public discovery endpoints
  const discoveryLimiter = createPublicDiscoveryLimiter()
  app.use('/api/auth', authLimiter)
  app.use('/api/jobs', discoveryLimiter)
  app.use('/api/companies', discoveryLimiter)
  app.use('/job/getalljobs', discoveryLimiter)
  app.use('/job/search', discoveryLimiter)
  app.use('/job/details', discoveryLimiter)
  app.use('/job/similar', discoveryLimiter)
  app.use('/job/featured', discoveryLimiter)
  app.use('/api/job/getalljobs', discoveryLimiter)
  app.use('/api/job/search', discoveryLimiter)
  app.use('/api/job/details', discoveryLimiter)
  app.use('/api/job/similar', discoveryLimiter)
  app.use('/api/job/featured', discoveryLimiter)

  // System & Health
  app.use(systemRoutes)

  // Authentication, RBAC Admin & Superadmin Routes
  app.use('/api/auth', authRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/superadmin', superAdminRoutes)
  app.use('/api/superadmin', superAdminRoutes)

  // Main 7CodeArena Canonical Job Portal Routes
  app.use('/job/application', jobApplicationRoutes)
  app.use('/api/job/application', jobApplicationRoutes)
  app.use('/job', jobRouteMain)
  app.use('/api/job', jobRouteMain)
  app.use('/jobEligibilityCode', jobEligibilityCodeRoutes)
  app.use('/api/jobEligibilityCode', jobEligibilityCodeRoutes)

  // Job Portal Compatibility & Extended Domain Routes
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
  app.use('/api/companies', companiesRoutes)
  app.use('/api/resumes', resumesRoutes)
  app.use('/api/tickets', ticketsRoutes)
  app.use('/api/stats', statsRoutes)
  app.use('/api/ai', aiRoutes)
  app.use('/api/campus-drives', campusRoutes)
  app.use('/api/referrals', referralsRoutes)
  app.use('/api/faqs', faqsRoutes)
  app.use('/api', seekerRoutes)
  app.use('/api', resumeStudioRoutes)

  app.use(notFoundHandler)
  app.use(globalErrorHandler)

  return app
}

export default createApp
