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

// Resilient User Operations (MongoDB + db.json fallback)
export async function getUserByUid(User, uid) {
  if (isConnected) {
    try {
      const doc = await User.findOne({ uid }).lean()
      if (doc) return clean(doc)
    } catch {}
  }
  const users = getLocalCollection('users')
  const found = users.find(u => u.uid === uid)
  return found ? { ...found } : null
}

export async function getUserByEmail(User, email) {
  if (!email) return null
  const cleanEmail = email.trim().toLowerCase()
  if (isConnected) {
    try {
      const doc = await User.findOne({ email: cleanEmail }).lean()
      if (doc) return clean(doc)
    } catch {}
  }
  const users = getLocalCollection('users')
  const found = users.find(u => (u.email || '').trim().toLowerCase() === cleanEmail)
  return found ? { ...found } : null
}

export async function upsertUser(User, uid, updates) {
  if (isConnected) {
    try {
      const doc = await User.findOneAndUpdate(
        { uid },
        { $set: updates },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      ).lean()
      if (doc) return clean(doc)
    } catch {}
  }
  const users = getLocalCollection('users')
  const idx = users.findIndex(u => u.uid === uid)
  const now = new Date()
  let savedUser = null
  if (idx >= 0) {
    users[idx] = { ...users[idx], ...updates, updatedAt: now }
    savedUser = users[idx]
  } else {
    savedUser = {
      uid,
      role: 'user',
      status: 'approved',
      emailVerified: false,
      photoURL: null,
      companyName: null,
      createdAt: now,
      updatedAt: now,
      ...updates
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
          { email: { $regex: search, $options: 'i' } },
          { companyName: { $regex: search, $options: 'i' } }
        ]
      }
      if (role) query.role = role
      if (status) query.status = status
      const [users, total] = await Promise.all([
        User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        User.countDocuments(query)
      ])
      return { users: cleanAll(users), total }
    } catch {}
  }

  let users = getLocalCollection('users')
  if (search) {
    const s = search.toLowerCase()
    users = users.filter(u =>
      (u.name || '').toLowerCase().includes(s) ||
      (u.email || '').toLowerCase().includes(s) ||
      (u.companyName || '').toLowerCase().includes(s)
    )
  }
  if (role) users = users.filter(u => u.role === role)
  if (status) users = users.filter(u => u.status === status)

  const total = users.length
  const paged = users.slice(skip, skip + limit)
  return { users: paged, total }
}

export async function removeUser(User, uid) {
  if (isConnected) {
    try {
      await User.findOneAndDelete({ uid })
    } catch {}
  }
  const users = getLocalCollection('users')
  const filtered = users.filter(u => u.uid !== uid)
  saveLocalCollection('users', filtered)
  return true
}

