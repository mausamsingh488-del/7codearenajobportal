import mongoose from 'mongoose'
import { isConnected } from '../config/db.js'
import {
  clean,
  cleanAll,
  stripId,
  NEWEST_FIRST,
  OLDEST_FIRST,
  getLocalCollection,
  saveLocalCollection
} from '../utils/helpers.js'

export function sameId(a, b) {
  return String(a ?? '').trim() === String(b ?? '').trim()
}

export function normalizeIdValue(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const str = String(raw).trim()
  const num = Number(str)
  return Number.isFinite(num) && String(num) === str ? num : str
}

export function buildAnyIdFilter(rawId) {
  const key = normalizeIdValue(rawId)
  if (key === null) return { id: '__invalid__' }
  if (mongoose.Types.ObjectId.isValid(String(key))) {
    return {
      $or: [
        { _id: String(key) },
        { id: key },
        ...(typeof key === 'number' ? [{ id: String(key) }] : [])
      ]
    }
  }
  if (typeof key === 'number') {
    return { id: { $in: [key, String(key)] } }
  }
  return { id: key }
}

/**
 * Shared MongoDB + local db.json resilient list helper.
 */
export async function listCollection(Model, localKey, { query = {}, newest = true } = {}) {
  if (isConnected && Model) {
    try {
      const sort = newest ? NEWEST_FIRST : OLDEST_FIRST
      const rows = cleanAll(await Model.find(query).sort(sort).lean())
      return rows
    } catch (err) {
      console.warn(`[storageService] ${localKey} DB read failed, using fallback:`, err.message)
    }
  }
  return getLocalCollection(localKey)
}

export async function findByAnyId(Model, localKey, rawId) {
  if (isConnected && Model) {
    try {
      const doc = await Model.findOne(buildAnyIdFilter(rawId)).lean()
      if (doc) return clean(doc)
    } catch {}
  }
  const items = getLocalCollection(localKey)
  return items.find((item) => sameId(item.id, rawId) || sameId(item._id, rawId)) || null
}

export async function createInCollection(Model, localKey, payload, { prepend = true } = {}) {
  const docData = stripId(payload)
  if (isConnected && Model) {
    try {
      const created = await Model.create(docData)
      return clean(created)
    } catch (err) {
      console.warn(`[storageService] ${localKey} DB create failed, using fallback:`, err.message)
    }
  }
  const existing = getLocalCollection(localKey)
  const next = prepend ? [docData, ...existing] : [...existing, docData]
  saveLocalCollection(localKey, next)
  return docData
}

export async function updateByAnyId(Model, localKey, rawId, updates) {
  const cleanUpdates = stripId(updates)
  if (isConnected && Model) {
    try {
      const updated = await Model.findOneAndUpdate(
        buildAnyIdFilter(rawId),
        { $set: cleanUpdates },
        { new: true, strict: false }
      ).lean()
      if (updated) return clean(updated)
    } catch {}
  }

  const items = getLocalCollection(localKey)
  const index = items.findIndex((item) => sameId(item.id, rawId) || sameId(item._id, rawId))
  if (index === -1) return null
  items[index] = { ...items[index], ...cleanUpdates }
  saveLocalCollection(localKey, items)
  return items[index]
}

export async function deleteByAnyId(Model, localKey, rawId) {
  let deleted = null
  if (isConnected && Model) {
    try {
      const filter = buildAnyIdFilter(rawId)
      const doc = await Model.findOne(filter).lean()
      if (doc) {
        await Model.deleteOne(filter)
        deleted = clean(doc)
      }
    } catch {}
  }

  const items = getLocalCollection(localKey)
  const index = items.findIndex((item) => sameId(item.id, rawId) || sameId(item._id, rawId))
  if (index !== -1) {
    if (!deleted) deleted = items[index]
    items.splice(index, 1)
    saveLocalCollection(localKey, items)
  }

  return deleted
}
