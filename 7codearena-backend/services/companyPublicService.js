import { Company, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { AppError } from '../utils/errors.js'
import { cleanAll, getLocalCollection, readDbJson } from '../utils/helpers.js'
import { isJobPubliclyVisible } from '../utils/jobExpiry.js'
import { loadAllJobs, sanitizePublicJob, toCompanySlug } from './jobService.js'
import { listCompanyReviews } from './seekerPortalService.js'

const SAFE_COMPANY_FIELDS = [
  'id',
  'slug',
  'name',
  'website',
  'industry',
  'size',
  'about',
  'office',
  'verified',
  'linkedin'
]

function sanitizePublicCompany(raw = {}) {
  const out = {}
  for (const key of SAFE_COMPANY_FIELDS) {
    if (raw[key] !== undefined) out[key] = raw[key]
  }
  out.slug = out.slug || toCompanySlug(out.name)
  out.verified = Boolean(raw.verified || raw.status === 'Verified')
  out.activeJobsCount = Number(raw.activeJobsCount || 0)
  out.avgRating = raw.avgRating !== undefined && raw.avgRating !== null ? Number(raw.avgRating) : null
  out.reviewsCount = Number(raw.reviewsCount || 0)
  return out
}

function getCompanyEntityKey(record = {}) {
  if (record.ownerUid) return `owner:${String(record.ownerUid)}`
  if (record.id !== undefined && record.id !== null) return `id:${String(record.id)}`
  if (record._id) return `id:${String(record._id)}`
  return `name:${toCompanySlug(record.slug || record.name)}`
}

async function loadAllCompanyRecords() {
  const entities = new Map()

  const upsertEntity = (record) => {
    if (!record || !record.name) return
    const key = getCompanyEntityKey(record)
    const prev = entities.get(key) || {}
    entities.set(key, {
      ...prev,
      ...record,
      entityKey: key,
      verified: Boolean(record.verified || record.status === 'Verified' || prev.verified)
    })
  }

  if (isConnected) {
    try {
      const docs = cleanAll(await Company.find({}).lean())
      docs.forEach(upsertEntity)
      const settingDocs = await Setting.find({ key: /^company_/ }).lean()
      settingDocs.forEach((doc) => {
        const keyOwner = String(doc.key || '').replace(/^company_/, '')
        upsertEntity({ ownerUid: keyOwner || doc.value?.ownerUid, ...(doc.value || {}) })
      })
    } catch {}
  }

  const localCompanies = getLocalCollection('companies')
  localCompanies.forEach(upsertEntity)

  const dbJson = readDbJson()
  Object.keys(dbJson)
    .filter((k) => k.startsWith('company_'))
    .forEach((k) => {
      const ownerFromKey = k.replace(/^company_/, '')
      upsertEntity({ ownerUid: ownerFromKey, ...(dbJson[k] || {}) })
    })

  // Ensure every distinct company entity receives a strictly unique slug even when names duplicate
  const usedSlugs = new Set()
  const recordsList = Array.from(entities.values())
  for (const comp of recordsList) {
    const baseSlug = toCompanySlug(comp.slug || comp.name) || 'company'
    let candidateSlug = baseSlug
    let suffix = 2
    while (usedSlugs.has(candidateSlug)) {
      candidateSlug = `${baseSlug}-${suffix}`
      suffix += 1
    }
    usedSlugs.add(candidateSlug)
    comp.slug = candidateSlug
  }

  const allJobs = await loadAllJobs()
  const publicJobs = allJobs.filter((j) => isJobPubliclyVisible(j))

  // Associate active public jobs with existing company entity by companyId -> ownerUid -> name/slug
  for (const job of publicJobs) {
    if (!job.company) continue
    const jobOwner = job.ownerUid || job.createdBy
    const jobCompId = job.companyId
    const jobBaseSlug = toCompanySlug(job.companySlug || job.company)

    let matched = recordsList.find((c) => {
      if (jobCompId && c.id !== undefined && String(c.id) === String(jobCompId)) return true
      if (jobOwner && c.ownerUid && String(c.ownerUid) === String(jobOwner)) return true
      return false
    })

    if (!matched) {
      matched = recordsList.find((c) => toCompanySlug(c.name) === jobBaseSlug)
    }

    if (!matched) {
      let candidateSlug = jobBaseSlug || 'company'
      let suffix = 2
      while (usedSlugs.has(candidateSlug)) {
        candidateSlug = `${jobBaseSlug}-${suffix}`
        suffix += 1
      }
      usedSlugs.add(candidateSlug)
      matched = {
        name: job.company,
        slug: candidateSlug,
        website: job.companyWebsite || '',
        industry: job.industry || '',
        about: job.companyDescription || '',
        office: job.loc || job.location || '',
        verified: Boolean(job.verified),
        activeJobsCount: 0,
        _jobIds: new Set()
      }
      recordsList.push(matched)
    }

    if (!matched._jobIds) matched._jobIds = new Set()
    const jid = String(job.id ?? job._id)
    if (!matched._jobIds.has(jid)) {
      matched._jobIds.add(jid)
      matched.activeJobsCount = (matched.activeJobsCount || 0) + 1
    }
    matched.website = matched.website || job.companyWebsite || ''
    matched.industry = matched.industry || job.industry || ''
    matched.about = matched.about || job.companyDescription || ''
    matched.office = matched.office || job.loc || job.location || ''
    matched.verified = Boolean(matched.verified || job.verified)
  }

  const reviews = await listCompanyReviews('All')
  const reviewsBySlug = new Map()
  for (const rev of reviews) {
    const slug = toCompanySlug(rev.company)
    if (!slug) continue
    if (!reviewsBySlug.has(slug)) reviewsBySlug.set(slug, [])
    reviewsBySlug.get(slug).push(rev)
  }

  const out = recordsList.map((comp) => {
    const baseNameSlug = toCompanySlug(comp.name)
    const compReviews = reviewsBySlug.get(comp.slug) || reviewsBySlug.get(baseNameSlug) || []
    const avg = compReviews.length
      ? Number((compReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / compReviews.length).toFixed(1))
      : null
    return sanitizePublicCompany({
      ...comp,
      avgRating: avg,
      reviewsCount: compReviews.length
    })
  })

  // Keep internal job matching metadata available via helper return if needed
  out._rawEntities = recordsList
  return out.sort((a, b) => (b.activeJobsCount - a.activeJobsCount) || a.name.localeCompare(b.name))
}

export async function listPublicCompanies(filters = {}) {
  let list = await loadAllCompanyRecords()
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((c) => `${c.name || ''} ${c.industry || ''} ${c.office || ''} ${c.about || ''}`.toLowerCase().includes(q))
  }
  const industry = String(filters.industry || '').trim().toLowerCase()
  if (industry && industry !== 'all') {
    list = list.filter((c) => String(c.industry || '').toLowerCase().includes(industry))
  }
  if (filters.verified === 'true' || filters.verified === true) {
    list = list.filter((c) => c.verified)
  }
  return list
}

export async function getPublicCompanyDetail(slugOrId) {
  const raw = String(slugOrId || '').trim()
  const normalizedSlug = toCompanySlug(raw)
  const companies = await loadAllCompanyRecords()
  const rawEntities = companies._rawEntities || []

  const matchedPublic = companies.find(
    (c) => c.slug === raw || c.slug === normalizedSlug || (raw && c.id !== undefined && String(c.id) === raw)
  )
  const matchedRaw = matchedPublic
    ? rawEntities.find((r) => r.slug === matchedPublic.slug)
    : null

  const allJobs = await loadAllJobs()
  const activeJobs = allJobs
    .filter((j) => {
      if (!isJobPubliclyVisible(j)) return false
      if (matchedRaw?._jobIds) {
        return matchedRaw._jobIds.has(String(j.id ?? j._id))
      }
      return toCompanySlug(j.companySlug || j.company) === normalizedSlug
    })
    .map(sanitizePublicJob)

  const targetReviewSlug = toCompanySlug(matchedPublic?.name || normalizedSlug)
  const reviews = (await listCompanyReviews('All')).filter(
    (r) => toCompanySlug(r.company) === normalizedSlug || toCompanySlug(r.company) === targetReviewSlug
  )

  if (!matchedPublic && !activeJobs.length && !reviews.length) {
    throw new AppError('Company profile not found.', 404)
  }

  const avgRating = reviews.length
    ? Number((reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length).toFixed(1))
    : null

  const company = matchedPublic || sanitizePublicCompany({
    name: activeJobs[0]?.company || reviews[0]?.company || raw,
    slug: normalizedSlug,
    office: activeJobs[0]?.loc || '',
    industry: activeJobs[0]?.industry || '',
    verified: Boolean(activeJobs[0]?.verified),
    activeJobsCount: activeJobs.length,
    avgRating,
    reviewsCount: reviews.length
  })

  return {
    company: {
      ...company,
      activeJobsCount: activeJobs.length,
      avgRating,
      reviewsCount: reviews.length
    },
    activeJobs,
    reviews,
    stats: {
      activeJobsCount: activeJobs.length,
      avgRating,
      reviewsCount: reviews.length
    }
  }
}
