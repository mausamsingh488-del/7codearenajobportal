import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectDB, isConnected } from '../config/db.js'
import * as models from '../models/index.js'
import { cleanAll, readDbJson, writeDbJson } from '../utils/helpers.js'
import { scanAndFlagOrphanedApplications } from '../services/integrityService.js'

const __filename = fileURLToPath(import.meta.url)

function normalizeJobObject(job) {
  const addedKeys = []
  const prevValues = {}
  const next = { ...job }

  const pairs = [
    ['location', 'loc'],
    ['workMode', 'mode'],
    ['employmentType', 'type'],
    ['description', 'desc']
  ]

  let changed = false
  for (const [canonical, alias] of pairs) {
    if ((next[canonical] === undefined || next[canonical] === '') && next[alias] !== undefined && next[alias] !== '') {
      if (next[canonical] === undefined) addedKeys.push(canonical)
      else prevValues[canonical] = next[canonical]
      next[canonical] = next[alias]
      changed = true
    }
    if ((next[alias] === undefined || next[alias] === '') && next[canonical] !== undefined && next[canonical] !== '') {
      if (next[alias] === undefined) addedKeys.push(alias)
      else prevValues[alias] = next[alias]
      next[alias] = next[canonical]
      changed = true
    }
  }

  if (next.ownerUid === undefined && next.createdBy) {
    addedKeys.push('ownerUid')
    next.ownerUid = next.createdBy
    changed = true
  }

  if (changed && !next._phase2Snapshot) {
    addedKeys.push('phase2Migrated')
    next.phase2Migrated = true
    next._phase2Snapshot = {
      addedKeys,
      prevValues
    }
  }

  return { next, changed }
}

function rollbackJobObject(job) {
  if (!job?._phase2Snapshot) return { next: job, changed: false }
  const { addedKeys = [], prevValues = {} } = job._phase2Snapshot
  const restored = { ...job }
  for (const key of addedKeys) {
    delete restored[key]
  }
  for (const [k, v] of Object.entries(prevValues)) {
    restored[k] = v
  }
  delete restored._phase2Snapshot
  delete restored.phase2Migrated
  return { next: restored, changed: true }
}

export async function syncAllModelIndexes() {
  if (!isConnected) return []
  const synced = []
  for (const [name, model] of Object.entries(models)) {
    if (model && typeof model.syncIndexes === 'function') {
      try {
        await model.syncIndexes()
        synced.push(name)
      } catch {
        // Non-fatal index notice during partial collections
      }
    }
  }
  return synced
}

export async function runPhase2Migration({ dryRun = false, rollback = false, dbPath = null } = {}) {
  const prevEnvDbPath = process.env.DB_JSON_PATH
  if (dbPath) process.env.DB_JSON_PATH = path.resolve(dbPath)

  try {
    const summary = {
      mode: rollback ? 'rollback' : 'apply',
      dryRun: Boolean(dryRun),
      target: isConnected ? 'mongodb' : 'local-json',
      jobsNormalized: 0,
      jobsRolledBack: 0,
      orphansDetected: 0,
      orphansReverted: 0,
      indexesSynced: [],
      recordsDeleted: 0,
      timestamp: new Date().toISOString()
    }

    if (rollback) {
      if (isConnected) {
        const docs = cleanAll(await models.Job.find({ _phase2Snapshot: { $exists: true } }).lean())
        for (const doc of docs) {
          const { next, changed } = rollbackJobObject(doc)
          if (changed) {
            summary.jobsRolledBack += 1
            if (!dryRun) {
              await models.Job.replaceOne({ _id: doc._id }, next, { strict: false })
            }
          }
        }
        const flaggedApps = cleanAll(await models.Application.find({ _phase2OrphanFlagged: true }).lean())
        summary.orphansReverted = flaggedApps.length
        if (!dryRun && flaggedApps.length > 0) {
          await models.Application.updateMany(
            { _phase2OrphanFlagged: true },
            { $unset: { isOrphaned: '', jobDeleted: '', jobDeletedAt: '', _phase2OrphanFlagged: '' } },
            { strict: false }
          )
        }
        return summary
      }

      const db = readDbJson()
      const jobs = Array.isArray(db.jobs) ? db.jobs : []
      const nextJobs = jobs.map((j) => {
        const { next, changed } = rollbackJobObject(j)
        if (changed) summary.jobsRolledBack += 1
        return next
      })
      const apps = Array.isArray(db.applications) ? db.applications : []
      const nextApps = apps.map((a) => {
        if (!a._phase2OrphanFlagged) return a
        summary.orphansReverted += 1
        const copy = { ...a }
        delete copy.isOrphaned
        delete copy.jobDeleted
        delete copy.jobDeletedAt
        delete copy._phase2OrphanFlagged
        return copy
      })
      if (!dryRun) {
        writeDbJson({
          ...db,
          jobs: nextJobs,
          applications: nextApps,
          _phase2Migration: { status: 'rolled_back', rolledBackAt: summary.timestamp }
        })
      }
      return summary
    }

    // APPLY MODE
    if (isConnected) {
      summary.indexesSynced = await syncAllModelIndexes()
      const docs = cleanAll(await models.Job.find().lean())
      for (const doc of docs) {
        const { next, changed } = normalizeJobObject(doc)
        if (changed) {
          summary.jobsNormalized += 1
          if (!dryRun) {
            await models.Job.updateOne({ id: doc.id }, { $set: next }, { strict: false })
          }
        }
      }
      const orphanRes = await scanAndFlagOrphanedApplications({ dryRun })
      summary.orphansDetected = orphanRes.orphansFlagged
      return summary
    }

    const db = readDbJson()
    const jobs = Array.isArray(db.jobs) ? db.jobs : []
    const jobKeys = new Set(jobs.flatMap((j) => [j.id, j._id].filter((v) => v !== undefined && v !== null).map(String)))

    const nextJobs = jobs.map((j) => {
      const { next, changed } = normalizeJobObject(j)
      if (changed) summary.jobsNormalized += 1
      return next
    })

    const apps = Array.isArray(db.applications) ? db.applications : []
    const nowIso = new Date().toISOString()
    const nextApps = apps.map((a) => {
      const jKey = String(a.jobId ?? a.job ?? '')
      if (jKey && !jobKeys.has(jKey) && !a.isOrphaned) {
        summary.orphansDetected += 1
        if (dryRun) return a
        return {
          ...a,
          isOrphaned: true,
          jobDeleted: true,
          jobDeletedAt: a.jobDeletedAt || nowIso,
          _phase2OrphanFlagged: true
        }
      }
      return a
    })

    if (!dryRun) {
      writeDbJson({
        ...db,
        jobs: nextJobs,
        applications: nextApps,
        _phase2Migration: { status: 'applied', appliedAt: summary.timestamp }
      })
    }
    return summary
  } finally {
    if (prevEnvDbPath === undefined) delete process.env.DB_JSON_PATH
    else process.env.DB_JSON_PATH = prevEnvDbPath
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)

if (isMainModule) {
  const args = new Set(process.argv.slice(2))
  const dryRun = args.has('--dry-run')
  const rollback = args.has('--rollback')
  const localOnly = args.has('--local-only')

  ;(async () => {
    await import('dotenv/config')
    if (!localOnly) {
      try {
        await connectDB()
      } catch {
        // Fallback to local JSON store cleanly when MongoDB is unreachable
      }
    }
    const result = await runPhase2Migration({ dryRun, rollback })
    console.log(JSON.stringify({ ok: true, migration: result }, null, 2))
    process.exit(0)
  })().catch((err) => {
    console.error('Migration failed:', err?.message || err)
    process.exit(1)
  })
}
