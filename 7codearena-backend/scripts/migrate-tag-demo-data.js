/**
 * Non-destructive Demo Record Tagging Script
 *
 * Tags unowned seeded candidates (id 1..5) and legacy messages with
 * system/demo company identifiers (`system-demo-company` / `seed_company_uid`)
 * so they remain preserved in storage while isolated from real companies
 * unless `ALLOW_DEMO_DATA=true` is explicitly enabled in non-production environments.
 *
 * Usage:
 *   node scripts/migrate-tag-demo-data.js --dry-run
 *   node scripts/migrate-tag-demo-data.js
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB, isConnected } from '../config/db.js'
import { Candidate, Message } from '../models/index.js'
import { readDbJson, writeDbJson } from '../utils/helpers.js'
import {
  SYSTEM_DEMO_COMPANY_ID,
  SYSTEM_DEMO_COMPANY_NAME,
  SYSTEM_DEMO_OWNER_UID
} from '../utils/ownership.js'

const dryRun = process.argv.includes('--dry-run')

function needsDemoTag(doc) {
  return !doc?.ownerUid && !doc?.companyId && !doc?.companyName && doc?.isDemoSeed !== true
}

function buildTagPatch(doc, fallbackCompany = SYSTEM_DEMO_COMPANY_NAME) {
  return {
    ownerUid: SYSTEM_DEMO_OWNER_UID,
    companyId: SYSTEM_DEMO_COMPANY_ID,
    companyName: doc.companyName || fallbackCompany,
    isDemoSeed: true
  }
}

async function run() {
  await connectDB()
  let mongoCandidatesTagged = 0
  let mongoMessagesTagged = 0
  let localCandidatesTagged = 0
  let localMessagesTagged = 0

  if (isConnected) {
    const cands = await Candidate.find().lean()
    for (const c of cands) {
      if (!needsDemoTag(c)) continue
      mongoCandidatesTagged += 1
      if (!dryRun) {
        await Candidate.updateOne({ _id: c._id }, { $set: buildTagPatch(c, SYSTEM_DEMO_COMPANY_NAME) })
      }
    }

    const msgs = await Message.find().lean()
    for (const m of msgs) {
      if (!needsDemoTag(m)) continue
      mongoMessagesTagged += 1
      if (!dryRun) {
        await Message.updateOne(
          { _id: m._id },
          { $set: buildTagPatch(m, m.senderName || SYSTEM_DEMO_COMPANY_NAME) }
        )
      }
    }
  }

  const db = readDbJson()
  if (Array.isArray(db.candidates)) {
    db.candidates = db.candidates.map((c) => {
      if (!needsDemoTag(c)) return c
      localCandidatesTagged += 1
      return dryRun ? c : { ...c, ...buildTagPatch(c, SYSTEM_DEMO_COMPANY_NAME) }
    })
  }
  if (Array.isArray(db.messages)) {
    db.messages = db.messages.map((m) => {
      if (!needsDemoTag(m)) return m
      localMessagesTagged += 1
      return dryRun ? m : { ...m, ...buildTagPatch(m, m.senderName || SYSTEM_DEMO_COMPANY_NAME) }
    })
  }
  if (!dryRun && (localCandidatesTagged > 0 || localMessagesTagged > 0)) {
    writeDbJson(db)
  }

  console.log(
    JSON.stringify({
      dryRun,
      mongoConnected: isConnected,
      mongoCandidatesTagged,
      mongoMessagesTagged,
      localCandidatesTagged,
      localMessagesTagged
    })
  )

  if (isConnected) {
    await mongoose.disconnect()
  }
}

run().catch((err) => {
  console.error('Demo data tagging migration error:', err)
  process.exit(1)
})
