import mongoose from 'mongoose'
import { Application, Job, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { isAdminRole, isSuperAdminRole } from '../config/roles.js'
import { AppError } from '../utils/errors.js'
import { getAnnualSalaryNumber } from '../utils/salaryHelper.js'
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
import { buildAnyIdFilter, listCollection, normalizeIdValue, sameId } from './storageService.js'

const DEFAULT_JOB_FILTERS = {
  categories: ['Engineering', 'Data & AI', 'Product', 'Design', 'QA & Testing', 'DevOps & Cloud'],
  workModes: ['Remote', 'Hybrid', 'On-site'],
  jobTypes: ['Full-time', 'Intern', 'Part-time', 'Contract'],
  expLevels: ['Fresher', '0–1 yrs', '1–3 yrs', '3–5 yrs', '5+ yrs'],
  popularSkills: ['React', 'Node.js', 'JavaScript', 'TypeScript', 'Python', 'Java', 'SQL', 'MongoDB'],
  popularCities: ['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai', 'Delhi NCR', 'Kolkata', 'Chennai', 'Remote']
}

export async function loadAllJobs() {
  return listCollection(Job, 'jobs', { newest: true })
}

export function filterAndSortJobs(rawJobs, query = {}) {
  let jobs = [...(rawJobs || [])]
  const {
    q,
    title,
    category,
    mode,
    type,
    exp,
    location,
    loc,
    skills,
    minSalary,
    maxSalary,
    posted,
    verified,
    easyApply,
    ppo,
    duration,
    company,
    companyType,
    status,
    sort
  } = query

  if (q && q.trim()) {
    const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    jobs = jobs.filter((job) => {
      const corpus = [
        job.title || '',
        job.company || '',
        job.category || '',
        job.loc || job.location || '',
        job.state || '',
        job.dept || '',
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
    const categories = category.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (categories.length) {
      jobs = jobs.filter((job) => {
        const val = (job.category || job.dept || '').toLowerCase()
        return categories.some((cat) => val.includes(cat) || cat.includes(val))
      })
    }
  }

  if (mode && mode !== 'All') {
    const modes = mode.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (modes.length) {
      jobs = jobs.filter((job) => modes.includes((job.mode || job.workMode || '').toLowerCase()))
    }
  }

  if (type && type !== 'All') {
    const types = type.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (types.length) {
      jobs = jobs.filter((job) => {
        const jobType = (job.type || job.employmentType || '').toLowerCase()
        return types.some((item) => jobType.includes(item) || (item === 'intern' && jobType.includes('intern')))
      })
    }
  }

  if (exp && exp !== 'All') {
    const exps = exp.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
    if (exps.length) {
      jobs = jobs.filter((job) => {
        const expVal = (job.expLevel || job.experienceLevel || job.exp || '').toLowerCase()
        return exps.some((item) => expVal.includes(item) || item.includes(expVal))
      })
    }
  }

  const targetLocation = (location || loc || '').trim().toLowerCase()
  if (targetLocation && targetLocation !== 'all') {
    jobs = jobs.filter((job) =>
      `${job.loc || job.location || ''} ${job.state || ''} ${job.country || ''}`.toLowerCase().includes(targetLocation)
    )
  }

  if (skills && skills.trim()) {
    const skillList = skills.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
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

  if (posted && posted !== 'Any Time' && posted !== 'all') {
    const maxHours =
      posted === '24h' || posted === 'Last 24 Hours' ? 24 :
      posted === '3d' || posted === 'Last 3 Days' ? 72 :
      posted === '7d' || posted === 'Last 7 Days' ? 168 :
      posted === '15d' || posted === 'Last 15 Days' ? 360 :
      posted === '30d' || posted === 'Last 30 Days' ? 720 : Infinity
    if (maxHours !== Infinity) {
      jobs = jobs.filter((job) => (job.postedHours || 24) <= maxHours)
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
    const compTerm = company.trim().toLowerCase()
    jobs = jobs.filter((job) => (job.company || '').toLowerCase().includes(compTerm))
  }
  if (companyType && companyType !== 'All') {
    const normalizedType = companyType.toLowerCase()
    jobs = jobs.filter((job) => (job.companyType || '').toLowerCase() === normalizedType)
  }
  if (status && status !== 'All') {
    jobs = jobs.filter((job) => (job.status || '').toLowerCase() === status.toLowerCase())
  }

  const sortBy = sort || 'match'
  if (sortBy === 'match' || sortBy === 'relevance') {
    jobs.sort((a, b) => (b.match || 0) - (a.match || 0))
  } else if (sortBy === 'latest' || sortBy === 'newest') {
    jobs.sort((a, b) => (a.postedHours || 999) - (b.postedHours || 999) || ((b.id || 0) - (a.id || 0)))
  } else if (sortBy === 'oldest') {
    jobs.sort((a, b) => (b.postedHours || 0) - (a.postedHours || 0) || ((a.id || 0) - (b.id || 0)))
  } else if (sortBy === 'salary_high') {
    jobs.sort((a, b) => getAnnualSalaryNumber(b) - getAnnualSalaryNumber(a))
  } else if (sortBy === 'salary_low') {
    jobs.sort((a, b) => getAnnualSalaryNumber(a) - getAnnualSalaryNumber(b))
  } else if (sortBy === 'popular') {
    jobs.sort((a, b) => (b.apps || 0) - (a.apps || 0))
  } else if (sortBy === 'least_apps') {
    jobs.sort((a, b) => (a.apps || 0) - (b.apps || 0))
  }

  return jobs
}

export async function getJobByIdAndIncrementViews(rawId) {
  const filter = buildAnyIdFilter(rawId)
  if (isConnected) {
    try {
      const job = await Job.findOneAndUpdate(
        filter,
        { $inc: { views: 1, totalViews: 1 } },
        { new: true, strict: false }
      ).lean()
      if (job) return clean(job)
    } catch {}
  }

  const localJobs = getLocalCollection('jobs')
  const index = localJobs.findIndex((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
  if (index === -1) throw new AppError('Job not found', 404)

  const nextViews = (Number(localJobs[index].views ?? localJobs[index].totalViews) || 0) + 1
  localJobs[index] = { ...localJobs[index], views: nextViews, totalViews: nextViews }
  saveLocalCollection('jobs', localJobs)
  return localJobs[index]
}

export async function createJobRecord(body = {}, user = null) {
  const localJobs = getLocalCollection('jobs')
  const maxId = localJobs.reduce((max, job) => Math.max(max, Number(job.id) || 0), 0)
  const company = isConnected ? await getSetting(Setting, 'company', {}) : {}

  const creatorUid = user ? (user._id || user.uid) : 'seed_company_uid'
  const creatorCompany = (user && user.companyName) || body.company || company.name || '7CodeArena Partner'
  const workMode = body.workMode || body.mode || 'Remote'
  const employmentType = body.employmentType || body.type || 'Full-Time'
  const location = body.location || body.loc || 'Remote'
  const description = body.description || body.desc || ''
  const experienceLevel = body.experienceLevel || body.expLevel || body.exp || 'Fresher'
  const minCgpa = Number(body.minimumCGPA ?? body.cgpa ?? 7.0) || 0
  const deadlineRaw = body.applicationDeadline || body.deadline || '2026-12-31'

  const newJob = {
    id: maxId + 1,
    title: body.title || 'Untitled Role',
    company: creatorCompany,
    companyLogo: body.companyLogo || '',
    companyWebsite: body.companyWebsite || '',
    companyDescription: body.companyDescription || '',
    createdBy: creatorUid,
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
    deadline: typeof deadlineRaw === 'string' ? deadlineRaw : new Date(deadlineRaw).toISOString().slice(0, 10),
    applicationDeadline: deadlineRaw,
    applyLink: body.applyLink || '',
    externalApplication: Boolean(body.externalApplication),
    posted: 'Just now',
    postedHours: 1,
    status: body.status || (body.isActive === false ? 'Closed' : 'Active'),
    isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    featured: Boolean(body.featured),
    match: Math.floor(75 + Math.random() * 20),
    why: 'Matches required technical criteria',
    verified: body.verified !== undefined ? Boolean(body.verified) : true,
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
    publishedAt: new Date()
  }

  if (isConnected) {
    try {
      const created = await Job.create(newJob)
      return clean(created)
    } catch {}
  }

  saveLocalCollection('jobs', [newJob, ...localJobs])
  return newJob
}

function assertJobOwnership(existingJob, user) {
  if (!user || isSuperAdminRole(user.role) || isAdminRole(user.role)) return
  if (existingJob.createdBy && String(existingJob.createdBy) !== String(user.uid || user._id)) {
    throw new AppError('Unauthorized: You can only modify your own job listings', 403)
  }
}

export async function updateJobRecord(rawId, updates, user = null) {
  const filter = buildAnyIdFilter(rawId)
  const cleanUpdates = stripId(updates)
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
      return true
    } catch {}
  }

  saveLocalCollection(
    'jobs',
    localJobs.filter((job) => !sameId(job.id, rawId) && !sameId(job._id, rawId))
  )
  return true
}

export async function toggleJobActiveStatus(rawId, active, user = null) {
  return updateJobRecord(rawId, { isActive: Boolean(active), status: active ? 'Active' : 'Closed' }, user)
}

export async function getJobFilterMetadata() {
  return getSetting(Setting, 'jobFilters', DEFAULT_JOB_FILTERS)
}

export async function updateJobFilterMetadata(updates = {}) {
  const current = await getSetting(Setting, 'jobFilters', {})
  return setSetting(Setting, 'jobFilters', { ...current, ...stripId(updates) })
}

export async function getFeaturedJobsList() {
  const jobs = await loadAllJobs()
  return jobs.filter((job) => job.isActive !== false && (job.featured || (job.match || 0) >= 85)).slice(0, 12)
}

export async function getRecommendedJobsList(user = null) {
  const jobs = (await loadAllJobs()).filter((job) => job.isActive !== false)
  const skills = Array.isArray(user?.skills) ? user.skills.map((item) => item.toLowerCase()) : []
  return jobs
    .map((job) => {
      const overlap = (job.skills || []).filter((item) => skills.includes(String(item).toLowerCase())).length
      return { ...job, matchScore: Math.min(99, (job.match || 75) + overlap * 4) }
    })
    .sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0))
    .slice(0, 15)
}

export async function getSimilarJobsList(rawId) {
  const jobs = await loadAllJobs()
  const base = jobs.find((job) => sameId(job.id, rawId) || sameId(job._id, rawId))
  if (!base) return jobs.slice(0, 6)
  const baseSkills = new Set((base.skills || []).map((item) => String(item).toLowerCase()))
  return jobs
    .filter((job) => !sameId(job.id, base.id) && !sameId(job._id, base._id))
    .sort((a, b) => {
      const overlapA = (a.skills || []).filter((item) => baseSkills.has(String(item).toLowerCase())).length
      const overlapB = (b.skills || []).filter((item) => baseSkills.has(String(item).toLowerCase())).length
      return overlapB - overlapA
    })
    .slice(0, 6)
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

export async function getJobAnalyticsById(rawId) {
  const jobs = await loadAllJobs()
  const job = jobs.find((item) => sameId(item.id, rawId) || sameId(item._id, rawId))
  if (!job) throw new AppError('Job not found', 404)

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

export async function getAllJobsAnalyticsSummary() {
  const jobs = await loadAllJobs()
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
