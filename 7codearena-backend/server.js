import 'dotenv/config'
import ENV, { validateStartupConfig } from './config/env.js'
import { connectDB } from './config/db.js'
import { seed } from './scripts/seed.js'
import { User } from './models/index.js'
import { firebaseAuth, isFirebaseConfigured } from './config/firebase.js'
import { getUserByEmail, upsertUser } from './utils/helpers.js'
import { isSuperAdminRole } from './config/roles.js'
import { createApp } from './app.js'
import { startJobExpiryScheduler } from './services/jobExpiryScheduler.js'

const app = createApp()

async function bootstrapSuperAdmin() {
  if (!ENV.SUPERADMIN_EMAIL) return

  try {
    const existing = await getUserByEmail(User, ENV.SUPERADMIN_EMAIL)
    if (existing && (!isSuperAdminRole(existing.role) || existing.status !== 'approved')) {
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
  const connected = await connectDB()
  if (connected) {
    try {
      await seed()
      await bootstrapSuperAdmin()
    } catch (seedErr) {
      console.warn('Auto-seed notice:', seedErr.message)
    }
  }

  app.listen(ENV.PORT, () => {
    startJobExpiryScheduler()
    console.log('=========================================')
    console.log('7CodeArena Backend Running! (Express + MongoDB)')
    console.log(`Port: ${ENV.PORT}`)
    console.log(`Health: http://localhost:${ENV.PORT}/api/health`)
    console.log(`Auth API: http://localhost:${ENV.PORT}/api/auth/me`)
    console.log(`SuperAdmin API: http://localhost:${ENV.PORT}/superadmin/dashboard`)
    console.log(`Jobs: http://localhost:${ENV.PORT}/job/getalljobs`)
    console.log('=========================================')
  })
}

start().catch((err) => {
  console.error('Failed to start server:', err.message)
  process.exit(1)
})
