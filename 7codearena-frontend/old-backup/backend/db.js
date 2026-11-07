import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Locate db.json from 7codearena-backend/data/db.json or local fallback
const candidatePaths = [
  path.resolve(__dirname, '../../7codearena-backend/data/db.json'),
  path.resolve(__dirname, '../data/db.json'),
  path.resolve(__dirname, './data/db.json'),
  path.resolve(process.cwd(), '7codearena-backend/data/db.json'),
  path.resolve(process.cwd(), '../7codearena-backend/data/db.json')
]

let dataFilePath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[0]

let cache = null

function loadData() {
  if (cache) return cache
  try {
    if (fs.existsSync(dataFilePath)) {
      cache = JSON.parse(fs.readFileSync(dataFilePath, 'utf8'))
    } else {
      cache = {}
    }
  } catch (err) {
    console.error('[DB] Error loading db.json:', err.message)
    cache = {}
  }

  // Normalize field aliases
  if (!cache.savedJobIds && Array.isArray(cache.savedJobs)) {
    cache.savedJobIds = [...cache.savedJobs]
  }
  if (!cache.assessmentSubmissions && Array.isArray(cache.submissions)) {
    cache.assessmentSubmissions = [...cache.submissions]
  }
  if (!cache.savedJobs && Array.isArray(cache.savedJobIds)) {
    cache.savedJobs = [...cache.savedJobIds]
  }
  if (!cache.submissions && Array.isArray(cache.assessmentSubmissions)) {
    cache.submissions = [...cache.assessmentSubmissions]
  }

  return cache
}

function persistData(data) {
  cache = data
  try {
    const dir = path.dirname(dataFilePath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(dataFilePath, JSON.stringify(data, null, 2), 'utf8')
  } catch (err) {
    console.error('[DB] Error persisting db.json:', err.message)
  }
}

export const db = {
  get: () => {
    return loadData()
  },
  update: (updater) => {
    const current = loadData()
    const updated = typeof updater === 'function' ? updater(current) : updater
    if (updated) {
      if (updated.savedJobIds && !updated.savedJobs) updated.savedJobs = [...updated.savedJobIds]
      if (updated.assessmentSubmissions && !updated.submissions) updated.submissions = [...updated.assessmentSubmissions]
      persistData(updated)
    }
    return updated || current
  }
}

