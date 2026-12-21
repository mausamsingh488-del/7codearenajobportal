import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectDB, isConnected } from '../config/db.js'
import { Application, Company, CompanyReview, Notification, Submission } from '../models/index.js'
import { readDbJson, writeDbJson } from '../utils/helpers.js'

const __filename = fileURLToPath(import.meta.url)

const PHASE8_INDEX_MODELS = [
  { name: 'Notification', model: Notification, indexes: ['dedupKey_1'] },
  { name: 'Company', model: Company, indexes: ['ownerUid_1_status_1', 'verified_1_status_1_createdAt_-1'] },
  { name: 'CompanyReview', model: CompanyReview, indexes: ['company_1_createdAt_-1'] },
  { name: 'Application', model: Application, indexes: ['email_1_createdAt_-1', 'companyOwnerUid_1_status_1_createdAt_-1'] },
  { name: 'Submission', model: Submission, indexes: ['candidateId_1_submittedAt_-1'] }
]

export async function runPhase8IndexMigration({ dryRun = false, rollback = false, dbPath = null } = {}) {
  const prevDbPath = process.env.DB_JSON_PATH
  if (dbPath) process.env.DB_JSON_PATH = path.resolve(dbPath)

  try {
    const useMongo = !dbPath && isConnected
    const syncedModels = []
    const rolledBackIndexes = []

    if (useMongo) {
      if (rollback) {
        for (const item of PHASE8_INDEX_MODELS) {
          for (const indexName of item.indexes) {
            if (!dryRun) {
              await item.model.collection.dropIndex(indexName).catch(() => {})
            }
            rolledBackIndexes.push(`${item.name}.${indexName}`)
          }
        }
      } else {
        for (const item of PHASE8_INDEX_MODELS) {
          if (!dryRun) {
            await item.model.syncIndexes()
          }
          syncedModels.push(item.name)
        }
      }
    } else {
      const db = readDbJson()
      if (!dryRun) {
        if (rollback) {
          const next = { ...db }
          delete next._phase8Indexes
          writeDbJson(next)
        } else {
          writeDbJson({
            ...db,
            _phase8Indexes: {
              appliedAt: new Date().toISOString(),
              models: PHASE8_INDEX_MODELS.map((m) => m.name)
            }
          })
        }
      }
      if (rollback) {
        rolledBackIndexes.push(...PHASE8_INDEX_MODELS.flatMap((m) => m.indexes.map((i) => `${m.name}.${i}`)))
      } else {
        syncedModels.push(...PHASE8_INDEX_MODELS.map((m) => m.name))
      }
    }

    return {
      success: true,
      target: useMongo ? 'mongodb' : 'local-json',
      mode: rollback ? 'rollback' : 'apply',
      dryRun: Boolean(dryRun),
      syncedModels,
      rolledBackIndexes,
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
    const result = await runPhase8IndexMigration({ dryRun, rollback })
    console.log(JSON.stringify(result, null, 2))
    process.exit(0)
  })().catch((err) => {
    console.error('Phase 8 index migration failed:', err.message)
    process.exit(1)
  })
}
