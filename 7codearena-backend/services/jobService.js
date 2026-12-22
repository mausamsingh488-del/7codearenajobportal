import mongoose from 'mongoose'
import { Application, Job, Notification, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { isAdminRole, isRecruiterOrAdminRole, isSuperAdminRole } from '../config/roles.js'
import { AppError } from '../utils/errors.js'
import { getAnnualSalaryNumber } from '../utils/salaryHelper.js'
import {
  ALLOWED_RECRUITER_TRANSITIONS,
  calculateExpiryDate,
  formatUtcDateOnly,
  isJobExpired,
  isJobPubliclyVisible,
  normalizeExpiryDuration,
  normalizeJobStatus,
  resolveEffectiveJobStatus,
  validateStatusTransition,
  withExpiryMetadata
} from '../utils/jobExpiry.js'
import { logAdminAction } from '../utils/auditLogger.js'
import { getPlatformSettings } from './adminService.js'
import {
  clean,
  cleanAll,
  NEWEST_FIRST,
  getLocalCollection,
  saveLocalCollection,
  getSetting,
  setSetting,
  stripId
} from '../utils/helpers.js'
import { doesJobBelongToRecruiter, isPrivilegedAdmin } from '../utils/ownership.js'
import { buildAnyIdFilter, createInCollection, listCollection, normalizeIdValue, sameId } from './storageService.js'
import { markOrphansForDeletedJob } from './integrityService.js'

const DEFAULT_JOB_FILTERS = {
  categories: [
    'Engineering',
    'Design',
    'Product',
    'Marketing',
    'Sales',
    'Data',
    'Software Development',
    'Web Development',
    'AI & ML',
    'DevOps & Cloud',
    'QA & Testing'
  ],
  workModes: ['Remote', 'Hybrid', 'On-site'],
  jobTypes: ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance'],
  expLevels: ['Fresher/Entry', '1-3 years', '3-5 years', '5+ years'],
  popularSkills: ['React', 'Node.js', 'JavaScript', 'TypeScript', 'Python', 'Java', 'SQL', 'MongoDB', 'AWS', 'Docker'],
  popularCities: ['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai', 'Delhi NCR', 'Kolkata', 'Chennai', 'Noida', 'Gurgaon', 'Remote'],
  educationOptions: ['B.Tech / B.E.', 'BCA', 'MCA', 'B.Sc', 'M.Sc', 'MBA', 'Any Graduate'],
  companyTypes: ['Startup', 'MNC', 'Medium Company', 'Large Company'],
  industries: ['Product / SaaS', 'FinTech', 'EdTech', 'E-Commerce', 'IT Services', 'DeepTech / AI']
}

function normalizeFilterText(val = '') {
  return String(val || '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\byears\b/g, 'yrs')
    .replace(/\byear\b/g, 'yr')
    .replace(/on-site/g, 'onsite')
    .trim()
}

const VIEW_DEDUP_CACHE = new Map()
const MAX_VIEW_CACHE_SIZE = 5000

export function clearJobViewDedupCache() {
  VIEW_DEDUP_CACHE.clear()
}

function shouldCountJobView(jobId, visitorKey) {
  if (!visitorKey) return true
  const windowMs = Math.max(1000, Number(process.env.JOB_VIEW_DEDUP_MS || 6 * 60 * 60 * 1000))
  const now = Date.now()
  const key = `${visitorKey}::${String(jobId)}`
  const prevExpiry = VIEW_DEDUP_CACHE.get(key)
  if (prevExpiry && prevExpiry > now) {
    return false
  }
  if (VIEW_DEDUP_CACHE.size >= MAX_VIEW_CACHE_SIZE) {
    // Evict expired entries first, else oldest entry
    for (const [k, exp] of VIEW_DEDUP_CACHE.entries()) {
      if (exp <= now) VIEW_DEDUP_CACHE.delete(k)
    }
    if (VIEW_DEDUP_CACHE.size >= MAX_VIEW_CACHE_SIZE) {
      const firstKey = VIEW_DEDUP_CACHE.keys().next().value
      if (firstKey) VIEW_DEDUP_CACHE.delete(firstKey)
    }
  }
  VIEW_DEDUP_CACHE.set(key, now + windowMs)
  return true
}

export function toCompanySlug(name = '') {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const PRIVATE_JOB_FIELDS = [
  'createdBy',
  'ownerUid',
  'moderatedBy',
  'moderatedAt',
  'rejectionReason',
  'expiryRemindersSent',
  'adminNotes',
  'renewalHistory',
  '_phase2Snapshot',
  'phase2Migrated'
]

/**
 * Strips internal recruiter/admin moderation and audit fields from jobs
 * returned on public discovery endpoints.
 */
export function sanitizePublicJob(job) {
  if (!job || typeof job !== 'object') return job
  const copy = { ...job }
  for (const field of PRIVATE_JOB_FIELDS) {
    delete copy[field]
  }
  copy.companySlug = copy.companySlug || toCompanySlug(copy.company)
  return copy
}

export async function loadAllJobs() {
  const rows = await listCollection(Job, 'jobs', { newest: true })
  return rows.map((job) => withExpiryMetadata({ ...job, companySlug: job.companySlug || toCompanySlug(job.company) }))
}

function computeSearchRelevance(job, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase()
  if (!q) return Number(job.match || 0)
  const tokens = q.split(/\s+/).filter(Boolean)
  const title = String(job.title || '').toLowerCase()
  const company = String(job.company || '').toLowerCase()
  const category = `${job.category || ''} ${job.dept || ''}`.toLowerCase()
  const loc = `${job.loc || job.location || ''} ${job.state || ''} ${job.mode || job.workMode || ''}`.toLowerCase()
  const skillsStr = (job.skills || []).map((s) => String(s).toLowerCase()).join(' ')
  const desc = String(job.desc || job.description || '').toLowerCase()

  let score = 0
  if (title === q) score += 60
  else if (title.includes(q)) score += 35

  for (const token of tokens) {
    if (title.includes(token)) score += 16
    if (skillsStr.includes(token)) score += 12
    if (company.includes(token)) score += 8
    if (category.includes(token)) score += 6
    if (loc.includes(token)) score += 5
    if (desc.includes(token)) score += 2
  }
  if (job.verified) score += 2
  if (job.featured) score += 2
  return score
}

export function filterAndSortJobs(rawJobs, query = {}, { includeInactive = false } = {}) {
  let jobs = [...(rawJobs || [])].map((job) => withExpiryMetadata({ ...job, companySlug: job.companySlug || toCompanySlug(job.company) }))
  if (!includeInactive) {
    jobs = jobs.filter((job) => isJobPubliclyVisible(job))
  }
  const {
    q,
    search,
    keyword,
    title,
    category,
    mode,
    workMode,
    type,
    jobType,
    employmentType,
    exp,
    experience,
    experienceLevel,
    location,
    loc,
    skills,
    minSalary,
    maxSalary,
    posted,
    datePosted,
    verified,
    easyApply,
    ppo,
    duration,
    company,
    companySlug,
    companyType,
    status,
    sort
  } = query

  const keywordQuery = String(q || search || keyword || '').trim()
  if (keywordQuery) {
    const tokens = keywordQuery.toLowerCase().split(/\s+/).filter(Boolean)
    jobs = jobs.filter((job) => {
      const corpus = [
        job.title || '',
        job.company || '',
        job.category || '',
        job.loc || job.location || '',
        job.state || '',
        job.dept || '',
        job.mode || job.workMode || '',
        job.desc || job.description || '',
        ...(job.skills || [])
      ].join(' ').toLowerCase()
      return tokens.every((token) => corpus.includes(token))
    })
  }

  if (title && title.trim()) {
    const term = title.trim().toLowerCase()
    jobs = jobs.filter((job) => (job.title || '').toLowerCase().includes(term))
  }

  if (category && category !== 'All') {
    const categories = String(category).split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (categories.length) {
      jobs = jobs.filter((job) => {
        const val = `${job.category || ''} ${job.dept || ''}`.toLowerCase()
        return categories.some((cat) => val.includes(cat) || cat.includes(val))
      })
    }
  }

  const rawMode = mode || workMode
  if (rawMode && rawMode !== 'All') {
    const modes = String(rawMode).split(',').map((item) => normalizeFilterText(item)).filter(Boolean)
    if (modes.length) {
      jobs = jobs.filter((job) => modes.includes(normalizeFilterText(job.mode || job.workMode || '')))
    }
  }

  const rawType = type || jobType || employmentType
  if (rawType && rawType !== 'All') {
    const types = String(rawType).split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (types.length) {
      jobs = jobs.filter((job) => {
        const jType = (job.type || job.employmentType || '').toLowerCase()
        return types.some((item) => jType.includes(item) || (item.includes('intern') && jType.includes('intern')))
      })
    }
  }

  const rawExp = exp || experience || experienceLevel
  if (rawExp && rawExp !== 'All') {
    const exps = String(rawExp).split(',').map((item) => normalizeFilterText(item)).filter(Boolean)
    if (exps.length) {
      jobs = jobs.filter((job) => {
        const expVal = normalizeFilterText(job.expLevel || job.experienceLevel || job.exp || '')
        return exps.some((item) => {
          if (item.includes('fresher') && (expVal.includes('fresher') || expVal.includes('0-1') || expVal.includes('entry'))) {
            return true
          }
          return expVal && (expVal.includes(item) || item.includes(expVal))
        })
      })
    }
  }

  const targetLocation = String(location || loc || '').trim().toLowerCase()
  if (targetLocation && targetLocation !== 'all') {
    jobs = jobs.filter((job) =>
      `${job.loc || job.location || ''} ${job.state || ''} ${job.country || ''} ${job.mode || job.workMode || ''}`.toLowerCase().includes(targetLocation)
    )
  }

  if (skills && String(skills).trim()) {
    const skillList = String(skills).split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (skillList.length) {
      jobs = jobs.filter((job) => {
        const jobSkills = (job.skills || []).map((item) => String(item).toLowerCase())
        return skillList.some((reqSkill) => jobSkills.some((js) => js.includes(reqSkill) || reqSkill.includes(js)))
      })
    }
  }

  if (minSalary && !Number.isNaN(Number(minSalary))) {
    const minVal = Number(minSalary)
    jobs = jobs.filter((job) => getAnnualSalaryNumber(job) >= minVal)
  }
  if (maxSalary && !Number.isNaN(Number(maxSalary))) {
    const maxVal = Number(maxSalary)
    jobs = jobs.filter((job) => getAnnualSalaryNumber(job) <= maxVal)
  }

  const rawPosted = posted || datePosted
  if (rawPosted && rawPosted !== 'Any Time' && rawPosted !== 'all') {
    const maxHours =
      rawPosted === '24h' || rawPosted === 'Last 24 Hours' ? 24 :
      rawPosted === '3d' || rawPosted === 'Last 3 Days' ? 72 :
      rawPosted === '7d' || rawPosted === 'Last 7 Days' ? 168 :
      rawPosted === '15d' || rawPosted === 'Last 15 Days' ? 360 :
      rawPosted === '30d' || rawPosted === 'Last 30 Days' ? 720 : Infinity
    if (maxHours !== Infinity) {
      jobs = jobs.filter((job) => (job.postedHours ?? 24) <= maxHours)
    }
  }

  if (ppo === 'true' || ppo === true) jobs = jobs.filter((job) => job.ppo === true)
  if (duration && !Number.isNaN(Number(duration))) {
    const durNum = Number(duration)
    jobs = jobs.filter((job) => !job.duration || job.duration === durNum)
  }
  if (verified === 'true' || verified === true) jobs = jobs.filter((job) => job.verified === true)
  if (easyApply === 'true' || easyApply === true) jobs = jobs.filter((job) => job.easyApply === true)
  if (company && company !== 'All') {
    const compTerm = String(company).trim().toLowerCase()
    jobs = jobs.filter((job) => (job.company || '').toLowerCase().includes(compTerm))
  }
  if (companySlug && String(companySlug).trim()) {
    const targetSlug = toCompanySlug(companySlug)
    jobs = jobs.filter((job) => toCompanySlug(job.companySlug || job.company) === targetSlug)
  }
  if (companyType && companyType !== 'All') {
    const normalizedType = String(companyType).toLowerCase()
    jobs = jobs.filter((job) => (job.companyType || '').toLowerCase() === normalizedType)
  }
  if (status && status !== 'All') {
    const normalizedStatus = String(status).trim().toLowerCase()
    if (normalizedStatus === 'expiring_soon' || normalizedStatus === 'expiring soon') {
      jobs = jobs.filter((job) => Boolean(job.expiringSoon))
    } else {
      jobs = jobs.filter((job) => (job.effectiveStatus || job.status || '').toLowerCase() === normalizedStatus)
    }
  }

  const sortBy = String(sort || 'relevance').toLowerCase()
  if (sortBy === 'match' || sortBy === 'relevance' || sortBy === 'salary' || sortBy === 'salary_high') {
    if (sortBy === 'salary' || sortBy === 'salary_high') {
      jobs.sort((a, b) => getAnnualSalaryNumber(b) - getAnnualSalaryNumber(a))
    } else if (keywordQuery) {
      const scoreMap = new Map(jobs.map((j) => [j, computeSearchRelevance(j, keywordQuery)]))
      jobs.sort((a, b) => (scoreMap.get(b) - scoreMap.get(a)) || ((b.match || 0) - (a.match || 0)) || ((a.postedHours || 999) - (b.postedHours || 999)))
    } else {
      jobs.sort((a, b) => (b.match || 0) - (a.match || 0) || ((a.postedHours || 999) - (b.postedHours || 999)))
    }
  } else if (sortBy === 'latest' || sortBy === 'newest') {
    jobs.sort((a, b) => (a.postedHours || 999) - (b.postedHours || 999) || ((Number(b.id) || 0) - (Number(a.id) || 0)))
  } else if (sortBy === 'oldest') {
    jobs.sort((a, b) => (b.postedHours || 0) - (a.postedHours || 0) || ((Number(a.id) || 0) - (Number(b.id) || 0)))
  } else if (sortBy === 'salary_low') {
    jobs.sort((a, b) => getAnnualSalaryNumber(a) - getAnnualSalaryNumber(b))
  } else if (sortBy === 'popular') {
    jobs.sort((a, b) => (b.apps || 0) - (a.apps || 0))
  } else if (sortBy === 'least_apps') {
    jobs.sort((a, b) => (a.apps || 0) - (b.apps || 0))
  }

  return jobs
}

export async function getJobByIdAndIncrementViews(rawId, { user = null, visitorKey = '' } = {}) {
  const filter = buildAnyIdFilter(rawId)
  let foundJob = null
  if (isConnected) {
    try {
      const doc = await Job.findOne(filter).lean()
      if (doc) foundJob = clean(doc)
    } catch {}
  }

  const localJobs = getLocalCollection('jobs')
  if (!foundJob) {
    foundJob = localJobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId)) || null
  }
  if (!foundJob) throw new AppError('Job not found', 404)

  const effectiveStatus = resolveEffectiveJobStatus(foundJob)
  const isOwnerOrAdmin = Boolean(
    user &&
      (isAdminRole(user.role) ||
        isSuperAdminRole(user.role) ||
        doesJobBelongToRecruiter(foundJob, user))
  )

  if (effectiveStatus === 'Expired' && normalizeJobStatus(foundJob.status, 'Active') !== 'Expired') {
    const expiredIso = new Date().toISOString()
    foundJob = await updateJobRecord(
      rawId,
      { status: 'Expired', isActive: false, expiredAt: expiredIso },
      null,
      { allowSystemFields: true, systemExpiryUpdate: true }
    ).catch(() => ({
      ...foundJob,
      status: 'Expired',
      isActive: false,
      expiredAt: expiredIso
    }))
  }

  const enriched = withExpiryMetadata(foundJob)

  if (!isOwnerOrAdmin && effectiveStatus === 'Expired') {
    throw new AppError('This job posting has expired and is no longer active.', 410, {
      expired: true,
      status: 'Expired',
      expiryDate: enriched.expiryDate,
      expiredAt: enriched.expiredAt || new Date().toISOString(),
      job: {
        id: enriched.id ?? enriched._id,
        title: enriched.title,
        company: enriched.company,
        loc: enriched.loc || enriched.location,
        pay: enriched.pay,
        status: 'Expired',
        expiryDate: enriched.expiryDate
      }
    })
  }

  if (!isOwnerOrAdmin && !isJobPubliclyVisible(enriched)) {
    throw new AppError(`This job posting is ${effectiveStatus.toLowerCase()} and unavailable.`, 410, {
      unavailable: true,
      status: effectiveStatus,
      job: {
        id: enriched.id ?? enriched._id,
        title: enriched.title,
        company: enriched.company,
        status: effectiveStatus
      }
    })
  }

  const canonicalId = enriched.id ?? enriched._id ?? rawId
  const countThisView = shouldCountJobView(canonicalId, visitorKey)

  if (countThisView) {
    if (isConnected) {
      try {
        const updated = await Job.findOneAndUpdate(
          filter,
          { $inc: { views: 1, totalViews: 1 } },
          { new: true, strict: false }
        ).lean()
        if (updated) {
          const result = withExpiryMetadata({ ...clean(updated), companySlug: updated.companySlug || toCompanySlug(updated.company) })
          return isOwnerOrAdmin ? result : sanitizePublicJob(result)
        }
      } catch {}
    }

    const idx = localJobs.findIndex((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
    if (idx !== -1) {
      const nextViews = (Number(localJobs[idx].views ?? localJobs[idx].totalViews) || 0) + 1
      localJobs[idx] = { ...localJobs[idx], views: nextViews, totalViews: nextViews }
      saveLocalCollection('jobs', localJobs)
      const result = withExpiryMetadata({ ...localJobs[idx], companySlug: localJobs[idx].companySlug || toCompanySlug(localJobs[idx].company) })
      return isOwnerOrAdmin ? result : sanitizePublicJob(result)
    }
  }
  return isOwnerOrAdmin ? enriched : sanitizePublicJob(enriched)
}

async function assertRecruiterActiveJobQuota(user, platformSettings, excludeJobId = null) {
  if (!user || isPrivilegedAdmin(user)) return
  const maxAllowed = Math.max(1, Number(platformSettings?.maxActiveJobsPerRecruiter) || 25)
  const uid = String(user._id || user.uid || '')
  if (!uid) return
  const allJobs = await loadAllJobs()
  const activeCount = allJobs.filter((j) => {
    if (excludeJobId !== null && (sameId(j.id, excludeJobId) || sameId(j._id, excludeJobId))) return false
    if (String(j.createdBy || j.ownerUid || '') !== uid) return false
    return resolveEffectiveJobStatus(j) === 'Active'
  }).length
  if (activeCount >= maxAllowed) {
    throw new AppError(`Active job quota reached (${maxAllowed} max active jobs per recruiter). Close or pause an existing job before publishing another.`, 400)
  }
}

export async function createJobRecord(body = {}, user = null) {
  const localJobs = getLocalCollection('jobs')
  const maxId = localJobs.reduce((max, job) => Math.max(max, Number(job.id) || 0), 0)
  const company = isConnected ? await getSetting(Setting, 'company', {}) : {}
  const platformSettings = await getPlatformSettings()

  const creatorUid = user ? (user._id || user.uid) : 'seed_company_uid'
  const creatorCompany = (user && user.companyName) || body.company || company.name || '7CodeArena Partner'
  const workMode = body.workMode || body.mode || 'Remote'
  const employmentType = body.employmentType || body.type || 'Full-Time'
  const location = body.location || body.loc || 'Remote'
  const description = body.description || body.desc || ''
  const experienceLevel = body.experienceLevel || body.expLevel || body.exp || 'Fresher'
  const minCgpa = Number(body.minimumCGPA ?? body.cgpa ?? 7.0) || 0

  const defaultExpiryDays = normalizeExpiryDuration(platformSettings.defaultJobExpiryDays)
  const rawExpiry = body.expiryDurationDays ?? body.expiryDays
  const expiryDurationDays = normalizeExpiryDuration(
    rawExpiry !== undefined ? rawExpiry : defaultExpiryDays,
    { strict: rawExpiry !== undefined }
  )

  let targetStatus = normalizeJobStatus(
    body.status || (body.isActive === false ? 'Closed' : 'Active'),
    'Active'
  )

  if (platformSettings.requireJobApproval && !isPrivilegedAdmin(user) && targetStatus === 'Active') {
    targetStatus = 'Pending'
  }
  if (targetStatus === 'Active') {
    await assertRecruiterActiveJobQuota(user, platformSettings)
  }

  const nowUtc = new Date()
  const isPublishingNow = targetStatus === 'Active'
  const publishedAt = isPublishingNow ? nowUtc.toISOString() : null
  const calculatedExpiry = isPublishingNow
    ? (isPrivilegedAdmin(user) && body.expiryDate ? new Date(body.expiryDate) : calculateExpiryDate(nowUtc, expiryDurationDays))
    : null
  const expiryDateIso = calculatedExpiry && !Number.isNaN(calculatedExpiry.getTime())
    ? calculatedExpiry.toISOString()
    : null
  const fallbackDeadlineRaw = expiryDateIso
    ? formatUtcDateOnly(expiryDateIso)
    : (body.applicationDeadline || body.deadline || formatUtcDateOnly(calculateExpiryDate(nowUtc, expiryDurationDays)))

  const newJob = {
    id: maxId + 1,
    title: body.title || 'Untitled Role',
    company: creatorCompany,
    companyLogo: body.companyLogo || '',
    companyWebsite: body.companyWebsite || '',
    companyDescription: body.companyDescription || '',
    createdBy: creatorUid,
    ownerUid: creatorUid,
    companyId: user?.companyId || null,
    dept: body.dept || 'Engineering',
    category: body.category || 'Software Development',
    loc: location,
    location,
    state: body.state || 'Karnataka',
    country: body.country || 'India',
    mode: workMode,
    workMode,
    type: employmentType,
    employmentType,
    exp: body.exp || experienceLevel,
    expLevel: experienceLevel,
    experienceLevel,
    pay:
      body.salary ||
      body.pay ||
      (body.salaryMin && body.salaryMax
        ? `₹${Math.round(body.salaryMin / 100000)}–${Math.round(body.salaryMax / 100000)} LPA`
        : '₹6–10 LPA'),
    salaryMin: Number(body.salaryMin ?? 600000),
    salaryMax: Number(body.salaryMax ?? 1000000),
    salaryPeriod: body.salaryPeriod || 'Yearly',
    salaryCurrency: body.salaryCurrency || 'INR',
    skills: Array.isArray(body.skills) && body.skills.length ? body.skills : ['React', 'Node.js'],
    tags: Array.isArray(body.tags) ? body.tags : [],
    responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [],
    requirements: Array.isArray(body.requirements) ? body.requirements : [],
    perks: Array.isArray(body.perks) ? body.perks : [],
    internshipDuration: Number(body.internshipDuration || 0),
    internshipDurationUnit: body.internshipDurationUnit || 'Months',
    workingHoursPerDay: Number(body.workingHoursPerDay || 8),
    workingDaysPerWeek: Number(body.workingDaysPerWeek || 5),
    deadline: typeof fallbackDeadlineRaw === 'string' ? fallbackDeadlineRaw : formatUtcDateOnly(fallbackDeadlineRaw),
    applicationDeadline: expiryDateIso || body.applicationDeadline || fallbackDeadlineRaw,
    expiryDurationDays,
    expiryDate: expiryDateIso,
    expiredAt: null,
    pausedAt: targetStatus === 'Paused' ? nowUtc.toISOString() : null,
    closedAt: targetStatus === 'Closed' ? nowUtc.toISOString() : null,
    renewalCount: 0,
    renewalHistory: [],
    expiryRemindersSent: { threeDayReminderAt: null, expiryDayReminderAt: null },
    applyLink: body.applyLink || '',
    externalApplication: Boolean(body.externalApplication),
    posted: isPublishingNow ? 'Just now' : targetStatus,
    postedHours: 1,
    status: targetStatus,
    approvalStatus: targetStatus === 'Pending' ? 'Pending' : targetStatus === 'Rejected' ? 'Rejected' : 'Approved',
    isActive: targetStatus === 'Active',
    featured: isPrivilegedAdmin(user) ? Boolean(body.featured) : false,
    match: Math.floor(75 + Math.random() * 20),
    why: 'Matches required technical criteria',
    verified: isPrivilegedAdmin(user)
      ? (body.verified !== undefined ? Boolean(body.verified) : true)
      : Boolean(user?.recruiterStatus === 'approved' || user?.status === 'approved'),
    companyType: body.companyType || 'Startup',
    industry: body.industry || 'Product / SaaS',
    directEmployer: true,
    easyApply: !body.externalApplication,
    immediate: true,
    walkin: false,
    relocation: false,
    visa: false,
    elig: `Min CGPA ${minCgpa} · Max backlogs ${body.backlogs || '0'}`,
    education: body.education || 'B.Tech / B.E.',
    eligibleCourses: Array.isArray(body.eligibleCourses) ? body.eligibleCourses : [],
    eligibleBranches: Array.isArray(body.eligibleBranches) ? body.eligibleBranches : [],
    eligibleBatches: Array.isArray(body.eligibleBatches) ? body.eligibleBatches : [],
    minimumAge: Number(body.minimumAge || 18),
    maximumAge: Number(body.maximumAge || 100),
    minimumBattleArenaLevel: Number(body.minimumBattleArenaLevel || 0),
    openings: parseInt(body.openings || '1', 10),
    minimumCGPA: minCgpa,
    cgpa: String(body.cgpa ?? minCgpa),
    backlogs: body.backlogs || '0',
    apps: 0,
    totalApplications: 0,
    views: 0,
    totalViews: 0,
    desc: description,
    description,
    publishedAt
  }

  if (isConnected) {
    try {
      const created = await Job.create(newJob)
      return withExpiryMetadata(clean(created))
    } catch {}
  }

  saveLocalCollection('jobs', [newJob, ...localJobs])
  return withExpiryMetadata(newJob)
}

const RESTRICTED_JOB_UPDATE_FIELDS = new Set([
  'id',
  '_id',
  'role',
  'createdBy',
  'ownerUid',
  'companyId',
  'status',
  'approvalStatus',
  'isActive',
  'verified',
  'featured',
  'apps',
  'totalApplications',
  'views',
  'totalViews',
  'expiredAt',
  'pausedAt',
  'closedAt',
  'publishedAt',
  'expiryDate',
  'renewalCount',
  'renewalHistory',
  'expiryRemindersSent',
  'moderatedBy',
  'moderatedAt',
  'rejectionReason'
])

function assertJobOwnership(existingJob, user) {
  if (!user) {
    throw new AppError('Authentication required.', 401)
  }
  if (isSuperAdminRole(user.role) || isAdminRole(user.role)) return true

  const hasOwner = Boolean(existingJob.createdBy || existingJob.ownerUid || existingJob.companyId)
  if (!hasOwner) {
    throw new AppError('Unauthorized: Only administrators may modify unowned job listings', 403)
  }

  const userUids = [user.uid, user._id].filter(Boolean).map(String)
  if (existingJob.createdBy && userUids.includes(String(existingJob.createdBy))) return true
  if (existingJob.ownerUid && userUids.includes(String(existingJob.ownerUid))) return true
  if (user.companyId && existingJob.companyId && sameId(existingJob.companyId, user.companyId)) return true

  throw new AppError('Unauthorized: You can only modify your own job listings', 403)
}

export async function updateJobRecord(rawId, updates, user = null, { allowSystemFields = false, systemExpiryUpdate = false } = {}) {
  const filter = buildAnyIdFilter(rawId)
  const stripped = stripId(updates)
  const cleanUpdates = {}
  for (const [k, v] of Object.entries(stripped)) {
    if (!allowSystemFields && RESTRICTED_JOB_UPDATE_FIELDS.has(k)) continue
    cleanUpdates[k] = v
  }
  let existing = null

  if (isConnected) {
    try {
      existing = await Job.findOne(filter).lean()
    } catch {}
  }
  const localJobs = getLocalCollection('jobs')
  if (!existing) {
    existing = localJobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
  }
  if (!existing) throw new AppError('Job not found', 404)

  if (!systemExpiryUpdate) {
    assertJobOwnership(existing, user)
  }

  if (isConnected) {
    try {
      const updated = await Job.findOneAndUpdate(filter, { $set: cleanUpdates }, { new: true, strict: false }).lean()
      if (updated) return clean(updated)
    } catch {}
  }

  const index = localJobs.findIndex((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
  localJobs[index] = { ...localJobs[index], ...cleanUpdates }
  saveLocalCollection('jobs', localJobs)
  return localJobs[index]
}

export async function deleteJobRecord(rawId, user = null) {
  const filter = buildAnyIdFilter(rawId)
  let existing = null

  if (isConnected) {
    try {
      existing = await Job.findOne(filter).lean()
    } catch {}
  }
  const localJobs = getLocalCollection('jobs')
  if (!existing) {
    existing = localJobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
  }
  if (!existing) throw new AppError('Job not found', 404)

  assertJobOwnership(existing, user)

  if (isConnected) {
    try {
      await Job.deleteOne(filter)
      await markOrphansForDeletedJob(existing)
      return true
    } catch {}
  }

  saveLocalCollection(
    'jobs',
    localJobs.filter((job) => !sameId(job.id, rawId) && !sameId(job._id, rawId))
  )
  await markOrphansForDeletedJob(existing)
  return true
}

export async function toggleJobActiveStatus(rawId, active, user = null) {
  return changeJobStatusRecord(rawId, { status: active ? 'Active' : 'Closed' }, user)
}

export async function changeJobStatusRecord(rawId, body = {}, user = null) {
  const filter = buildAnyIdFilter(rawId)
  let existing = null
  if (isConnected) {
    try {
      existing = await Job.findOne(filter).lean()
      if (existing) existing = clean(existing)
    } catch {}
  }
  const localJobs = getLocalCollection('jobs')
  if (!existing) {
    existing = localJobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId)) || null
  }
  if (!existing) throw new AppError('Job not found', 404)

  assertJobOwnership(existing, user)

  const currentStatus = resolveEffectiveJobStatus(existing)
  const targetStatus = validateStatusTransition(currentStatus, body.status, user)
  const platformSettings = await getPlatformSettings()
  const isAdmin = Boolean(user && (isAdminRole(user.role) || isSuperAdminRole(user.role)))
  if (targetStatus === 'Active' && currentStatus !== 'Active') {
    await assertRecruiterActiveJobQuota(user, platformSettings, existing.id ?? existing._id ?? rawId)
  }
  const now = new Date()
  const nowIso = now.toISOString()

  const updates = { status: targetStatus }
  if (targetStatus === 'Active') {
    const fallbackExpiry = normalizeExpiryDuration(platformSettings.defaultJobExpiryDays)
    const durationDays = normalizeExpiryDuration(body.expiryDurationDays ?? existing.expiryDurationDays ?? fallbackExpiry)
    const shouldComputeExpiry = !existing.expiryDate || isJobExpired(existing, now) || currentStatus === 'Draft' || currentStatus === 'Pending'
    updates.isActive = true
    updates.approvalStatus = 'Approved'
    updates.rejectionReason = ''
    updates.expiredAt = null
    updates.pausedAt = null
    updates.closedAt = null
    if (!existing.publishedAt || currentStatus === 'Draft' || currentStatus === 'Pending') {
      updates.publishedAt = nowIso
    }
    if (shouldComputeExpiry) {
      const newExp = calculateExpiryDate(now, durationDays)
      updates.expiryDurationDays = durationDays
      updates.expiryDate = newExp.toISOString()
      updates.deadline = formatUtcDateOnly(newExp)
      updates.applicationDeadline = updates.expiryDate
      updates.expiryRemindersSent = { threeDayReminderAt: null, expiryDayReminderAt: null }
    }
  } else if (targetStatus === 'Paused') {
    updates.isActive = false
    updates.pausedAt = nowIso
  } else if (targetStatus === 'Closed') {
    updates.isActive = false
    updates.closedAt = nowIso
  } else if (targetStatus === 'Expired') {
    updates.isActive = false
    updates.expiredAt = existing.expiredAt || nowIso
  } else if (targetStatus === 'Pending') {
    updates.isActive = false
    updates.approvalStatus = 'Pending'
  } else if (targetStatus === 'Draft') {
    updates.isActive = false
  } else if (targetStatus === 'Rejected') {
    updates.isActive = false
    updates.approvalStatus = 'Rejected'
    if (body.reason) updates.rejectionReason = body.reason
  }

  const updated = await updateJobRecord(rawId, updates, user, { allowSystemFields: true })
  if (isAdmin && currentStatus !== targetStatus && (!ALLOWED_RECRUITER_TRANSITIONS[currentStatus]?.has(targetStatus) || body.override)) {
    await logAdminAction({
      action: 'STATUS_TRANSITION_OVERRIDE',
      user: user?.uid || user?._id,
      emailId: user?.email || user?.emailId || '',
      username: user?.name || user?.username || 'Admin',
      reason: body.reason || 'Admin override of job status transition',
      metadata: {
        entityType: 'Job',
        entityId: existing.id ?? existing._id ?? rawId,
        fromStatus: currentStatus,
        toStatus: targetStatus
      }
    }).catch(() => {})
  }
  return withExpiryMetadata(updated)
}

export async function renewJobRecord(rawId, body = {}, user = null) {
  const filter = buildAnyIdFilter(rawId)
  let existing = null
  if (isConnected) {
    try {
      existing = await Job.findOne(filter).lean()
      if (existing) existing = clean(existing)
    } catch {}
  }
  const localJobs = getLocalCollection('jobs')
  if (!existing) {
    existing = localJobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId)) || null
  }
  if (!existing) throw new AppError('Job not found', 404)

  assertJobOwnership(existing, user)

  const currentStatus = resolveEffectiveJobStatus(existing)
  const isAdmin = Boolean(user && (isAdminRole(user.role) || isSuperAdminRole(user.role)))
  if (currentStatus === 'Rejected' && !isAdmin) {
    throw new AppError('Rejected jobs cannot be renewed directly without admin review.', 403)
  }
  if (['Draft', 'Pending'].includes(currentStatus)) {
    throw new AppError(`Cannot renew a job in ${currentStatus} status. Publish or await approval first.`, 400)
  }

  const platformSettings = await getPlatformSettings()
  const fallbackExpiry = normalizeExpiryDuration(platformSettings.defaultJobExpiryDays)
  const durationDays = normalizeExpiryDuration(body.expiryDurationDays ?? existing.expiryDurationDays ?? fallbackExpiry, {
    strict: body.expiryDurationDays !== undefined
  })

  const now = new Date()
  const nowIso = now.toISOString()
  const newExpiry = calculateExpiryDate(now, durationDays)
  const newExpiryIso = newExpiry.toISOString()

  const recruiterApproved = !user || isAdmin || user.status === 'approved' || user.recruiterStatus === 'approved'
  const requiresReview = body.requireApproval === true || (!isAdmin && (!recruiterApproved || platformSettings.requireJobApproval)) || existing.approvalStatus === 'Pending'
  const nextStatus = requiresReview ? 'Pending' : 'Active'
  if (nextStatus === 'Active' && currentStatus !== 'Active') {
    await assertRecruiterActiveJobQuota(user, platformSettings, existing.id ?? existing._id ?? rawId)
  }

  const historyEntry = {
    renewedAt: nowIso,
    renewedBy: user?.email || user?.name || 'Recruiter',
    previousExpiryDate: existing.expiryDate || null,
    newExpiryDate: nextStatus === 'Active' ? newExpiryIso : null,
    durationDays,
    previousStatus: currentStatus,
    nextStatus,
    notes: String(body.notes || '').trim().slice(0, 500)
  }

  const nextHistory = [...(Array.isArray(existing.renewalHistory) ? existing.renewalHistory : []), historyEntry]
  const nextCount = Number(existing.renewalCount || 0) + 1

  const updates = {
    status: nextStatus,
    isActive: nextStatus === 'Active',
    approvalStatus: nextStatus === 'Active' ? 'Approved' : 'Pending',
    publishedAt: nextStatus === 'Active' ? nowIso : existing.publishedAt || null,
    expiryDurationDays: durationDays,
    expiryDate: nextStatus === 'Active' ? newExpiryIso : null,
    deadline: nextStatus === 'Active' ? formatUtcDateOnly(newExpiry) : existing.deadline,
    applicationDeadline: nextStatus === 'Active' ? newExpiryIso : existing.applicationDeadline,
    expiredAt: null,
    pausedAt: null,
    closedAt: null,
    posted: nextStatus === 'Active' ? 'Renewed today' : 'Pending renewal approval',
    renewalCount: nextCount,
    renewalHistory: nextHistory,
    expiryRemindersSent: { threeDayReminderAt: null, expiryDayReminderAt: null }
  }

  const updated = await updateJobRecord(rawId, updates, user, { allowSystemFields: true })

  try {
    const existingNotifs = await listCollection(Notification, 'notifications', { newest: true })
    const maxId = existingNotifs.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0)
    await createInCollection(
      Notification,
      'notifications',
      {
        id: maxId + 1,
        type: 'job_renewed',
        jobId: existing.id ?? existing._id,
        recipientUid: existing.createdBy || null,
        title: `Job Renewed: "${existing.title}" renewed for ${durationDays} days (Status: ${nextStatus}).`,
        read: false,
        time: 'Just now',
        createdAt: nowIso
      },
      { prepend: true }
    )
  } catch {}

  return withExpiryMetadata(updated)
}

export async function getExpiringJobsSummary(user = null, { days = 7 } = {}) {
  const all = await loadAllJobs()
  const isAdmin = Boolean(user && (isAdminRole(user.role) || isSuperAdminRole(user.role)))
  const scoped = isAdmin
    ? all
    : all.filter((j) => doesJobBelongToRecruiter(j, user))

  const threshold = Math.max(1, Number(days) || 7)
  const expiringSoon = scoped.filter(
    (j) => j.effectiveStatus === 'Active' && j.remainingDays !== null && j.remainingDays >= 0 && j.remainingDays <= threshold
  )
  const expired = scoped.filter((j) => j.effectiveStatus === 'Expired')
  const paused = scoped.filter((j) => j.effectiveStatus === 'Paused')
  const closed = scoped.filter((j) => j.effectiveStatus === 'Closed')

  return {
    expiringSoon,
    expired,
    paused,
    closed,
    counts: {
      total: scoped.length,
      active: scoped.filter((j) => j.effectiveStatus === 'Active').length,
      expiringSoon: expiringSoon.length,
      expired: expired.length,
      paused: paused.length,
      closed: closed.length
    }
  }
}

export async function getJobFilterMetadata() {
  const stored = await getSetting(Setting, 'jobFilters', {})
  const safeStored = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
  const merged = { ...DEFAULT_JOB_FILTERS, ...safeStored }
  for (const [key, fallbackList] of Object.entries(DEFAULT_JOB_FILTERS)) {
    if (!Array.isArray(merged[key]) || merged[key].length === 0) {
      merged[key] = fallbackList
    }
  }
  return merged
}

export async function updateJobFilterMetadata(updates = {}) {
  const current = await getSetting(Setting, 'jobFilters', {})
  return setSetting(Setting, 'jobFilters', { ...current, ...stripId(updates) })
}

export async function getFeaturedJobsList() {
  const jobs = await loadAllJobs()
  return jobs
    .filter((job) => isJobPubliclyVisible(job) && (job.featured || (job.match || 0) >= 85))
    .slice(0, 12)
    .map(sanitizePublicJob)
}

export async function getRecommendedJobsList(user = null) {
  const jobs = (await loadAllJobs()).filter((job) => isJobPubliclyVisible(job))
  const savedProfile = user?.uid ? await getSetting(Setting, `profile_${user.uid}`, null) : null
  const rawSkills = [
    ...(Array.isArray(savedProfile?.skills) ? savedProfile.skills : []),
    ...(Array.isArray(user?.skills) ? user.skills : [])
  ]
  const userSkills = Array.from(new Set(rawSkills.map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
  const prefLocs = String(savedProfile?.preferredLocations || savedProfile?.city || user?.location || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const headlineTokens = String(savedProfile?.headline || user?.work || '')
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length >= 3)

  return jobs
    .map((job) => {
      const jobSkills = Array.isArray(job.skills) ? job.skills : []
      const matchedSkills = jobSkills.filter((sk) =>
        userSkills.some((us) => sk.toLowerCase().includes(us) || us.includes(sk.toLowerCase()))
      )
      const missingSkills = jobSkills.filter((sk) => !matchedSkills.includes(sk))
      const skillRatio = jobSkills.length > 0 ? matchedSkills.length / jobSkills.length : 0
      const skillPoints = userSkills.length > 0 ? Math.round(skillRatio * 55) : 25

      const locMatch = prefLocs.some(
        (pl) =>
          (job.loc || job.location || '').toLowerCase().includes(pl) ||
          (job.mode || job.workMode || '').toLowerCase().includes(pl) ||
          (job.mode || job.workMode || '').toLowerCase() === 'remote'
      )
      const locPoints = prefLocs.length > 0 ? (locMatch ? 20 : 5) : ((job.mode || '').toLowerCase() === 'remote' ? 15 : 10)

      const roleText = `${job.title || ''} ${job.category || ''} ${job.dept || ''}`.toLowerCase()
      const headlineHits = headlineTokens.filter((tk) => roleText.includes(tk)).length
      const rolePoints = headlineTokens.length > 0 ? Math.min(15, headlineHits * 7 + 3) : 8

      const trustPoints = job.verified ? 10 : 4
      const matchScore = Math.min(99, Math.max(45, skillPoints + locPoints + rolePoints + trustPoints))

      const reasons = []
      if (matchedSkills.length > 0) reasons.push(`Matches your ${matchedSkills.slice(0, 3).join(', ')} skill(s)`)
      if (headlineHits > 0) reasons.push(`Aligns with ${savedProfile?.headline || user?.work || job.category} target role`)
      if ((job.mode || '').toLowerCase() === 'remote' || locMatch) reasons.push(`Fits ${job.loc || job.location || 'Remote'} (${job.mode || 'Remote'}) preference`)
      if (job.verified) reasons.push('Verified employer')

      return {
        ...sanitizePublicJob(job),
        matchScore,
        matchedSkills,
        missingSkills,
        matchReason: reasons.join(' · ') || job.why || 'Aligned with public hiring trends'
      }
    })
    .sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0))
    .slice(0, 15)
}

export async function getSimilarJobsList(rawId) {
  const publicJobs = (await loadAllJobs()).filter((job) => isJobPubliclyVisible(job))
  const allJobs = await loadAllJobs()
  const base = allJobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
  if (!base) return publicJobs.slice(0, 6).map(sanitizePublicJob)
  const baseSkills = new Set((base.skills || []).map((item) => String(item).toLowerCase()))
  const baseCat = String(base.category || base.dept || '').toLowerCase()
  const baseMode = String(base.mode || base.workMode || '').toLowerCase()

  return publicJobs
    .filter((job) => !sameId(job.id, base.id) && !sameId(job._id, base._id))
    .map((job) => {
      const sharedSkills = (job.skills || []).filter((item) => baseSkills.has(String(item).toLowerCase()))
      const sameCategory = baseCat && String(job.category || job.dept || '').toLowerCase() === baseCat
      const sameMode = baseMode && String(job.mode || job.workMode || '').toLowerCase() === baseMode
      const simScore = sharedSkills.length * 4 + (sameCategory ? 3 : 0) + (sameMode ? 1 : 0)
      return { job, simScore }
    })
    .sort((a, b) => b.simScore - a.simScore || ((b.job.match || 0) - (a.job.match || 0)))
    .slice(0, 6)
    .map(({ job }) => sanitizePublicJob(job))
}

export async function validateBattleArenaEligibility(rawId, user = null) {
  const jobs = await loadAllJobs()
  const job = jobs.find((item) => sameId(item.id, rawId) || sameId(item._id, rawId))
  if (!job) throw new AppError('Job not found', 404)

  const requiredLevel = Number(job.minimumBattleArenaLevel || 0)
  const userLevel = Number(user?.battleArenaLevel ?? 1)
  const eligible = requiredLevel <= 0 || userLevel >= requiredLevel

  return {
    eligible,
    userLevel,
    requiredLevel,
    message: eligible
      ? `Battle Arena Level ${userLevel} meets requirement (${requiredLevel}).`
      : `Requires Battle Arena Level ${requiredLevel} (current: ${userLevel}). Use an Eligibility Code to bypass.`
  }
}

export async function getJobAnalyticsById(rawId, user = null) {
  const jobs = await loadAllJobs()
  const job = jobs.find((item) => sameId(item.id, rawId) || sameId(item._id, rawId))
  if (!job) throw new AppError('Job not found', 404)
  if (user && !isPrivilegedAdmin(user) && !doesJobBelongToRecruiter(job, user)) {
    throw new AppError('Access denied: job belongs to another company.', 403)
  }

  const key = normalizeIdValue(job.id ?? job._id)
  let apps = []
  if (isConnected) {
    try {
      const matches = typeof key === 'number' ? [key, String(key)] : [String(key)]
      apps = cleanAll(await Application.find({ $or: [{ jobId: { $in: matches } }, { job: { $in: matches } }] }).lean())
    } catch {
      apps = getLocalCollection('applications').filter((app) => sameId(app.jobId, key))
    }
  } else {
    apps = getLocalCollection('applications').filter((app) => sameId(app.jobId, key))
  }

  const byStatus = {}
  for (const appItem of apps) {
    const status = appItem.status || 'Applied'
    byStatus[status] = (byStatus[status] || 0) + 1
  }
  const views = Number(job.totalViews ?? job.views ?? 0)
  const totalApplications = Math.max(apps.length, Number(job.totalApplications ?? job.apps ?? 0))

  return {
    jobId: job.id ?? job._id,
    title: job.title,
    views,
    totalApplications,
    conversionRate: views > 0 ? Math.round((totalApplications / views) * 1000) / 10 : 0,
    byStatus
  }
}

export async function getAllJobsAnalyticsSummary(user = null) {
  let jobs = await loadAllJobs()
  if (user && !isPrivilegedAdmin(user)) {
    jobs = jobs.filter((job) => doesJobBelongToRecruiter(job, user))
  }
  const totalJobs = jobs.length
  const activeJobs = jobs.filter((job) => job.isActive !== false && (job.status || 'Active') !== 'Closed').length
  const totalViews = jobs.reduce((sum, job) => sum + Number(job.totalViews ?? job.views ?? 0), 0)
  const totalApplications = jobs.reduce((sum, job) => sum + Number(job.totalApplications ?? job.apps ?? 0), 0)

  return {
    totalJobs,
    activeJobs,
    closedJobs: totalJobs - activeJobs,
    totalViews,
    totalApplications
  }
}
