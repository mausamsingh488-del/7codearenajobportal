import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isConnected } from '../config/db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_FILE = path.join(__dirname, '..', 'data', 'db.json')

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

export const NEWEST_FIRST = { _id: -1 }
export const OLDEST_FIRST = { _id: 1 }

export function readDbJson() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'))
    }
  } catch (err) {
    console.error('Error reading db.json:', err.message)
  }
  return {}
}

export function writeDbJson(data) {
  try {
    if (fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8')
    }
  } catch (err) {
    console.error('Error writing db.json:', err.message)
  }
}

export function getLocalCollection(key) {
  const db = readDbJson()
  return db[key] || []
}

export function saveLocalCollection(key, items) {
  const db = readDbJson()
  db[key] = items
  writeDbJson(db)
}

export async function getSetting(Setting, key, fallback) {
  if (isConnected) {
    try {
      const doc = await Setting.findOne({ key }).lean()
      if (doc) return doc.value
    } catch (err) {
      console.warn(`[getSetting] Mongoose error, falling back to db.json:`, err.message)
    }
  }
  const db = readDbJson()
  if (key === 'savedJobs') return db.savedJobs || fallback || []
  if (key === 'profile') return db.profile || fallback || {}
  if (key === 'company') return db.company || fallback || {}
  if (key === 'jobFilters') return db.jobFilters || fallback || {}
  return db[key] !== undefined ? db[key] : fallback
}

export async function setSetting(Setting, key, value) {
  if (isConnected) {
    try {
      await Setting.updateOne({ key }, { $set: { key, value } }, { upsert: true })
      return value
    } catch (err) {
      console.warn(`[setSetting] Mongoose error, falling back to db.json:`, err.message)
    }
  }
  const db = readDbJson()
  db[key] = value
  writeDbJson(db)
  return value
}

export const clean = (doc) => {
  if (!doc) return doc
  const o = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc }
  delete o._id
  delete o.__v
  return o
}

export const cleanAll = (docs) => (docs || []).map(clean)

export const stripId = (body = {}) => {
  const { _id, ...rest } = body
  return rest
}
