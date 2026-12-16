import 'dotenv/config'
import { connectDB } from '../config/db.js'
import { User } from '../models/index.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { getUserByEmail, upsertUser } from '../utils/helpers.js'

async function makeSuperAdmin() {
  const targetEmail = (process.argv[2] || process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase()

  if (!targetEmail) {
    console.error('❌ Error: Please specify an email address:')
    console.error('   node scripts/make-superadmin.js <user-email@domain.com>')
    console.error('   or set SUPERADMIN_EMAIL in .env')
    process.exit(1)
  }

  console.log(`🔍 Connecting to database to promote ${targetEmail}...`)
  await connectDB()

  let user = await getUserByEmail(User, targetEmail)
  if (!user) {
    console.log(`ℹ User not found locally. Checking Firebase Auth...`)
    if (isFirebaseConfigured && firebaseAuth) {
      try {
        const fbUser = await firebaseAuth.getUserByEmail(targetEmail)
        user = await upsertUser(User, fbUser.uid, {
          uid: fbUser.uid,
          email: targetEmail,
          name: fbUser.displayName || targetEmail.split('@')[0],
          role: 'superadmin',
          status: 'approved',
          emailVerified: fbUser.emailVerified
        })
        console.log(`✔ User record created from Firebase Auth for ${targetEmail}.`)
      } catch (fbErr) {
        console.error(`❌ Could not locate user in Firebase Auth: ${fbErr.message}`)
        console.error(`Please make sure the user signs up first in the app, or provide their UID.`)
        process.exit(1)
      }
    } else {
      // Create dev/fallback superadmin entry in local database
      user = await upsertUser(User, 'superadmin_' + Date.now(), {
        email: targetEmail,
        name: targetEmail.split('@')[0],
        role: 'superadmin',
        status: 'approved',
        emailVerified: true
      })
      console.log(`✔ Local superadmin record established for ${targetEmail}.`)
    }
  } else {
    user = await upsertUser(User, user.uid, {
      role: 'superadmin',
      status: 'approved'
    })
  }

  // Update Firebase custom claims
  if (isFirebaseConfigured && firebaseAuth && user.uid) {
    try {
      await firebaseAuth.setCustomUserClaims(user.uid, {
        role: 'superadmin',
        status: 'approved'
      })
      console.log(`✔ Firebase Auth custom claim { role: 'superadmin' } set for UID: ${user.uid}`)
    } catch (claimErr) {
      console.warn(`⚠ Could not set Firebase custom claims: ${claimErr.message}`)
    }
  }

  console.log('========================================================')
  console.log(`🎉 SUCCESS: ${targetEmail} is now a SUPERADMIN!`)
  console.log(`   UID: ${user.uid}`)
  console.log(`   Role: ${user.role}`)
  console.log(`   Status: ${user.status}`)
  console.log('========================================================')
  process.exit(0)
}

makeSuperAdmin().catch(err => {
  console.error('❌ Script error:', err)
  process.exit(1)
})
