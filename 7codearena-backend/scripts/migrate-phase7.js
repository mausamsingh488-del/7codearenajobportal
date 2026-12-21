import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectDB, isConnected } from '../config/db.js'
import { JobAlert, Notification, Resume } from '../models/index.js'
import { readDbJson, writeDbJson } from '../utils/helpers.js'

const __filename = fileURLToPath(import.meta.url)

function applySnapshot(record, defaults = {}) {
  if (record._phase7Snapshot) return { next: record, changed: false }
  const addedKeys = []
  const prevValues = {}
  const next = { ...record }
  let changed = false

  for (const [key, val] of Object.entries(defaults)) {
    if (next[key] === undefined) {
      addedKeys.push(key)
      next[key] = val
      changed = true
    } else if (next[key] === null && val !== null) {
      prevValues[key] = next[key]
      next[key] = val
      changed = true
    }
  }

  if (changed) {
    next._phase7Snapshot = { addedKeys, prevValues }
  }
  return { next, changed }
}

function rollbackSnapshot(record) {
  if (!record?._phase7Snapshot) return { next: record, changed: false }
  const { addedKeys = [], prevValues = {} } = record._phase7Snapshot
  const restored = { ...record }
  for (const key of addedKeys) delete restored[key]
  for (const [k, v] of Object.entries(prevValues)) restored[k] = v
  delete restored._phase7Snapshot
  return { next: restored, changed: true }
}

function deriveStorageFields(resume) {
  const defaults = { storageProvider: resume.fileUrl ? 'local' : null, storageKey: null }
  if (!resume.storageKey && resume.fileUrl) {
    const cleanUrl = String(resume.fileUrl)
    const match = cleanUrl.match(/\/(?:uploads|api\/files)\/([^/]+\/[^/]+)$/)
    if (match) defaults.storageKey = match[1]
  }
  return defaults
}

export async function runPhase7Migration({ dryRun = false, rollback = false, dbPath = null } = {}) {
  const prevDbPath = process.env.DB_JSON_PATH
  if (dbPath) process.env.DB_JSON_PATH = path.resolve(dbPath)

  try {
    let updatedNotifications = 0
    let updatedJobAlerts = 0
    let updatedResumes = 0
    const useMongo = !dbPath && isConnected

    if (useMongo) {
      const [notifs, alerts, resumes] = await Promise.all([
        Notification.find({}).lean(),
        JobAlert.find({}).lean(),
        Resume.find({}).lean()
      ])

      for (const doc of notifs) {
        const { next, changed } = rollback
          ? rollbackSnapshot(doc)
          : applySnapshot(doc, { type: 'general', dedupKey: doc.dedupKey ?? null })
        if (changed) {
          updatedNotifications += 1
          if (!dryRun) await Notification.replaceOne({ _id: doc._id }, next, { strict: false })
        }
      }

      for (const doc of alerts) {
        const { next, changed } = rollback
          ? rollbackSnapshot(doc)
          : applySnapshot(doc, { lastMatchedJobIds: [], lastNotifiedAt: null })
        if (changed) {
          updatedJobAlerts += 1
          if (!dryRun) await JobAlert.replaceOne({ _id: doc._id }, next, { strict: false })
        }
      }

      for (const doc of resumes) {
        const { next, changed } = rollback
          ? rollbackSnapshot(doc)
          : applySnapshot(doc, deriveStorageFields(doc))
        if (changed) {
          updatedResumes += 1
          if (!dryRun) await Resume.replaceOne({ _id: doc._id }, next, { strict: false })
        }
      }

      if (!dryRun && !rollback) {
        await Promise.allSettled([Notification.syncIndexes(), JobAlert.syncIndexes(), Resume.syncIndexes()])
      }
    } else {
      const db = readDbJson()
      const nextNotifications = (db.notifications || []).map((doc) => {
        const { next, changed } = rollback
          ? rollbackSnapshot(doc)
          : applySnapshot(doc, { type: 'general', dedupKey: doc.dedupKey ?? null })
        if (changed) updatedNotifications += 1
        return next
      })
      const nextAlerts = (db.jobAlerts || []).map((doc) => {
        const { next, changed } = rollback
          ? rollbackSnapshot(doc)
          : applySnapshot(doc, { lastMatchedJobIds: [], lastNotifiedAt: null })
        if (changed) updatedJobAlerts += 1
        return next
      })
      const nextResumes = (db.resumes || []).map((doc) => {
        const { next, changed } = rollback
          ? rollbackSnapshot(doc)
          : applySnapshot(doc, deriveStorageFields(doc))
        if (changed) updatedResumes += 1
        return next
      })

      if (!dryRun && (updatedNotifications || updatedJobAlerts || updatedResumes)) {
        writeDbJson({
          ...db,
          notifications: nextNotifications,
          jobAlerts: nextAlerts,
          resumes: nextResumes
        })
      }
    }

    return {
      success: true,
      target: useMongo ? 'mongodb' : 'local-json',
      mode: rollback ? 'rollback' : 'apply',
      dryRun: Boolean(dryRun),
      updatedNotifications,
      updatedJobAlerts,
      updatedResumes,
      recordsDeleted: 0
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
    const result = await runPhase7Migration({ dryRun, rollback })
    console.log(JSON.stringify(result, null, 2))
    process.exit(0)
  })().catch((err) => {
    console.error('Phase 7 migration failed:', err.message)
    process.exit(1)
  })
}
