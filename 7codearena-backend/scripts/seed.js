import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import {
  Job, Candidate, Application, Assessment, Question, Submission,
  Interview, Message, Notification, Resume, Ticket, Setting
} from '../models/index.js'
import { SYSTEM_DEMO_COMPANY_ID, SYSTEM_DEMO_COMPANY_NAME, SYSTEM_DEMO_OWNER_UID } from '../utils/ownership.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_FILE = path.join(__dirname, '..', 'data', 'db.json')

// [key in db.json, model, newest-first?]  Newest-first lists are inserted reversed so that
// sorting by _id desc reproduces the original array order.
const COLLECTIONS = [
  ['jobs', Job, true],
  ['candidates', Candidate, false],
  ['applications', Application, true],
  ['assessments', Assessment, false],
  ['questions', Question, false],
  ['submissions', Submission, true],
  ['interviews', Interview, true],
  ['messages', Message, false],
  ['notifications', Notification, true],
  ['resumes', Resume, false],
  ['tickets', Ticket, true]
]

export async function seed({ reset = false } = {}) {
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'))

  for (const [key, Model, newestFirst] of COLLECTIONS) {
    const existing = await Model.estimatedDocumentCount()
    if (existing > 0 && !reset) continue
    if (reset) await Model.deleteMany({})
    const rows = [...(data[key] || [])].map((row) => {
      if ((key === 'candidates' || key === 'messages') && !row.ownerUid && !row.companyId) {
        return {
          ...row,
          ownerUid: SYSTEM_DEMO_OWNER_UID,
          companyId: SYSTEM_DEMO_COMPANY_ID,
          companyName: row.companyName || (key === 'messages' ? (row.senderName || SYSTEM_DEMO_COMPANY_NAME) : SYSTEM_DEMO_COMPANY_NAME),
          isDemoSeed: true
        }
      }
      return row
    })
    if (newestFirst) rows.reverse()
    for (const row of rows) await Model.create(row) // sequential => ordered ObjectIds
    console.log(`Seeded ${key}: ${rows.length}`)
  }

  const singletons = {
    profile: data.profile || {},
    company: data.company || {},
    savedJobs: data.savedJobs || [],
    jobFilters: data.jobFilters || {}
  }
  for (const [k, value] of Object.entries(singletons)) {
    const has = await Setting.exists({ key: k })
    if (has && !reset) continue
    await Setting.updateOne({ key: k }, { $set: { key: k, value } }, { upsert: true })
    console.log(`Seeded ${k}`)
  }
}

// Run directly: npm run seed  /  npm run seed:reset
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const reset = process.argv.includes('--reset')
  connectDB()
    .then(() => seed({ reset }))
    .then(() => { console.log('Seeding complete'); return mongoose.disconnect() })
    .catch(err => { console.error(err); process.exit(1) })
}
