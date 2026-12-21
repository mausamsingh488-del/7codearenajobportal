import { Company, CompanyReview, Setting } from '../models/index.js'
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
  out.avgRating = raw.avgRating !== undefined ? Number(raw.avgRating) : null
  out.reviewsCount = Number(raw.reviewsCount || 0)
  return out
}

async function loadAllCompanyRecords() {
  const map = new Map()

  const upsert = (record) => {
    if (!record || !record.name) return
    const slug = toCompanySlug(record.slug || record.name)
    if (!slug) return
    const prev = map.get(slug) || {}
    map.set(slug, {
      ...prev,
      ...record,
      slug,
      verified: Boolean(record.verified || record.status === 'Verified' || prev.verified)
    })
  }

  if (isConnected) {
    try {
      const docs = cleanAll(await Company.find({}).lean())
      docs.forEach(upsert)
      const settingDocs = await Setting.find({ key: /^company_/ }).lean()
      settingDocs.forEach((doc) => upsert(doc.value))
    } catch {}
  }

  const localCompanies = getLocalCollection('companies')
  localCompanies.forEach(upsert)

  const dbJson = readDbJson()
  Object.keys(dbJson)
    .filter((k) => k.startsWith('company_'))
    .forEach((k) => upsert(dbJson[k]))

  const allJobs = await loadAllJobs()
  const publicJobs = allJobs.filter((j) => isJobPubliclyVisible(j))
  for (const job of publicJobs) {
    if (!job.company) continue
    const slug = toCompanySlug(job.companySlug || job.company)
    const existing = map.get(slug) || { name: job.company, slug }
    map.set(slug, {
      ...existing,
      name: existing.name || job.company,
      slug,
      website: existing.website || job.companyWebsite || '',
      industry: existing.industry || job.industry || '',
      about: existing.about || job.companyDescription || '',
      office: existing.office || job.loc || job.location || '',
      verified: Boolean(existing.verified || job.verified),
      activeJobsCount: (existing.activeJobsCount || 0) + 1
    })
  }

  const reviews = await listCompanyReviews('All')
  const reviewsBySlug = new Map()
  for (const rev of reviews) {
    const slug = toCompanySlug(rev.company)
    if (!slug) continue
    if (!reviewsBySlug.has(slug)) reviewsBySlug.set(slug, [])
    reviewsBySlug.get(slug).push(rev)
  }

  const list = []
  for (const [slug, comp] of map.entries()) {
    const compReviews = reviewsBySlug.get(slug) || []
    const avg = compReviews.length
      ? Number((compReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / compReviews.length).toFixed(1))
      : null
    list.push(sanitizePublicCompany({
      ...comp,
      slug,
      avgRating: avg,
      reviewsCount: compReviews.length
    }))
  }
  return list.sort((a, b) => (b.activeJobsCount - a.activeJobsCount) || a.name.localeCompare(b.name))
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
  const key = toCompanySlug(slugOrId)
  const raw = String(slugOrId || '').trim()
  const companies = await loadAllCompanyRecords()
  const matched = companies.find(
    (c) => c.slug === key || (raw && c.id !== undefined && String(c.id) === raw)
  )

  const allJobs = await loadAllJobs()
  const activeJobs = allJobs
    .filter((j) => isJobPubliclyVisible(j) && toCompanySlug(j.companySlug || j.company) === key)
    .map(sanitizePublicJob)

  const reviews = (await listCompanyReviews('All')).filter(
    (r) => toCompanySlug(r.company) === key
  )

  if (!matched && !activeJobs.length && !reviews.length) {
    throw new AppError('Company profile not found.', 404)
  }

  const avgRating = reviews.length
    ? Number((reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length).toFixed(1))
    : null

  const company = matched || sanitizePublicCompany({
    name: activeJobs[0]?.company || reviews[0]?.company || raw,
    slug: key,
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
