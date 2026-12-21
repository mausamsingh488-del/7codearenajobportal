import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectDB, isConnected } from '../config/db.js'
import { Job } from '../models/index.js'
import { readDbJson, writeDbJson } from '../utils/helpers.js'
import { toCompanySlug } from '../services/jobService.js'

const __filename = fileURLToPath(import.meta.url)

function enrichJobSearchFields(job) {
  const addedKeys = []
  const prevValues = {}
  const next = { ...job }
  let changed = false

  const computedSlug = toCompanySlug(next.company)
  if (!next.companySlug && computedSlug) {
    addedKeys.push('companySlug')
    next.companySlug = computedSlug
    changed = true
  }

  const syncPairs = [
    ['location', 'loc'],
    ['workMode', 'mode'],
    ['employmentType', 'type'],
    ['experienceLevel', 'expLevel']
  ]
  for (const [a, b] of syncPairs) {
    if ((next[a] === undefined || next[a] === '') && next[b] !== undefined && next[b] !== '') {
      if (next[a] === undefined) addedKeys.push(a)
      else prevValues[a] = next[a]
      next[a] = next[b]
      changed = true
    }
    if ((next[b] === undefined || next[b] === '') && next[a] !== undefined && next[a] !== '') {
      if (next[b] === undefined) addedKeys.push(b)
      else prevValues[b] = next[b]
      next[b] = next[a]
      changed = true
    }
  }

  if (changed && !next._phase6Snapshot) {
    addedKeys.push('phase6IndexedAt')
    next.phase6IndexedAt = new Date().toISOString()
    next._phase6Snapshot = { addedKeys, prevValues }
  }
  return { next, changed }
}

function rollbackJobSearchFields(job) {
  if (!job?._phase6Snapshot) return { next: job, changed: false }
  const { addedKeys = [], prevValues = {} } = job._phase6Snapshot
  const restored = { ...job }
  for (const key of addedKeys) {
    delete restored[key]
  }
  for (const [k, v] of Object.entries(prevValues)) {
    restored[k] = v
  }
  delete restored._phase6Snapshot
  return { next: restored, changed: true }
}

export async function runPhase6IndexMigration({ dryRun = false, rollback = false, dbPath = null } = {}) {
  const prevDbPath = process.env.DB_JSON_PATH
  if (dbPath) process.env.DB_JSON_PATH = path.resolve(dbPath)

  try {
    let updatedJobs = 0
    let totalJobs = 0
    let syncedIndexes = false

    if (!dbPath && isConnected) {
      const docs = await Job.find({}).lean()
      totalJobs = docs.length
      for (const doc of docs) {
        const { next, changed } = rollback ? rollbackJobSearchFields(doc) : enrichJobSearchFields(doc)
        if (changed) {
          updatedJobs += 1
          if (!dryRun) {
            await Job.replaceOne({ _id: doc._id }, next, { strict: false })
          }
        }
      }
      if (!dryRun && !rollback) {
        try {
          await Job.syncIndexes()
          syncedIndexes = true
        } catch {
          syncedIndexes = false
        }
      }
    } else {
      const db = readDbJson()
      const jobs = Array.isArray(db.jobs) ? db.jobs : []
      totalJobs = jobs.length

      const nextJobs = jobs.map((job) => {
        const { next, changed } = rollback ? rollbackJobSearchFields(job) : enrichJobSearchFields(job)
        if (changed) updatedJobs += 1
        return next
      })

      if (!dryRun && updatedJobs > 0) {
        db.jobs = nextJobs
        writeDbJson(db)
      }
    }

    return {
      success: true,
      target: !dbPath && isConnected ? 'mongodb' : 'local-json',
      mode: rollback ? 'rollback' : 'apply',
      dryRun: Boolean(dryRun),
      updatedJobs,
      totalJobs,
      syncedMongoIndexes: syncedIndexes,
      indexedFields: [
        'status', 'approvalStatus', 'isActive', 'expiryDate',
        'mode', 'type', 'expLevel', 'location', 'loc',
        'company', 'skills', 'salaryMin', 'salaryMax', 'postedHours'
      ]
    }
  } finally {
    if (prevDbPath !== undefined) process.env.DB_JSON_PATH = prevDbPath
    else delete process.env.DB_JSON_PATH
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === __filename
if (isCli) {
  const args = new Set(process.argv.slice(2))
  const dryRun = args.has('--dry-run')
  const rollback = args.has('--rollback')
  ;(async () => {
    await import('dotenv/config')
    await connectDB().catch(() => {})
    const result = await runPhase6IndexMigration({ dryRun, rollback })
    console.log(JSON.stringify(result, null, 2))
    process.exit(0)
  })().catch((err) => {
    console.error('Phase 6 index migration failed:', err.message)
    process.exit(1)
  })
}
