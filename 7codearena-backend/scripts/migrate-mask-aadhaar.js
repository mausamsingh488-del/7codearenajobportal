/**
 * Non-destructive Aadhaar PII Migration Script
 *
 * Scans stored Application records in MongoDB (if connected) and db.json.
 * Never deletes any existing application record.
 * Converts any remaining unmasked 12-digit aadhaarNumber into:
 *   - aadhaarNumber: "XXXX-XXXX-1234"
 *   - aadhaarMasked: "XXXX-XXXX-1234"
 *   - aadhaarEncrypted: AES-256-GCM ciphertext (if raw digits present)
 *   - hasAadhaar: true
 *
 * Usage:
 *   node scripts/migrate-mask-aadhaar.js --dry-run
 *   node scripts/migrate-mask-aadhaar.js
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB, isConnected } from '../config/db.js'
import { Application } from '../models/index.js'
import { readDbJson, writeDbJson } from '../utils/helpers.js'
import { encryptPiiValue, maskAadhaarNumber } from '../utils/piiMasking.js'

const dryRun = process.argv.includes('--dry-run')

function isUnmaskedAadhaar(val) {
  const str = String(val || '').trim()
  if (!str) return false
  if (str.startsWith('XXXX-XXXX-') || str.startsWith('••••')) return false
  return /\d{5,}/.test(str.replace(/\D/g, ''))
}

async function run() {
  await connectDB()
  let mongoUpdated = 0
  let localUpdated = 0

  if (isConnected) {
    const docs = await Application.find({ aadhaarNumber: { $exists: true, $ne: '' } }).lean()
    for (const doc of docs) {
      if (!isUnmaskedAadhaar(doc.aadhaarNumber)) continue
      const masked = maskAadhaarNumber(doc.aadhaarNumber)
      const encrypted = doc.aadhaarEncrypted || encryptPiiValue(doc.aadhaarNumber)
      mongoUpdated += 1
      if (!dryRun) {
        await Application.updateOne(
          { _id: doc._id },
          {
            $set: {
              aadhaarNumber: masked,
              aadhaarMasked: masked,
              aadhaarEncrypted: encrypted,
              hasAadhaar: true
            }
          }
        )
      }
    }
  }

  const db = readDbJson()
  if (Array.isArray(db.applications)) {
    db.applications = db.applications.map((app) => {
      if (!isUnmaskedAadhaar(app.aadhaarNumber)) return app
      localUpdated += 1
      if (dryRun) return app
      const masked = maskAadhaarNumber(app.aadhaarNumber)
      return {
        ...app,
        aadhaarEncrypted: app.aadhaarEncrypted || encryptPiiValue(app.aadhaarNumber),
        aadhaarMasked: masked,
        aadhaarNumber: masked,
        hasAadhaar: true
      }
    })
    if (!dryRun && localUpdated > 0) {
      writeDbJson(db)
    }
  }

  console.log(
    JSON.stringify({
      dryRun,
      mongoConnected: isConnected,
      mongoRecordsMasked: mongoUpdated,
      localJsonRecordsMasked: localUpdated
    })
  )
  if (isConnected) {
    await mongoose.disconnect()
  }
}

run().catch((err) => {
  console.error('Aadhaar migration error:', err)
  process.exit(1)
})
