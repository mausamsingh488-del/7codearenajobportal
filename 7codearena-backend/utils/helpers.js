export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// Original data lists some collections newest-first (unshift) and others oldest-first (push).
export const NEWEST_FIRST = { _id: -1 }
export const OLDEST_FIRST = { _id: 1 }

export async function getSetting(Setting, key, fallback) {
  const doc = await Setting.findOne({ key }).lean()
  return doc ? doc.value : fallback
}

export async function setSetting(Setting, key, value) {
  await Setting.updateOne({ key }, { $set: { key, value } }, { upsert: true })
  return value
}

export const clean = (doc) => {
  if (!doc) return doc
  const o = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc }
  delete o._id
  delete o.__v
  return o
}

export const cleanAll = (docs) => docs.map(clean)

// Never let a client overwrite internal identifiers through request bodies
export const stripId = (body = {}) => {
  const { _id, ...rest } = body
  return rest
}
