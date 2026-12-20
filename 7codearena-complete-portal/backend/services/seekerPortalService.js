import { CompanyReview, Job, JobAlert, JobReport, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { AppError } from '../utils/errors.js'
import { getAnnualSalaryNumber } from '../utils/salaryHelper.js'
import {
  clean,
  cleanAll,
  NEWEST_FIRST,
  getLocalCollection,
  saveLocalCollection,
  getSetting,
  setSetting
} from '../utils/helpers.js'
import { loadAllJobs } from './jobService.js'

const DEFAULT_REVIEWS = [
  {
    id: 1,
    company: 'Northwind Labs',
    role: 'Frontend Engineer',
    rating: 4.6,
    reviewerName: 'Ananya K.',
    pros: 'Strong engineering culture, modern React stack, transparent code reviews.',
    cons: 'Fast-paced sprint deadlines during product launches.',
    interviewDifficulty: 'Moderate',
    interviewExperience: 'Round 1 live React coding + Round 2 component architecture discussion.',
    offerStatus: 'Received Offer',
    createdAt: '2026-10-25T10:00:00.000Z'
  },
  {
    id: 2,
    company: 'Brightpath Systems',
    role: 'Backend Developer Intern',
    rating: 4.3,
    reviewerName: 'Vikram S.',
    pros: 'Great mentorship on Node.js microservices and high PPO conversion rate.',
    cons: 'On-call rotation can be intense during releases.',
    interviewDifficulty: 'Moderate',
    interviewExperience: 'SQL schema design, REST API debugging, and Express middleware round.',
    offerStatus: 'Accepted Offer',
    createdAt: '2026-10-19T14:20:00.000Z'
  },
  {
    id: 3,
    company: 'Meridian Analytics',
    role: 'Data Analyst',
    rating: 4.1,
    reviewerName: 'Sneha R.',
    pros: 'Real FinTech datasets, supportive analytics leads, structured onboarding.',
    cons: 'Strict on-site attendance policy.',
    interviewDifficulty: 'Hard',
    interviewExperience: 'Case study with Python/SQL aggregations followed by leadership behavioral interview.',
    offerStatus: 'Interviewed',
    createdAt: '2026-10-12T09:30:00.000Z'
  }
]

function countMatchingJobs(jobs, alert) {
  const kw = String(alert.keyword || '').trim().toLowerCase()
  const loc = String(alert.location || '').trim().toLowerCase()
  const jt = String(alert.jobType || 'All').toLowerCase()
  const wm = String(alert.workMode || 'All').toLowerCase()
  const minSal = Number(alert.minSalary) || 0

  return jobs.filter((job) => {
    if (job.status && !['active', 'open'].includes(job.status.toLowerCase())) return false
    if (kw) {
      const hay = `${job.title} ${job.company} ${(job.skills || []).join(' ')} ${job.category || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    if (loc && !String(job.loc || job.location || '').toLowerCase().includes(loc) && !String(job.mode || '').toLowerCase().includes(loc)) {
      return false
    }
    if (jt !== 'all' && String(job.type || '').toLowerCase() !== jt) return false
    if (wm !== 'all' && String(job.mode || '').toLowerCase() !== wm) return false
    if (minSal > 0 && getAnnualSalaryNumber(job) < minSal) return false
    return true
  }).length
}

export async function getSavedJobIds(user = null) {
  const key = user?.uid ? `savedJobs_${user.uid}` : 'savedJobs'
  return getSetting(Setting, key, [])
}

export async function toggleSavedJobId(jobId, user = null) {
  const parsedId = Number.isFinite(Number(jobId)) && !String(jobId).match(/[a-f]/i) ? parseInt(jobId, 10) : jobId
  const key = user?.uid ? `savedJobs_${user.uid}` : 'savedJobs'
  let saved = await getSetting(Setting, key, [])
  saved = saved.includes(parsedId) ? saved.filter((id) => id !== parsedId) : [...saved, parsedId]
  await setSetting(Setting, key, saved)
  return saved
}

export async function getSavedJobsExpanded(user = null) {
  const savedIds = await getSavedJobIds(user)
  const jobs = await loadAllJobs()
  const savedSet = new Set((savedIds || []).map(String))
  return jobs.filter((job) => savedSet.has(String(job.id)) || savedSet.has(String(job._id)))
}

export async function listJobAlerts(user = null) {
  const uid = user?.uid
  let alerts = []
  if (isConnected) {
    try {
      const q = uid ? { $or: [{ userId: uid }, { userId: { $exists: false } }] } : {}
      alerts = cleanAll(await JobAlert.find(q).sort(NEWEST_FIRST).lean())
    } catch {
      alerts = getLocalCollection('jobAlerts')
    }
  } else {
    alerts = getLocalCollection('jobAlerts')
  }

  const jobs = await loadAllJobs()
  return alerts.map((alert) => ({ ...alert, matchedCount: countMatchingJobs(jobs, alert) }))
}

export async function createJobAlertRecord(data = {}, user = null) {
  const existing = getLocalCollection('jobAlerts')
  const maxId = existing.reduce((m, a) => Math.max(m, Number(a.id) || 0), 0)
  const newAlert = {
    id: maxId + 1,
    userId: user?.uid || 'guest',
    title: data.title,
    keyword: data.keyword || '',
    location: data.location || '',
    jobType: data.jobType || 'All',
    workMode: data.workMode || 'All',
    minSalary: Number(data.minSalary) || 0,
    frequency: data.frequency || 'daily',
    channels: data.channels || ['Email', 'In-App'],
    active: true,
    createdAt: new Date().toISOString()
  }

  const jobs = await loadAllJobs()
  const matchedCount = countMatchingJobs(jobs, newAlert)

  if (isConnected) {
    try {
      const created = clean(await JobAlert.create(newAlert))
      return { ...created, matchedCount }
    } catch {}
  }

  saveLocalCollection('jobAlerts', [newAlert, ...existing])
  return { ...newAlert, matchedCount }
}

export async function updateJobAlertRecord(id, updates = {}) {
  const numericId = parseInt(id, 10)
  if (isConnected) {
    try {
      const updated = await JobAlert.findOneAndUpdate(
        { id: numericId },
        { $set: updates },
        { new: true, strict: false }
      ).lean()
      if (updated) return clean(updated)
    } catch {}
  }
  const existing = getLocalCollection('jobAlerts')
  const idx = existing.findIndex((item) => item.id === numericId)
  if (idx === -1) throw new AppError('Job alert not found', 404)
  existing[idx] = { ...existing[idx], ...updates }
  saveLocalCollection('jobAlerts', existing)
  return existing[idx]
}

export async function deleteJobAlertRecord(id) {
  const numericId = parseInt(id, 10)
  if (isConnected) {
    try {
      await JobAlert.findOneAndDelete({ id: numericId })
    } catch {}
  }
  const existing = getLocalCollection('jobAlerts')
  saveLocalCollection('jobAlerts', existing.filter((item) => item.id !== numericId))
  return { deleted: true, id: numericId }
}

export async function listCompanyReviews(companyFilter = '') {
  let reviews = []
  if (isConnected) {
    try {
      reviews = cleanAll(await CompanyReview.find().sort(NEWEST_FIRST).lean())
    } catch {
      reviews = getLocalCollection('companyReviews')
    }
  } else {
    reviews = getLocalCollection('companyReviews')
  }
  if (!reviews.length) reviews = DEFAULT_REVIEWS

  if (companyFilter && companyFilter !== 'All') {
    const target = companyFilter.toLowerCase()
    reviews = reviews.filter((rev) => String(rev.company || '').toLowerCase().includes(target))
  }
  return reviews
}

export async function createCompanyReviewRecord(data = {}, user = null) {
  const existing = getLocalCollection('companyReviews')
  const baseList = existing.length ? existing : DEFAULT_REVIEWS
  const maxId = baseList.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)

  const newReview = {
    id: maxId + 1,
    userId: user?.uid || 'guest',
    company: data.company,
    role: data.role,
    rating: Number(data.rating),
    reviewerName: data.reviewerName || user?.name || '7CodeArena Candidate',
    pros: data.pros,
    cons: data.cons,
    interviewDifficulty: data.interviewDifficulty || 'Moderate',
    interviewExperience: data.interviewExperience,
    offerStatus: data.offerStatus || 'Interviewed',
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      const created = clean(await CompanyReview.create(newReview))
      return created
    } catch {}
  }

  saveLocalCollection('companyReviews', [newReview, ...baseList])
  return newReview
}

export async function computeSalaryInsights() {
  const jobs = await loadAllJobs()
  const byCategory = new Map()
  const roleBenchmarks = []

  for (const job of jobs) {
    const annual = getAnnualSalaryNumber(job)
    if (!annual) continue
    const cat = job.category || job.dept || 'Engineering'
    if (!byCategory.has(cat)) byCategory.set(cat, [])
    byCategory.get(cat).push(annual)

    roleBenchmarks.push({
      id: job.id,
      title: job.title,
      company: job.company,
      category: cat,
      type: job.type,
      mode: job.mode,
      pay: job.pay,
      annualSalary: annual,
      verified: Boolean(job.verified)
    })
  }

  const categoryInsights = Array.from(byCategory.entries()).map(([category, salaries]) => {
    const avg = Math.round(salaries.reduce((sum, val) => sum + val, 0) / salaries.length)
    return {
      category,
      count: salaries.length,
      minAnnual: Math.min(...salaries),
      maxAnnual: Math.max(...salaries),
      avgAnnual: avg,
      avgLpa: Number((avg / 100000).toFixed(1))
    }
  })

  roleBenchmarks.sort((a, b) => b.annualSalary - a.annualSalary)

  return {
    totalBenchmarkRoles: roleBenchmarks.length,
    categoryInsights,
    topPayingRoles: roleBenchmarks.slice(0, 8),
    internshipStipends: roleBenchmarks.filter((role) => (role.type || '').toLowerCase().includes('intern'))
  }
}

export async function createJobReportRecord(data = {}, user = null) {
  const existing = getLocalCollection('jobReports')
  const maxId = existing.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)

  const report = {
    id: maxId + 1,
    userId: user?.uid || 'guest',
    jobId: data.jobId,
    jobTitle: data.jobTitle || '',
    company: data.company || '',
    reason: data.reason,
    details: data.details || '',
    status: 'Under Review',
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      return clean(await JobReport.create(report))
    } catch {}
  }

  saveLocalCollection('jobReports', [report, ...existing])
  return report
}

export async function listJobReports() {
  if (isConnected) {
    try {
      return cleanAll(await JobReport.find().sort(NEWEST_FIRST).lean())
    } catch {}
  }
  return getLocalCollection('jobReports')
}
