import { z } from 'zod'
import { Job, JobAlert, CompanyReview, JobReport } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'
import { getAnnualSalaryNumber } from './jobController.js'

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

const alertSchema = z.object({
  title: z.string().min(1, 'Alert name is required').max(120),
  keyword: z.string().optional().default(''),
  location: z.string().optional().default(''),
  jobType: z.string().optional().default('All'),
  workMode: z.string().optional().default('All'),
  minSalary: z.union([z.number(), z.string()]).optional().default(0),
  frequency: z.enum(['instant', 'daily', 'weekly']).default('daily'),
  channels: z.array(z.string()).optional().default(['Email', 'In-App'])
})

const reviewSchema = z.object({
  company: z.string().min(1, 'Company name is required').max(120),
  role: z.string().min(1, 'Role is required').max(120),
  rating: z.number().min(1).max(5),
  reviewerName: z.string().optional().default('7CodeArena Candidate'),
  pros: z.string().min(3, 'Pros are required').max(1000),
  cons: z.string().min(3, 'Cons are required').max(1000),
  interviewDifficulty: z.enum(['Easy', 'Moderate', 'Hard']).default('Moderate'),
  interviewExperience: z.string().min(5, 'Share brief interview experience').max(1500),
  offerStatus: z.string().optional().default('Interviewed')
})

const reportSchema = z.object({
  jobId: z.union([z.number(), z.string()]),
  jobTitle: z.string().optional().default(''),
  company: z.string().optional().default(''),
  reason: z.string().min(3, 'Please select a reason'),
  details: z.string().optional().default('')
})

async function loadJobsSafe() {
  if (isConnected) {
    try {
      return cleanAll(await Job.find().lean())
    } catch {}
  }
  return getLocalCollection('jobs')
}

function countMatchingJobs(jobs, alert) {
  const kw = (alert.keyword || '').trim().toLowerCase()
  const loc = (alert.location || '').trim().toLowerCase()
  const jt = (alert.jobType || 'All').toLowerCase()
  const wm = (alert.workMode || 'All').toLowerCase()
  const minSal = Number(alert.minSalary) || 0

  return jobs.filter(j => {
    if (j.status && !['active', 'open'].includes(j.status.toLowerCase())) return false
    if (kw) {
      const hay = `${j.title} ${j.company} ${(j.skills || []).join(' ')} ${j.category || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    if (loc && !(j.loc || '').toLowerCase().includes(loc) && !(j.mode || '').toLowerCase().includes(loc)) {
      return false
    }
    if (jt !== 'all' && (j.type || '').toLowerCase() !== jt) return false
    if (wm !== 'all' && (j.mode || '').toLowerCase() !== wm) return false
    if (minSal > 0 && getAnnualSalaryNumber(j) < minSal) return false
    return true
  }).length
}

// GET /api/job-alerts
export const getJobAlerts = wrap(async (req, res) => {
  const uid = req.user?.uid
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

  const jobs = await loadJobsSafe()
  const enriched = alerts.map(a => ({
    ...a,
    matchingCount: countMatchingJobs(jobs, a)
  }))
  res.json(enriched)
})

// POST /api/job-alerts
export const createJobAlert = wrap(async (req, res) => {
  const parsed = alertSchema.safeParse(req.body || {})
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid job alert details', details: parsed.error.flatten().fieldErrors })
  }

  const data = parsed.data
  const existing = getLocalCollection('jobAlerts')
  const maxId = existing.reduce((m, a) => Math.max(m, Number(a.id) || 0), 0)
  const jobs = await loadJobsSafe()

  const newAlert = {
    id: maxId + 1,
    userId: req.user?.uid || 'guest',
    ...data,
    minSalary: Number(data.minSalary) || 0,
    active: true,
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      const created = await JobAlert.create(newAlert)
      return res.status(201).json({ ...clean(created), matchingCount: countMatchingJobs(jobs, newAlert) })
    } catch {}
  }

  saveLocalCollection('jobAlerts', [newAlert, ...existing])
  res.status(201).json({ ...newAlert, matchingCount: countMatchingJobs(jobs, newAlert) })
})

// PATCH /api/job-alerts/:id
export const updateJobAlert = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const updates = req.body || {}

  if (isConnected) {
    try {
      const updated = await JobAlert.findOneAndUpdate({ id }, { $set: updates }, { new: true, strict: false }).lean()
      if (updated) return res.json(clean(updated))
    } catch {}
  }

  const list = getLocalCollection('jobAlerts')
  const idx = list.findIndex(a => a.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Job alert not found' })
  list[idx] = { ...list[idx], ...updates }
  saveLocalCollection('jobAlerts', list)
  res.json(list[idx])
})

// DELETE /api/job-alerts/:id
export const deleteJobAlert = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (isConnected) {
    try {
      await JobAlert.findOneAndDelete({ id })
    } catch {}
  }
  const list = getLocalCollection('jobAlerts')
  saveLocalCollection('jobAlerts', list.filter(a => a.id !== id))
  res.json({ deleted: true, id })
})

// GET /api/reviews
export const getCompanyReviews = wrap(async (req, res) => {
  const { company } = req.query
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

  if (!reviews.length) {
    reviews = DEFAULT_REVIEWS
  }

  if (company && company !== 'All') {
    const q = company.toLowerCase()
    reviews = reviews.filter(r => (r.company || '').toLowerCase().includes(q))
  }
  res.json(reviews)
})

// POST /api/reviews
export const createCompanyReview = wrap(async (req, res) => {
  const body = req.body || {}
  const parsed = reviewSchema.safeParse({
    ...body,
    rating: Number(body.rating)
  })
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors })
  }

  const existing = getLocalCollection('companyReviews')
  const baseList = existing.length ? existing : DEFAULT_REVIEWS
  const maxId = baseList.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)

  const newReview = {
    id: maxId + 1,
    userId: req.user?.uid || 'guest',
    ...parsed.data,
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      const created = await CompanyReview.create(newReview)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('companyReviews', [newReview, ...baseList])
  res.status(201).json(newReview)
})

// GET /api/salary-insights
export const getSalaryInsights = wrap(async (_req, res) => {
  const jobs = await loadJobsSafe()
  const withAnnual = jobs.map(j => ({
    ...j,
    annualPay: getAnnualSalaryNumber(j)
  })).filter(j => j.annualPay > 0)

  const groupAvg = (keyFn) => {
    const map = new Map()
    withAnnual.forEach(j => {
      const key = keyFn(j)
      if (!key) return
      if (!map.has(key)) map.set(key, { label: key, count: 0, total: 0, min: Infinity, max: 0 })
      const entry = map.get(key)
      entry.count += 1
      entry.total += j.annualPay
      entry.min = Math.min(entry.min, j.annualPay)
      entry.max = Math.max(entry.max, j.annualPay)
    })
    return Array.from(map.values()).map(item => ({
      label: item.label,
      count: item.count,
      avgAnnual: Math.round(item.total / item.count),
      minAnnual: item.min === Infinity ? 0 : item.min,
      maxAnnual: item.max
    })).sort((a, b) => b.avgAnnual - a.avgAnnual)
  }

  const internships = jobs.filter(j => (j.type || '').toLowerCase().includes('intern') && (j.stipendAmount || 0) > 0)
  const avgStipend = internships.length
    ? Math.round(internships.reduce((s, j) => s + Number(j.stipendAmount), 0) / internships.length)
    : 0

  const fullTime = withAnnual.filter(j => !(j.type || '').toLowerCase().includes('intern'))
  const avgFullTimeAnnual = fullTime.length
    ? Math.round(fullTime.reduce((s, j) => s + j.annualPay, 0) / fullTime.length)
    : 0

  res.json({
    summary: {
      jobsAnalyzed: withAnnual.length,
      avgFullTimeAnnual,
      avgMonthlyStipend: avgStipend,
      highestAnnual: withAnnual.length ? Math.max(...withAnnual.map(j => j.annualPay)) : 0
    },
    byCategory: groupAvg(j => j.category || j.dept).slice(0, 8),
    byCity: groupAvg(j => j.loc).slice(0, 8),
    byExperience: groupAvg(j => j.expLevel || j.exp).slice(0, 6),
    byWorkMode: groupAvg(j => j.mode)
  })
})

// POST /api/job-reports
export const createJobReport = wrap(async (req, res) => {
  const parsed = reportSchema.safeParse(req.body || {})
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid report payload', details: parsed.error.flatten().fieldErrors })
  }

  const list = getLocalCollection('jobReports')
  const maxId = list.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)
  const report = {
    id: maxId + 1,
    userId: req.user?.uid || 'guest',
    ...parsed.data,
    status: 'Under Review',
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      const created = await JobReport.create(report)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('jobReports', [report, ...list])
  res.status(201).json(report)
})

// GET /api/job-reports
export const getJobReports = wrap(async (_req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await JobReport.find().sort(NEWEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('jobReports'))
})
