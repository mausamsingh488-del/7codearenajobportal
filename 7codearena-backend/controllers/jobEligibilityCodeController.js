import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { Job, JobEligibilityCode } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

function sameId(a, b) {
  return String(a ?? '').trim() === String(b ?? '').trim()
}

function normalizeJobKey(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const num = Number(raw)
  return Number.isFinite(num) && String(num) === String(raw).trim() ? num : String(raw).trim()
}

function buildCodeFilter(codeId) {
  if (mongoose.Types.ObjectId.isValid(codeId)) {
    return { $or: [{ id: codeId }, { _id: codeId }] }
  }
  const num = Number(codeId)
  if (Number.isFinite(num) && String(num) === String(codeId).trim()) {
    return { id: { $in: [num, String(num)] } }
  }
  return { id: codeId }
}

async function findJobSafe(rawJobId) {
  const key = normalizeJobKey(rawJobId)
  if (key === null) return null

  if (isConnected) {
    try {
      const candidates = typeof key === 'number' ? [key, String(key)] : [key]
      const or = [{ id: { $in: candidates } }]
      if (mongoose.Types.ObjectId.isValid(String(key))) {
        or.push({ _id: String(key) })
      }
      const doc = await Job.findOne({ $or: or }).lean()
      if (doc) return clean(doc)
    } catch {}
  }

  return getLocalCollection('jobs').find((j) => sameId(j.id, key) || sameId(j._id, key)) || null
}

async function generateUniqueCodeString(existingCodesSet) {
  for (let i = 0; i < 20; i += 1) {
    const code = crypto.randomBytes(6).toString('hex').toUpperCase()
    if (existingCodesSet.has(code)) continue
    if (isConnected) {
      const exists = await JobEligibilityCode.exists({ code }).catch(() => false)
      if (exists) continue
    }
    existingCodesSet.add(code)
    return code
  }
  throw new Error('Could not generate a unique eligibility code')
}

export async function consumeEligibilityCode({ jobId, code, userId }) {
  const normalizedCode = String(code || '').trim().toUpperCase()
  if (!normalizedCode) return { valid: false, message: 'Eligibility code is required.' }

  let record = null
  if (isConnected) {
    try {
      record = await JobEligibilityCode.findOne({ code: normalizedCode })
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const localIdx = localCodes.findIndex(
    (c) => String(c.code || '').toUpperCase() === normalizedCode
  )
  const effective = record ? clean(record) : (localIdx !== -1 ? localCodes[localIdx] : null)

  if (!effective || !sameId(effective.job, jobId)) {
    return { valid: false, message: 'Invalid eligibility code for this job.' }
  }
  if (effective.status === 'REVOKED' || effective.isActive === false) {
    return { valid: false, message: 'This eligibility code has been revoked.' }
  }
  if (effective.isUsed || effective.status === 'USED') {
    return { valid: false, message: 'This eligibility code has already been used.' }
  }
  if (effective.expiresAt && new Date(effective.expiresAt) < new Date()) {
    return { valid: false, message: 'This eligibility code has expired.' }
  }

  const updates = {
    isUsed: true,
    status: 'USED',
    usedBy: userId || null,
    usedAt: new Date().toISOString()
  }

  if (record) {
    await JobEligibilityCode.updateOne({ _id: record._id }, { $set: updates }).catch(() => {})
  }
  if (localIdx !== -1) {
    localCodes[localIdx] = { ...localCodes[localIdx], ...updates }
    saveLocalCollection('jobEligibilityCodes', localCodes)
  }

  return { valid: true, message: 'Eligibility code verified and applied.', code: normalizedCode }
}

// POST /jobEligibilityCode/verify
export const verifyCode = wrap(async (req, res) => {
  const { jobId, code } = req.body || {}
  if (!jobId) {
    return res.status(400).json({ success: false, error: 'Job ID is required' })
  }
  if (!code || !String(code).trim()) {
    return res.status(400).json({ success: false, error: 'Eligibility code is required' })
  }

  const job = await findJobSafe(jobId)
  if (!job) {
    return res.status(404).json({ success: false, valid: false, message: 'Job not found.' })
  }

  const isClosed = job.isActive === false || ['closed', 'expired'].includes((job.status || '').toLowerCase())
  if (isClosed) {
    return res.status(200).json({ success: true, valid: false, message: 'This job is currently closed.' })
  }

  const normalizedCode = String(code).trim().toUpperCase()
  let record = null
  if (isConnected) {
    try {
      const doc = await JobEligibilityCode.findOne({ code: normalizedCode }).lean()
      if (doc) record = clean(doc)
    } catch {}
  }
  if (!record) {
    record =
      getLocalCollection('jobEligibilityCodes').find(
        (c) => String(c.code || '').toUpperCase() === normalizedCode
      ) || null
  }

  if (!record || !sameId(record.job, job.id ?? job._id)) {
    return res.status(200).json({ success: true, valid: false, message: 'Invalid eligibility code.' })
  }
  if (record.status === 'REVOKED' || record.isActive === false) {
    return res.status(200).json({ success: true, valid: false, message: 'This eligibility code has been revoked.' })
  }
  if (record.isUsed || record.status === 'USED') {
    return res.status(200).json({ success: true, valid: false, message: 'This eligibility code has already been used.' })
  }
  if (record.expiresAt && new Date(record.expiresAt) < new Date()) {
    return res.status(200).json({ success: true, valid: false, message: 'This eligibility code has expired.' })
  }

  return res.status(200).json({
    success: true,
    valid: true,
    message: 'Eligibility code is valid!',
    eligibilityCode: record
  })
})

// POST /jobEligibilityCode/generate
export const generateCodes = wrap(async (req, res) => {
  const { jobId, quantity = 1, expiresAt = null, issuedTo = null, notes = null } = req.body || {}
  if (!jobId) {
    return res.status(400).json({ success: false, error: 'Job ID is required' })
  }

  const job = await findJobSafe(jobId)
  if (!job) {
    return res.status(404).json({ success: false, error: 'Job not found' })
  }

  const qty = Math.min(100, Math.max(1, parseInt(quantity, 10) || 1))
  const localCodes = getLocalCollection('jobEligibilityCodes')
  let maxId = localCodes.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0)
  const existingSet = new Set(localCodes.map((c) => String(c.code || '').toUpperCase()))

  const createdList = []
  for (let i = 0; i < qty; i += 1) {
    maxId += 1
    const codeStr = await generateUniqueCodeString(existingSet)
    const entry = {
      id: maxId,
      job: job.id ?? job._id,
      code: codeStr,
      issuedTo: issuedTo || null,
      expiresAt: expiresAt || null,
      notes: notes || null,
      isActive: true,
      isUsed: false,
      usedBy: null,
      usedAt: null,
      status: 'ACTIVE',
      createdAt: new Date().toISOString()
    }
    if (isConnected) {
      try {
        const doc = await JobEligibilityCode.create(entry)
        createdList.push(clean(doc))
        continue
      } catch {}
    }
    createdList.push(entry)
  }

  saveLocalCollection('jobEligibilityCodes', [...createdList, ...localCodes])

  return res.status(201).json({
    success: true,
    message: `${createdList.length} eligibility code(s) generated successfully`,
    count: createdList.length,
    codes: createdList
  })
})

// GET /jobEligibilityCode/job/:jobId
export const getCodesByJob = wrap(async (req, res) => {
  const jobKey = normalizeJobKey(req.params.jobId)
  if (jobKey === null) {
    return res.status(400).json({ success: false, error: 'Job ID is required' })
  }

  let codes = []
  if (isConnected) {
    try {
      const candidates = typeof jobKey === 'number' ? [jobKey, String(jobKey)] : [jobKey]
      codes = cleanAll(
        await JobEligibilityCode.find({ job: { $in: candidates } }).sort(NEWEST_FIRST).lean()
      )
    } catch {
      codes = getLocalCollection('jobEligibilityCodes').filter((c) => sameId(c.job, jobKey))
    }
  } else {
    codes = getLocalCollection('jobEligibilityCodes').filter((c) => sameId(c.job, jobKey))
  }

  res.status(200).json({ success: true, count: codes.length, codes })
})

// GET /jobEligibilityCode/:codeId
export const getCode = wrap(async (req, res) => {
  const { codeId } = req.params
  let codeDoc = null
  if (isConnected) {
    try {
      const doc = await JobEligibilityCode.findOne(buildCodeFilter(codeId)).lean()
      if (doc) codeDoc = clean(doc)
    } catch {}
  }
  if (!codeDoc) {
    codeDoc =
      getLocalCollection('jobEligibilityCodes').find(
        (c) => sameId(c.id, codeId) || sameId(c._id, codeId) || sameId(c.code, codeId)
      ) || null
  }
  if (!codeDoc) {
    return res.status(404).json({ success: false, error: 'Eligibility code not found' })
  }
  res.status(200).json({ success: true, code: codeDoc })
})

// PUT /jobEligibilityCode/update/:codeId
export const updateCode = wrap(async (req, res) => {
  const { codeId } = req.params
  const { expiresAt, notes, issuedTo } = req.body || {}
  const updates = {}
  if (expiresAt !== undefined) updates.expiresAt = expiresAt
  if (notes !== undefined) updates.notes = notes
  if (issuedTo !== undefined) updates.issuedTo = issuedTo

  if (isConnected) {
    try {
      const doc = await JobEligibilityCode.findOneAndUpdate(
        buildCodeFilter(codeId),
        { $set: updates },
        { new: true }
      ).lean()
      if (doc) return res.status(200).json({ success: true, code: clean(doc) })
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const idx = localCodes.findIndex((c) => sameId(c.id, codeId) || sameId(c._id, codeId))
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Eligibility code not found' })
  }
  localCodes[idx] = { ...localCodes[idx], ...updates }
  saveLocalCollection('jobEligibilityCodes', localCodes)
  return res.status(200).json({ success: true, code: localCodes[idx] })
})

// DELETE /jobEligibilityCode/delete/:codeId
export const deleteCode = wrap(async (req, res) => {
  const { codeId } = req.params
  let deleted = false
  if (isConnected) {
    try {
      const resDel = await JobEligibilityCode.deleteOne(buildCodeFilter(codeId))
      if (resDel.deletedCount > 0) deleted = true
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const next = localCodes.filter((c) => !sameId(c.id, codeId) && !sameId(c._id, codeId))
  if (next.length !== localCodes.length) {
    saveLocalCollection('jobEligibilityCodes', next)
    deleted = true
  }

  if (!deleted) {
    return res.status(404).json({ success: false, error: 'Eligibility code not found' })
  }
  return res.status(200).json({ success: true, message: 'Eligibility code deleted successfully', id: codeId })
})

// PATCH /jobEligibilityCode/revoke/:codeId
export const revokeCode = wrap(async (req, res) => {
  const { codeId } = req.params
  const updates = { status: 'REVOKED', isActive: false }

  if (isConnected) {
    try {
      const doc = await JobEligibilityCode.findOneAndUpdate(
        buildCodeFilter(codeId),
        { $set: updates },
        { new: true }
      ).lean()
      if (doc) return res.status(200).json({ success: true, message: 'Eligibility code revoked', code: clean(doc) })
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const idx = localCodes.findIndex((c) => sameId(c.id, codeId) || sameId(c._id, codeId))
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Eligibility code not found' })
  }
  localCodes[idx] = { ...localCodes[idx], ...updates }
  saveLocalCollection('jobEligibilityCodes', localCodes)
  return res.status(200).json({ success: true, message: 'Eligibility code revoked', code: localCodes[idx] })
})

// PATCH /jobEligibilityCode/activate/:codeId
export const activateCode = wrap(async (req, res) => {
  const { codeId } = req.params
  const updates = { status: 'ACTIVE', isActive: true }

  if (isConnected) {
    try {
      const doc = await JobEligibilityCode.findOneAndUpdate(
        buildCodeFilter(codeId),
        { $set: updates },
        { new: true }
      ).lean()
      if (doc) return res.status(200).json({ success: true, message: 'Eligibility code activated', code: clean(doc) })
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const idx = localCodes.findIndex((c) => sameId(c.id, codeId) || sameId(c._id, codeId))
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Eligibility code not found' })
  }
  localCodes[idx] = { ...localCodes[idx], ...updates }
  saveLocalCollection('jobEligibilityCodes', localCodes)
  return res.status(200).json({ success: true, message: 'Eligibility code activated', code: localCodes[idx] })
})
