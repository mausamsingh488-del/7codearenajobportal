import crypto from 'node:crypto'
import { Job, JobEligibilityCode } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'
import { AppError } from '../utils/errors.js'
import { buildAnyIdFilter, normalizeIdValue, sameId } from './storageService.js'
import { doesJobBelongToRecruiter, isPrivilegedAdmin } from '../utils/ownership.js'

function assertCodeJobOwnership(job, user) {
  if (!user) throw new AppError('Authentication required.', 401)
  if (isPrivilegedAdmin(user)) return true
  if (!job || !doesJobBelongToRecruiter(job, user)) {
    throw new AppError('Access denied: job belongs to another company.', 403)
  }
  return true
}

async function assertCodeOwnership(codeDoc, user) {
  if (!user) throw new AppError('Authentication required.', 401)
  if (isPrivilegedAdmin(user)) return true
  const userIds = [user.uid, user._id].filter(Boolean).map(String)
  if (codeDoc.createdBy && userIds.includes(String(codeDoc.createdBy))) return true
  if (user.companyId && codeDoc.companyId && sameId(codeDoc.companyId, user.companyId)) return true
  const job = await findJobSafe(codeDoc.job)
  if (job && doesJobBelongToRecruiter(job, user)) return true
  throw new AppError('Access denied: eligibility code belongs to another company.', 403)
}

async function findJobSafe(rawJobId) {
  const key = normalizeIdValue(rawJobId)
  if (key === null) return null

  if (isConnected) {
    try {
      const doc = await Job.findOne(buildAnyIdFilter(key)).lean()
      if (doc) return clean(doc)
    } catch {}
  }

  return getLocalCollection('jobs').find((job) => sameId(job.id, key) || sameId(job._id, key)) || null
}

async function generateUniqueCodeString(existingCodesSet) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = crypto.randomBytes(6).toString('hex').toUpperCase()
    if (existingCodesSet.has(code)) continue
    if (isConnected) {
      const exists = await JobEligibilityCode.exists({ code }).catch(() => false)
      if (exists) continue
    }
    existingCodesSet.add(code)
    return code
  }
  throw new AppError('Could not generate a unique eligibility code', 500)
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
  const localIndex = localCodes.findIndex(
    (entry) => String(entry.code || '').toUpperCase() === normalizedCode
  )
  const effective = record ? clean(record) : (localIndex !== -1 ? localCodes[localIndex] : null)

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
  if (localIndex !== -1) {
    localCodes[localIndex] = { ...localCodes[localIndex], ...updates }
    saveLocalCollection('jobEligibilityCodes', localCodes)
  }

  return { valid: true, message: 'Eligibility code verified and applied.', code: normalizedCode }
}

export async function verifyEligibilityCode({ jobId, code, userId }) {
  const job = await findJobSafe(jobId)
  if (!job) throw new AppError('Job not found', 404)

  if (job.isActive === false || String(job.status || '').toLowerCase() === 'closed') {
    return { valid: false, message: 'This job is currently closed.' }
  }

  const normalizedCode = String(code || '').trim().toUpperCase()
  let record = null
  if (isConnected) {
    try {
      record = await JobEligibilityCode.findOne({ code: normalizedCode }).lean()
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const effective = record
    ? clean(record)
    : localCodes.find((entry) => String(entry.code || '').toUpperCase() === normalizedCode)

  if (!effective || !sameId(effective.job, job.id ?? job._id)) {
    return { valid: false, message: 'Invalid eligibility code.' }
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
  if (effective.issuedTo && userId && !sameId(effective.issuedTo, userId)) {
    return { valid: false, message: 'This eligibility code is not assigned to your account.' }
  }

  return { valid: true, message: 'Eligibility code is valid!', code: effective }
}

export async function generateEligibilityCodes({
  jobId,
  count = 1,
  expiresAt = null,
  notes = null,
  issuedTo = null,
  user = null
}) {
  const job = await findJobSafe(jobId)
  if (!job) throw new AppError('Job not found', 404)
  assertCodeJobOwnership(job, user)

  const qty = Math.min(200, Math.max(1, Number(count) || 1))
  const localCodes = getLocalCollection('jobEligibilityCodes')
  const existingSet = new Set(localCodes.map((entry) => String(entry.code || '').toUpperCase()))

  const created = []
  for (let i = 0; i < qty; i += 1) {
    const codeStr = await generateUniqueCodeString(existingSet)
    const entry = {
      id: `ELIG-${Date.now()}-${i}-${Math.floor(Math.random() * 1000)}`,
      job: job.id ?? job._id,
      createdBy: user?.uid || user?._id || null,
      companyId: job.companyId || user?.companyId || null,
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
        created.push(clean(doc))
        continue
      } catch {}
    }
    created.push(entry)
  }

  if (!isConnected || created.some((item) => !item._id)) {
    saveLocalCollection('jobEligibilityCodes', [...created, ...localCodes])
  }

  return created
}

export async function getCodesByJob(rawJobId, user = null) {
  const key = normalizeIdValue(rawJobId)
  if (key === null) return []

  const job = await findJobSafe(key)
  if (!job) throw new AppError('Job not found', 404)
  assertCodeJobOwnership(job, user)

  if (isConnected) {
    try {
      const candidates = typeof key === 'number' ? [key, String(key)] : [String(key)]
      const rows = cleanAll(await JobEligibilityCode.find({ job: { $in: candidates } }).sort(NEWEST_FIRST).lean())
      if (rows.length) return rows
    } catch {}
  }
  return getLocalCollection('jobEligibilityCodes').filter((entry) => sameId(entry.job, key))
}

export async function getCodeById(codeId, user = null) {
  let codeDoc = null
  if (isConnected) {
    try {
      const doc = await JobEligibilityCode.findOne(buildAnyIdFilter(codeId)).lean()
      if (doc) codeDoc = clean(doc)
    } catch {}
  }
  if (!codeDoc) {
    codeDoc = getLocalCollection('jobEligibilityCodes').find(
      (entry) => sameId(entry.id, codeId) || sameId(entry._id, codeId)
    ) || null
  }
  if (!codeDoc) throw new AppError('Eligibility code not found', 404)
  await assertCodeOwnership(codeDoc, user)
  return codeDoc
}

export async function updateEligibilityCode(codeId, body = {}, user = null) {
  await getCodeById(codeId, user)

  const updates = {}
  if (body.expiresAt !== undefined) updates.expiresAt = body.expiresAt || null
  if (body.notes !== undefined) updates.notes = body.notes
  if (body.issuedTo !== undefined) updates.issuedTo = body.issuedTo || null
  if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive)

  if (isConnected) {
    try {
      const updated = await JobEligibilityCode.findOneAndUpdate(
        buildAnyIdFilter(codeId),
        { $set: updates },
        { new: true }
      ).lean()
      if (updated) return clean(updated)
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const index = localCodes.findIndex((entry) => sameId(entry.id, codeId) || sameId(entry._id, codeId))
  if (index === -1) throw new AppError('Eligibility code not found', 404)
  localCodes[index] = { ...localCodes[index], ...updates }
  saveLocalCollection('jobEligibilityCodes', localCodes)
  return localCodes[index]
}

export async function deleteEligibilityCode(codeId, user = null) {
  await getCodeById(codeId, user)

  let deleted = false
  if (isConnected) {
    try {
      const resDel = await JobEligibilityCode.deleteOne(buildAnyIdFilter(codeId))
      deleted = resDel.deletedCount > 0
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const filtered = localCodes.filter((entry) => !sameId(entry.id, codeId) && !sameId(entry._id, codeId))
  if (filtered.length !== localCodes.length) {
    saveLocalCollection('jobEligibilityCodes', filtered)
    deleted = true
  }

  if (!deleted) throw new AppError('Eligibility code not found', 404)
  return true
}

export async function setCodeStatus(codeId, status, user = null) {
  await getCodeById(codeId, user)
  const updates = status === 'REVOKED'
    ? { status: 'REVOKED', isActive: false }
    : { status: 'ACTIVE', isActive: true }

  if (isConnected) {
    try {
      const updated = await JobEligibilityCode.findOneAndUpdate(
        buildAnyIdFilter(codeId),
        { $set: updates },
        { new: true }
      ).lean()
      if (updated) return clean(updated)
    } catch {}
  }

  const localCodes = getLocalCollection('jobEligibilityCodes')
  const index = localCodes.findIndex((entry) => sameId(entry.id, codeId) || sameId(entry._id, codeId))
  if (index === -1) throw new AppError('Eligibility code not found', 404)
  localCodes[index] = { ...localCodes[index], ...updates }
  saveLocalCollection('jobEligibilityCodes', localCodes)
  return localCodes[index]
}
