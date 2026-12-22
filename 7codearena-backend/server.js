import 'dotenv/config'
import mongoose from 'mongoose'
import ENV, { validateProductionEnvReport, validateStartupConfig } from './config/env.js'
import { connectDB } from './config/db.js'
import { seed } from './scripts/seed.js'
import { User } from './models/index.js'
import { firebaseAuth, isFirebaseConfigured } from './config/firebase.js'
import { getUserByEmail, upsertUser } from './utils/helpers.js'
import { isSuperAdminRole } from './config/roles.js'
import { createApp } from './app.js'
import { startJobExpiryScheduler, stopJobExpiryScheduler } from './services/jobExpiryScheduler.js'
import { startJobAlertScheduler, stopJobAlertScheduler } from './services/jobAlertScheduler.js'

const app = createApp()

async function bootstrapSuperAdmin() {
  if (!ENV.SUPERADMIN_EMAIL) return

  try {
    const existing = await getUserByEmail(User, ENV.SUPERADMIN_EMAIL)
    if (existing && existing.emailVerified === true && (!isSuperAdminRole(existing.role) || existing.status !== 'approved')) {
      await upsertUser(User, existing.uid, { role: 'superadmin', status: 'approved' })
      console.log(`✔ Bootstrap: Promoted ${ENV.SUPERADMIN_EMAIL} to superadmin.`)

      if (isFirebaseConfigured && firebaseAuth && existing.uid) {
        try {
          await firebaseAuth.setCustomUserClaims(existing.uid, {
            role: 'superadmin',
            status: 'approved'
          })
        } catch (err) {
          console.warn('Bootstrap claims warning:', err.message)
        }
      }
    }
  } catch (err) {
    console.warn('Bootstrap superadmin notice:', err.message)
  }
}

async function start() {
  validateStartupConfig(process.env)
  if (ENV.NODE_ENV === 'production') {
    const prodReport = validateProductionEnvReport(process.env)
    if (prodReport.warnings.length) {
      console.warn('[Production Config Notice]', prodReport.warnings.join('; '))
    }
  }
  const connected = await connectDB()
  if (connected) {
    try {
      await seed()
      await bootstrapSuperAdmin()
    } catch (seedErr) {
      console.warn('Auto-seed notice:', seedErr.message)
    }
  }

  const httpServer = app.listen(ENV.PORT, () => {
    startJobExpiryScheduler()
    startJobAlertScheduler()
    console.log('=========================================')
    console.log('7CodeArena Backend Running! (Express + MongoDB)')
    console.log(`Port: ${ENV.PORT}`)
    console.log(`Health: http://localhost:${ENV.PORT}/health`)
    console.log(`Auth API: http://localhost:${ENV.PORT}/api/auth/me`)
    console.log(`SuperAdmin API: http://localhost:${ENV.PORT}/superadmin/dashboard`)
    console.log(`Jobs: http://localhost:${ENV.PORT}/job/getalljobs`)
    console.log('=========================================')
  })

  let shuttingDown = false
  const gracefulShutdown = async (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`[Shutdown] Received ${signal}. Closing background schedulers, HTTP server, and database...`)
    stopJobExpiryScheduler()
    stopJobAlertScheduler()

    const forceTimer = setTimeout(() => {
      console.error('[Shutdown] Forced exit after timeout.')
      process.exit(1)
    }, 10000)
    if (typeof forceTimer.unref === 'function') forceTimer.unref()

    await new Promise((resolve) => httpServer.close(resolve))
    if (mongoose.connection?.readyState === 1) {
      await mongoose.connection.close(false).catch(() => {})
    }
    clearTimeout(forceTimer)
    console.log('[Shutdown] Clean exit complete.')
    process.exit(0)
  }

  process.once('SIGTERM', () => { gracefulShutdown('SIGTERM') })
  process.once('SIGINT', () => { gracefulShutdown('SIGINT') })
}

start().catch((err) => {
  console.error('Failed to start server:', err.message)
  process.exit(1)
})
