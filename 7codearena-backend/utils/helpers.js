import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { isConnected } from '../config/db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_DATA_FILE = path.join(__dirname, '..', 'data', 'db.json')
const getDataFile = () => process.env.DB_JSON_PATH || DEFAULT_DATA_FILE

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

export const NEWEST_FIRST = { _id: -1 }
export const OLDEST_FIRST = { _id: 1 }

export function readDbJson() {
  try {
    const file = getDataFile()
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf-8'))
    }
  } catch (err) {
    console.error('Error reading db.json:', err.message)
  }
  return {}
}

export function writeDbJson(data) {
  try {
    const file = getDataFile()
    if (fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8')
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

function buildUserLookup(uidOrId) {
  const key = String(uidOrId || '').trim()
  if (!key) return { uid: '' }
  if (mongoose.Types.ObjectId.isValid(key)) {
    return { $or: [{ uid: key }, { _id: key }] }
  }
  return { uid: key }
}

// Resilient User Operations (MongoDB + db.json fallback)
export async function getUserByUid(User, uid) {
  if (isConnected) {
    try {
      const doc = await User.findOne(buildUserLookup(uid)).lean()
      if (doc) return { ...clean(doc), _id: String(doc._id), uid: doc.uid || String(doc._id) }
    } catch {}
  }
  const users = getLocalCollection('users')
  const found = users.find(u => String(u.uid) === String(uid) || (u._id && String(u._id) === String(uid)))
  return found ? { ...found } : null
}

export async function getUserByEmail(User, email) {
  if (!email) return null
  const cleanEmail = email.trim().toLowerCase()
  if (isConnected) {
    try {
      const doc = await User.findOne({ $or: [{ email: cleanEmail }, { emailId: cleanEmail }] }).lean()
      if (doc) return { ...clean(doc), _id: String(doc._id), uid: doc.uid || String(doc._id) }
    } catch {}
  }
  const users = getLocalCollection('users')
  const found = users.find(u => ((u.email || u.emailId || '').trim().toLowerCase()) === cleanEmail)
  return found ? { ...found } : null
}

export async function upsertUser(User, uid, updates) {
  const normalizedUpdates = { ...updates }
  if (normalizedUpdates.email && !normalizedUpdates.emailId) {
    normalizedUpdates.emailId = normalizedUpdates.email.trim().toLowerCase()
  }
  if (isConnected) {
    try {
      const existing = await User.findOne(buildUserLookup(uid)).lean()
      const targetFilter = existing ? { _id: existing._id } : { uid }
      const doc = await User.findOneAndUpdate(
        targetFilter,
        { $set: normalizedUpdates },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      ).lean()
      if (doc) return { ...clean(doc), _id: String(doc._id), uid: doc.uid || String(doc._id) }
    } catch {}
  }
  const users = getLocalCollection('users')
  const idx = users.findIndex(u => String(u.uid) === String(uid) || (u._id && String(u._id) === String(uid)))
  const now = new Date()
  let savedUser = null
  if (idx >= 0) {
    users[idx] = { ...users[idx], ...normalizedUpdates, updatedAt: now }
    savedUser = users[idx]
  } else {
    savedUser = {
      uid,
      role: 'user',
      permissions: [],
      status: 'approved',
      emailVerified: false,
      photoURL: null,
      companyName: null,
      createdAt: now,
      updatedAt: now,
      ...normalizedUpdates
    }
    users.push(savedUser)
  }
  saveLocalCollection('users', users)
  return savedUser
}

export async function queryUsers(User, { search = '', role, status, skip = 0, limit = 50 }) {
  if (isConnected) {
    try {
      const query = {}
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { username: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { emailId: { $regex: search, $options: 'i' } },
          { companyName: { $regex: search, $options: 'i' } }
        ]
      }
      if (role) {
        query.role = role === 'superadmin' || role === 'super_admin'
          ? { $in: ['superadmin', 'super_admin'] }
          : role
      }
      if (status) query.status = status
      const [users, total] = await Promise.all([
        User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        User.countDocuments(query)
      ])
      const mapped = users.map(u => ({
        ...clean(u),
        _id: String(u._id),
        uid: u.uid || String(u._id),
        email: u.email || u.emailId || '',
        name: u.name || u.username || 'User',
        permissions: Array.isArray(u.permissions) ? u.permissions : []
      }))
      return { users: mapped, total }
    } catch {}
  }

  let users = getLocalCollection('users')
  if (search) {
    const s = search.toLowerCase()
    users = users.filter(u =>
      (u.name || '').toLowerCase().includes(s) ||
      (u.username || '').toLowerCase().includes(s) ||
      (u.email || u.emailId || '').toLowerCase().includes(s) ||
      (u.companyName || '').toLowerCase().includes(s)
    )
  }
  if (role) {
    users = users.filter(u =>
      role === 'superadmin' || role === 'super_admin'
        ? (u.role === 'superadmin' || u.role === 'super_admin')
        : u.role === role
    )
  }
  if (status) users = users.filter(u => u.status === status)

  const total = users.length
  const paged = users.slice(skip, skip + limit)
  return { users: paged, total }
}

export async function removeUser(User, uid) {
  if (isConnected) {
    try {
      await User.findOneAndDelete(buildUserLookup(uid))
    } catch {}
  }
  const users = getLocalCollection('users')
  const filtered = users.filter(u => String(u.uid) !== String(uid) && String(u._id) !== String(uid))
  saveLocalCollection('users', filtered)
  return true
}

export async function recordAuditLog(AuditLog, entry) {
  const payload = {
    user: entry.user || null,
    action: entry.action || 'ADMIN_ACTION',
    emailId: entry.emailId || '',
    username: entry.username || '',
    ip: entry.ip || '127.0.0.1',
    userAgent: entry.userAgent || '',
    success: entry.success !== false,
    reason: entry.reason || '',
    metadata: entry.metadata || {},
    createdAt: new Date().toISOString()
  }
  if (isConnected && AuditLog) {
    try {
      await AuditLog.create(payload)
      return payload
    } catch {}
  }
  const logs = getLocalCollection('auditLogs')
  saveLocalCollection('auditLogs', [payload, ...logs].slice(0, 500))
  return payload
}

