import admin from 'firebase-admin'

let isFirebaseConfigured = false
let firebaseAuth = null

try {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  let privateKey = process.env.FIREBASE_PRIVATE_KEY

  if (projectId && clientEmail && privateKey) {
    // Replace escaped newlines if passed in as a single line string
    if (privateKey.includes('\\n')) {
      privateKey = privateKey.replace(/\\n/g, '\n')
    }

    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey
        })
      })
    }

    firebaseAuth = admin.auth()
    isFirebaseConfigured = true
    console.log('✔ Firebase Admin SDK initialized successfully.')
  } else {
    console.warn('[Firebase Notice] Firebase Admin credentials not found in .env.')
    console.warn('  Please configure FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.')
    console.warn('  Development fallback enabled for local testing.')
  }
} catch (error) {
  console.error('[Firebase Error] Failed to initialize Firebase Admin:', error.message)
}

export { admin, firebaseAuth, isFirebaseConfigured }
export default admin

