import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { Job, Application, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, getSetting, setSetting, stripId, NEWEST_FIRST, getLocalCollection } from '../utils/helpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_FILE = path.join(__dirname, '..', 'data', 'db.json')

function loadLocalJobs() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'))
      return data.jobs || []
    }
  } catch (err) {
    console.error('Error loading local jobs:', err.message)
  }
  return []
}

function saveLocalJobs(jobs) {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'))
      data.jobs = jobs
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8')
    }
  } catch (err) {
    console.error('Error saving local jobs:', err.message)
  }
}

// Normalized salary calculation in INR / year for consistent numerical comparison
export function getAnnualSalaryNumber(j) {
  if (typeof j.salaryMax === 'number' && j.salaryMax > 0) return j.salaryMax
  if (typeof j.salaryMin === 'number' && j.salaryMin > 0) return j.salaryMin
  if (typeof j.stipendAmount === 'number' && j.stipendAmount > 0) return j.stipendAmount * 12

  const p = (j.pay || '').toLowerCase()
  if (p.includes('lpa')) {
    const match = p.match(/(\d+(?:\.\d+)?)/g)
    if (match) {
      const nums = match.map(Number)
      return Math.max(...nums) * 100000
    }
  }
  if (p.includes('/month') || p.includes('month') || p.includes('/mo')) {
    const match = p.replace(/,/g, '').match(/(\d+)/g)
    if (match) {
      const nums = match.map(Number)
      return Math.max(...nums) * 12
    }
  }
  return 0
}

// GET /api/jobs
export const getJobs = wrap(async (req, res) => {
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
    salaryPeriod,
    posted,
    verified,
    easyApply,
    ppo,
    duration,
    companyType,
    industry,
    status,
    sort
  } = req.query

  let jobs = []
  if (isConnected) {
    try {
      jobs = cleanAll(await Job.find().sort(NEWEST_FIRST).lean())
    } catch (err) {
      console.warn('Mongoose query failed, using local cache:', err.message)
      jobs = loadLocalJobs()
    }
  } else {
    jobs = loadLocalJobs()
  }

  // 1. General search: q (multi-keyword, tokenized)
  if (q && q.trim()) {
    const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    jobs = jobs.filter(j => {
      const corpus = [
        j.title || '',
        j.company || '',
        j.category || '',
        j.loc || '',
        j.state || '',
        j.dept || '',
        j.desc || '',
        ...(j.skills || [])
      ].join(' ').toLowerCase()
      return tokens.every(token => corpus.includes(token))
    })
  }

  // 2. Title search
  if (title && title.trim()) {
    const t = title.trim().toLowerCase()
    jobs = jobs.filter(j => (j.title || '').toLowerCase().includes(t))
  }

  // 3. Category filter (supports comma-separated)
  if (category && category !== 'All') {
    const categories = category.split(',').map(c => c.trim().toLowerCase()).filter(Boolean)
    if (categories.length > 0) {
      jobs = jobs.filter(j => {
        const c = (j.category || j.dept || '').toLowerCase()
        return categories.some(cat => c.includes(cat) || cat.includes(c))
      })
    }
  }

  // 4. Work Mode filter (Remote, Hybrid, On-site)
  if (mode && mode !== 'All') {
    const modes = mode.split(',').map(m => m.trim().toLowerCase()).filter(Boolean)
    if (modes.length > 0) {
      jobs = jobs.filter(j => modes.includes((j.mode || '').toLowerCase()))
    }
  }

  // 5. Job Type filter (Full-time, Internship, Part-time, Contract, etc.)
  if (type && type !== 'All') {
    const types = type.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
    if (types.length > 0) {
      jobs = jobs.filter(j => {
        const jType = (j.type || '').toLowerCase()
        return types.some(t => jType.includes(t) || (t === 'intern' && jType.includes('intern')))
      })
    }
  }

  // 6. Experience Level filter
  if (exp && exp !== 'All') {
    const exps = exp.split(',').map(e => e.trim().toLowerCase()).filter(Boolean)
    if (exps.length > 0) {
      jobs = jobs.filter(j => {
        const jExp = (j.expLevel || j.exp || '').toLowerCase()
        return exps.some(e => jExp.includes(e) || e.includes(jExp))
      })
    }
  }

  // 7. Location search / filter
  const targetLoc = (location || loc || '').trim().toLowerCase()
  if (targetLoc && targetLoc !== 'all') {
    jobs = jobs.filter(j => {
      const l = (j.loc || '').toLowerCase()
      const s = (j.state || '').toLowerCase()
      const c = (j.country || '').toLowerCase()
      return l.includes(targetLoc) || s.includes(targetLoc) || c.includes(targetLoc)
    })
  }

  // 8. Technical Skills filter (comma-separated, matches any)
  if (skills && skills.trim()) {
    const skillList = skills.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    if (skillList.length > 0) {
      jobs = jobs.filter(j => {
        const jobSkills = (j.skills || []).map(s => String(s).toLowerCase())
        return skillList.some(reqSkill => jobSkills.some(js => js.includes(reqSkill) || reqSkill.includes(js)))
      })
    }
  }

  // 9. Salary range filter (minSalary / maxSalary)
  if (minSalary && !isNaN(Number(minSalary))) {
    const minVal = Number(minSalary)
    jobs = jobs.filter(j => getAnnualSalaryNumber(j) >= minVal)
  }
  if (maxSalary && !isNaN(Number(maxSalary))) {
    const maxVal = Number(maxSalary)
    jobs = jobs.filter(j => getAnnualSalaryNumber(j) <= maxVal)
  }

  // 10. Date posted filter
  if (posted && posted !== 'Any Time' && posted !== 'all') {
    const maxHours =
      posted === '24h' || posted === 'Last 24 Hours' ? 24 :
      posted === '3d' || posted === 'Last 3 Days' ? 72 :
      posted === '7d' || posted === 'Last 7 Days' ? 168 :
      posted === '15d' || posted === 'Last 15 Days' ? 360 :
      posted === '30d' || posted === 'Last 30 Days' ? 720 : Infinity
    if (maxHours !== Infinity) {
      jobs = jobs.filter(j => (j.postedHours || 24) <= maxHours)
    }
  }

  // 11. Internship specifics
  if (ppo === 'true' || ppo === true) {
    jobs = jobs.filter(j => j.ppo === true)
  }
  if (duration && !isNaN(Number(duration))) {
    const durNum = Number(duration)
    jobs = jobs.filter(j => !j.duration || j.duration === durNum)
  }

  // 12. Verified Company
  if (verified === 'true' || verified === true) {
    jobs = jobs.filter(j => j.verified === true)
  }

  // 13. Easy Apply
  if (easyApply === 'true' || easyApply === true) {
    jobs = jobs.filter(j => j.easyApply === true)
  }

  // 14. Company Type
  if (companyType && companyType !== 'All') {
    const ct = companyType.toLowerCase()
    jobs = jobs.filter(j => (j.companyType || '').toLowerCase() === ct)
  }

  // 15. Status filter
  if (status && status !== 'All') {
    jobs = jobs.filter(j => (j.status || '').toLowerCase() === status.toLowerCase())
  }

  // 16. Sorting
  const sortBy = sort || 'match'
  if (sortBy === 'match' || sortBy === 'relevance') {
    jobs.sort((a, b) => (b.match || 0) - (a.match || 0))
  } else if (sortBy === 'latest' || sortBy === 'newest') {
    jobs.sort((a, b) => (a.postedHours || 999) - (b.postedHours || 999) || (b.id - a.id))
  } else if (sortBy === 'oldest') {
    jobs.sort((a, b) => (b.postedHours || 0) - (a.postedHours || 0) || (a.id - b.id))
  } else if (sortBy === 'salary_high') {
    jobs.sort((a, b) => getAnnualSalaryNumber(b) - getAnnualSalaryNumber(a))
  } else if (sortBy === 'salary_low') {
    jobs.sort((a, b) => getAnnualSalaryNumber(a) - getAnnualSalaryNumber(b))
  } else if (sortBy === 'popular') {
    jobs.sort((a, b) => (b.apps || 0) - (a.apps || 0))
  } else if (sortBy === 'least_apps') {
    jobs.sort((a, b) => (a.apps || 0) - (b.apps || 0))
  }

  res.json(jobs)
})

// GET /api/jobs/:id
export const getJobById = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (isConnected) {
    try {
      const job = await Job.findOneAndUpdate(
        { id },
        { $inc: { views: 1 } },
        { new: true, strict: false }
      ).lean()
      if (job) return res.json(clean(job))
    } catch {}
  }
  const localJobs = loadLocalJobs()
  const idx = localJobs.findIndex(j => j.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Job not found' })
  localJobs[idx] = { ...localJobs[idx], views: (localJobs[idx].views || 0) + 1 }
  saveLocalJobs(localJobs)
  res.json(localJobs[idx])
})

// POST /api/jobs & /job/create
export const createJob = wrap(async (req, res) => {
  const body = req.body || {}
  const localJobs = loadLocalJobs()
  const maxId = localJobs.reduce((m, j) => Math.max(m, j.id || 0), 0)
  const company = isConnected ? await getSetting(Setting, 'company', {}) : {}

  const creatorUid = req.user ? (req.user._id || req.user.uid) : 'seed_company_uid'
  const creatorCompany = (req.user && req.user.companyName) || body.company || company.name || '7CodeArena Partner'

  const workMode = body.workMode || body.mode || 'Remote'
  const employmentType = body.employmentType || body.type || 'Full-Time'
  const location = body.location || body.loc || 'Remote'
  const description = body.description || body.desc || ''
  const experienceLevel = body.experienceLevel || body.expLevel || body.exp || 'Fresher'
  const minCgpaVal = Number(body.minimumCGPA ?? body.cgpa ?? 7.0) || 0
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
    pay: body.salary || body.pay || (body.salaryMin && body.salaryMax ? `₹${Math.round(body.salaryMin / 100000)}–${Math.round(body.salaryMax / 100000)} LPA` : '₹6–10 LPA'),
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
    elig: `Min CGPA ${minCgpaVal} · Max backlogs ${body.backlogs || '0'}`,
    education: body.education || 'B.Tech / B.E.',
    eligibleCourses: Array.isArray(body.eligibleCourses) ? body.eligibleCourses : [],
    eligibleBranches: Array.isArray(body.eligibleBranches) ? body.eligibleBranches : [],
    eligibleBatches: Array.isArray(body.eligibleBatches) ? body.eligibleBatches : [],
    minimumAge: Number(body.minimumAge || 18),
    maximumAge: Number(body.maximumAge || 100),
    minimumBattleArenaLevel: Number(body.minimumBattleArenaLevel || 0),
    openings: parseInt(body.openings || '1', 10),
    minimumCGPA: minCgpaVal,
    cgpa: String(body.cgpa ?? minCgpaVal),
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
      return res.status(201).json({ ...clean(created), job: clean(created), message: 'Job created successfully' })
    } catch {}
  }

  saveLocalJobs([newJob, ...localJobs])
  res.status(201).json({ ...newJob, job: newJob, message: 'Job created successfully' })
})

// PUT/PATCH /api/jobs/:id & /job/update/:jobId
export const updateJob = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const numId = parseInt(rawId, 10)
  const filter = mongoose.Types.ObjectId.isValid(rawId)
    ? { $or: [{ _id: rawId }, ...(Number.isFinite(numId) ? [{ id: numId }] : [])] }
    : { id: numId }

  // Ownership verification: superadmin can edit any job; admin can only edit their own
  if (req.user && !['superadmin', 'super_admin'].includes(req.user.role)) {
    let existingJob = null
    if (isConnected) {
      try {
        existingJob = await Job.findOne(filter).lean()
      } catch {}
    }
    if (!existingJob) {
      const localJobs = loadLocalJobs()
      existingJob = localJobs.find(j => String(j.id) === String(rawId) || String(j._id) === String(rawId))
    }
    if (!existingJob) return res.status(404).json({ error: 'Job not found' })
    if (existingJob.createdBy && String(existingJob.createdBy) !== String(req.user.uid || req.user._id)) {
      return res.status(403).json({ error: 'Unauthorized: You can only update your own job postings' })
    }
  }

  const patch = stripId(req.body || {})
  if (patch.location && !patch.loc) patch.loc = patch.location
  if (patch.loc && !patch.location) patch.location = patch.loc
  if (patch.workMode && !patch.mode) patch.mode = patch.workMode
  if (patch.mode && !patch.workMode) patch.workMode = patch.mode
  if (patch.employmentType && !patch.type) patch.type = patch.employmentType
  if (patch.type && !patch.employmentType) patch.employmentType = patch.type
  if (patch.description && !patch.desc) patch.desc = patch.description
  if (patch.desc && !patch.description) patch.description = patch.desc
  if (patch.experienceLevel && !patch.expLevel) {
    patch.expLevel = patch.experienceLevel
    if (!patch.exp) patch.exp = patch.experienceLevel
  }
  if (patch.applicationDeadline && !patch.deadline) {
    patch.deadline = typeof patch.applicationDeadline === 'string'
      ? patch.applicationDeadline.slice(0, 10)
      : new Date(patch.applicationDeadline).toISOString().slice(0, 10)
  }
  if (patch.deadline && !patch.applicationDeadline) patch.applicationDeadline = patch.deadline
  if (patch.minimumCGPA !== undefined && patch.cgpa === undefined) patch.cgpa = String(patch.minimumCGPA)
  if (patch.cgpa !== undefined && patch.minimumCGPA === undefined) patch.minimumCGPA = Number(patch.cgpa) || 0
  if (patch.isActive !== undefined && !patch.status) patch.status = patch.isActive ? 'Active' : 'Closed'
  if (patch.status && patch.isActive === undefined) patch.isActive = !['Closed', 'Expired', 'Draft', 'Paused'].includes(patch.status)

  if (isConnected) {
    try {
      const updated = await Job.findOneAndUpdate(filter, { $set: patch }, { new: true, strict: false }).lean()
      if (updated) return res.json({ ...clean(updated), job: clean(updated), message: 'Job updated successfully' })
    } catch {}
  }

  const localJobs = loadLocalJobs()
  const idx = localJobs.findIndex(j => String(j.id) === String(rawId) || String(j._id) === String(rawId))
  if (idx === -1) return res.status(404).json({ error: 'Job not found' })
  localJobs[idx] = { ...localJobs[idx], ...patch }
  saveLocalJobs(localJobs)
  res.json({ ...localJobs[idx], job: localJobs[idx], message: 'Job updated successfully' })
})

// DELETE /api/jobs/:id & /job/delete/:jobId
export const deleteJob = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const numId = parseInt(rawId, 10)
  const filter = mongoose.Types.ObjectId.isValid(rawId)
    ? { $or: [{ _id: rawId }, ...(Number.isFinite(numId) ? [{ id: numId }] : [])] }
    : { id: numId }

  let existingJob = null
  if (isConnected) {
    try {
      existingJob = await Job.findOne(filter).lean()
    } catch {}
  }
  if (!existingJob) {
    const localJobs = loadLocalJobs()
    existingJob = localJobs.find(j => String(j.id) === String(rawId) || String(j._id) === String(rawId))
  }
  if (!existingJob) return res.status(404).json({ error: 'Job not found' })

  // Ownership check: superadmin can delete any job; admin can only delete their own
  if (req.user && !['superadmin', 'super_admin'].includes(req.user.role)) {
    if (existingJob.createdBy && String(existingJob.createdBy) !== String(req.user.uid || req.user._id)) {
      return res.status(403).json({ error: 'Unauthorized: You can only delete your own job postings' })
    }
  }

  if (isConnected) {
    try {
      await Job.findOneAndDelete(filter)
    } catch {}
  }

  const localJobs = loadLocalJobs()
  const filtered = localJobs.filter(j => String(j.id) !== String(rawId) && String(j._id) !== String(rawId))
  saveLocalJobs(filtered)
  res.json({ message: 'Job deleted successfully', id: rawId })
})

// GET /api/jobs/filters & /api/jobs/metadata - Complete dynamic filter metadata from database
export const getJobFilters = wrap(async (req, res) => {
  // 1. Fetch configured jobFilters document from MongoDB Setting or db.json
  const storedFilters = await getSetting(Setting, 'jobFilters', null)

  // 2. Fetch all jobs from MongoDB (or local cache)
  let jobs = []
  if (isConnected) {
    try {
      jobs = cleanAll(await Job.find().lean())
    } catch {
      jobs = loadLocalJobs()
    }
  } else {
    jobs = loadLocalJobs()
  }

  // 3. Dynamically extract distinct facets from all jobs currently in the database
  const dbCategories = [...new Set(jobs.map(j => j.category || j.dept).filter(Boolean))]
  const dbModes = [...new Set(jobs.map(j => j.mode).filter(Boolean))]
  const dbTypes = [...new Set(jobs.map(j => j.type).filter(Boolean))]
  const dbExpLevels = [...new Set(jobs.map(j => j.expLevel || j.exp).filter(Boolean))]
  const dbSkills = [...new Set(jobs.flatMap(j => j.skills || []).filter(Boolean))]
  const dbCities = [...new Set(jobs.map(j => j.loc).filter(Boolean))]
  const dbEducations = [...new Set(jobs.map(j => j.education).filter(Boolean))]
  const dbCompanyTypes = [...new Set(jobs.map(j => j.companyType).filter(Boolean))]
  const dbIndustries = [...new Set(jobs.map(j => j.industry).filter(Boolean))]
  const dbCompanies = [...new Set(jobs.map(j => j.company).filter(Boolean))]

  const base = storedFilters || {}
  const categories = [...new Set([...(base.categories || []), ...dbCategories])]
  const workModes = [...new Set([...(base.workModes || ['Remote', 'Hybrid', 'On-site']), ...dbModes])]
  const jobTypes = [...new Set([...(base.jobTypes || ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance', 'Temporary', 'Apprenticeship']), ...dbTypes])]
  const expLevels = [...new Set([...(base.expLevels || ['Fresher', 'Internship / Trainee', '0–1 Years', '1–2 Years', '2–3 Years', '3–5 Years', '5–8 Years', '8+ Years']), ...dbExpLevels])]
  const popularSkills = [...new Set([...(base.popularSkills || []), ...dbSkills])]
  const popularCities = [...new Set([...(base.popularCities || []), ...dbCities])]
  const educationOptions = [...new Set([...(base.educationOptions || []), ...dbEducations])]
  const companyTypes = [...new Set([...(base.companyTypes || ['Startup', 'MNC', 'Small Company', 'Medium Company', 'Large Company']), ...dbCompanyTypes])]
  const industries = [...new Set([...(base.industries || []), ...dbIndustries])]
  const popularSearches = base.popularSearches || [
    'React Developer', 'Remote Internship', 'Data Scientist', 'Full Stack MERN', 'Python', 'Fresher Jobs', 'UI/UX Designer', 'AI & ML', 'Cloud Architect'
  ]
  const salaryPresets = base.salaryPresets || [
    'Below ₹10,000', '₹10,000–₹20,000', '₹20,000–₹30,000', '₹30,000–₹50,000', '₹50,000–₹1,00,000',
    '₹1 LPA–₹3 LPA', '₹3 LPA–₹5 LPA', '₹5 LPA–₹10 LPA', '₹10 LPA+'
  ]
  const monthlyStipendPresets = base.monthlyStipendPresets || [
    { label: 'Any', val: 0 },
    { label: '₹5,000+', val: 5000 },
    { label: '₹10,000+', val: 10000 },
    { label: '₹15,000+', val: 15000 },
    { label: '₹20,000+', val: 20000 },
    { label: '₹30,000+', val: 30000 }
  ]
  const datePostedOptions = base.datePostedOptions || [
    'Any Time', 'Last 24 Hours', 'Last 3 Days', 'Last 7 Days', 'Last 15 Days', 'Last 30 Days'
  ]
  const internshipDurations = base.internshipDurations || [1, 2, 3, 6, 12]
  const distanceOptions = base.distanceOptions || ['5 km', '10 km', '25 km', '50 km', '100 km']
  const sortOptions = base.sortOptions || [
    { id: 'match', label: 'Most Relevant' },
    { id: 'latest', label: 'Latest Jobs' },
    { id: 'oldest', label: 'Oldest Jobs' },
    { id: 'salary_high', label: 'Salary: High to Low' },
    { id: 'salary_low', label: 'Salary: Low to High' },
    { id: 'popular', label: 'Most Popular' },
    { id: 'least_apps', label: 'Least Applicants' }
  ]

  // Calculate live database statistics
  const stats = {
    totalJobs: jobs.length,
    verifiedCompanies: jobs.filter(j => j.verified).length,
    remoteJobs: jobs.filter(j => (j.mode || '').toLowerCase() === 'remote').length,
    internships: jobs.filter(j => (j.type || '').toLowerCase().includes('intern')).length,
    companiesCount: dbCompanies.length
  }

  res.json({
    categories,
    workModes,
    jobTypes,
    expLevels,
    popularSkills,
    popularCities,
    educationOptions,
    companyTypes,
    industries,
    companies: dbCompanies,
    popularSearches,
    salaryPresets,
    monthlyStipendPresets,
    datePostedOptions,
    internshipDurations,
    distanceOptions,
    sortOptions,
    stats
  })
})

// PUT /api/jobs/filters
export const updateJobFilters = wrap(async (req, res) => {
  const updated = await setSetting(Setting, 'jobFilters', req.body)
  res.json(updated)
})

// ============================================================
// MAIN 7CODEARENA PLATFORM COMPATIBLE JOB HANDLERS (/job/*)
// ============================================================

async function loadAllJobsSafe() {
  if (isConnected) {
    try {
      return cleanAll(await Job.find().sort(NEWEST_FIRST).lean())
    } catch {}
  }
  return loadLocalJobs()
}

function findJobFilter(rawId) {
  const numId = Number(rawId)
  if (mongoose.Types.ObjectId.isValid(String(rawId))) {
    return { $or: [{ _id: rawId }, ...(Number.isFinite(numId) ? [{ id: numId }] : [])] }
  }
  return { id: numId }
}

// GET /job/getalljobs
export const getAllJobsMain = wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 10))
  const all = (await loadAllJobsSafe()).filter(
    (j) => j.isActive !== false && !['closed', 'expired'].includes((j.status || '').toLowerCase())
  )
  all.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)))
  const totalJobs = all.length
  const totalPages = Math.max(1, Math.ceil(totalJobs / limit))
  const skip = (page - 1) * limit
  res.json({
    jobs: all.slice(skip, skip + limit),
    totalJobs,
    totalPages,
    currentPage: page
  })
})

// GET /job/admin/getalljobs
export const getAllJobsForAdmin = wrap(async (_req, res) => {
  const jobs = await loadAllJobsSafe()
  res.json({
    success: true,
    message: 'Jobs fetched successfully',
    jobs
  })
})

// GET /job/details/:id & GET /job/:jobId
export const getJobDetailsMain = wrap(async (req, res) => {
  const rawId = req.params.id || req.params.jobId
  const filter = findJobFilter(rawId)
  if (isConnected) {
    try {
      const updated = await Job.findOneAndUpdate(
        filter,
        { $inc: { views: 1, totalViews: 1 } },
        { new: true, strict: false }
      ).lean()
      if (updated) {
        const job = clean(updated)
        return res.json({ success: true, job, ...job })
      }
    } catch {}
  }

  const localJobs = loadLocalJobs()
  const idx = localJobs.findIndex((j) => String(j.id) === String(rawId) || String(j._id) === String(rawId))
  if (idx === -1) return res.status(404).json({ success: false, error: 'Job not found' })
  localJobs[idx].views = (localJobs[idx].views || 0) + 1
  localJobs[idx].totalViews = (localJobs[idx].totalViews || localJobs[idx].views)
  saveLocalJobs(localJobs)
  return res.json({ success: true, job: localJobs[idx], ...localJobs[idx] })
})

// GET /job/featured
export const getFeaturedJobs = wrap(async (_req, res) => {
  const jobs = (await loadAllJobsSafe()).filter(
    (j) => (j.featured || (j.match || 0) >= 90) && j.isActive !== false
  )
  res.json({ success: true, jobs: jobs.slice(0, 12) })
})

// GET /job/recommended
export const getRecommendedJobs = wrap(async (_req, res) => {
  const profile = await getSetting(Setting, 'profile', {})
  const mySkills = new Set((profile?.skills || []).map((s) => String(s).toLowerCase()))
  const jobs = (await loadAllJobsSafe())
    .filter((j) => j.isActive !== false)
    .map((j) => {
      const overlap = (j.skills || []).filter((s) => mySkills.has(String(s).toLowerCase())).length
      return { ...j, _score: overlap * 15 + (j.match || 70) }
    })
    .sort((a, b) => b._score - a._score)
    .slice(0, 12)
  res.json({ success: true, jobs })
})

// GET /job/search
export const searchJobsMain = wrap(async (req, res) => {
  const { q = '', keyword = '', category, workMode, employmentType, experienceLevel, location, page = 1, limit = 20 } = req.query
  const term = (q || keyword || '').trim().toLowerCase()
  let jobs = (await loadAllJobsSafe()).filter((j) => j.isActive !== false)

  if (term) {
    jobs = jobs.filter((j) =>
      `${j.title} ${j.company} ${j.category} ${j.location || j.loc} ${(j.skills || []).join(' ')} ${j.description || j.desc || ''}`
        .toLowerCase()
        .includes(term)
    )
  }
  if (category) jobs = jobs.filter((j) => (j.category || '').toLowerCase() === String(category).toLowerCase())
  if (workMode) jobs = jobs.filter((j) => (j.workMode || j.mode || '').toLowerCase() === String(workMode).toLowerCase())
  if (employmentType) jobs = jobs.filter((j) => (j.employmentType || j.type || '').toLowerCase() === String(employmentType).toLowerCase())
  if (experienceLevel) jobs = jobs.filter((j) => (j.experienceLevel || j.expLevel || '').toLowerCase() === String(experienceLevel).toLowerCase())
  if (location) jobs = jobs.filter((j) => (j.location || j.loc || '').toLowerCase().includes(String(location).toLowerCase()))

  const p = Math.max(1, Number(page) || 1)
  const l = Math.min(100, Math.max(1, Number(limit) || 20))
  res.json({
    success: true,
    jobs: jobs.slice((p - 1) * l, p * l),
    totalJobs: jobs.length,
    totalPages: Math.max(1, Math.ceil(jobs.length / l)),
    currentPage: p
  })
})

// GET /job/similar/:id
export const getSimilarJobs = wrap(async (req, res) => {
  const rawId = req.params.id
  const all = await loadAllJobsSafe()
  const base = all.find((j) => String(j.id) === String(rawId) || String(j._id) === String(rawId))
  if (!base) return res.json({ success: true, jobs: all.slice(0, 4) })

  const baseSkills = new Set((base.skills || []).map((s) => String(s).toLowerCase()))
  const similar = all
    .filter((j) => String(j.id) !== String(base.id) && j.isActive !== false)
    .map((j) => {
      const sameCat = j.category === base.category ? 20 : 0
      const shared = (j.skills || []).filter((s) => baseSkills.has(String(s).toLowerCase())).length * 10
      return { ...j, _sim: sameCat + shared }
    })
    .sort((a, b) => b._sim - a._sim)
    .slice(0, 6)

  res.json({ success: true, jobs: similar })
})

// GET /job/saved
export const getSavedJobsMain = wrap(async (_req, res) => {
  const savedIds = await getSetting(Setting, 'savedJobs', [])
  const idSet = new Set((Array.isArray(savedIds) ? savedIds : []).map(String))
  const jobs = (await loadAllJobsSafe()).filter((j) => idSet.has(String(j.id)) || idSet.has(String(j._id)))
  res.json({ success: true, savedJobIds: Array.isArray(savedIds) ? savedIds : [], jobs })
})

// POST /job/save/:id
export const saveJobMain = wrap(async (req, res) => {
  const rawId = req.params.id
  const numId = Number(rawId)
  const val = Number.isFinite(numId) && String(numId) === String(rawId) ? numId : rawId
  const saved = await getSetting(Setting, 'savedJobs', [])
  const list = Array.isArray(saved) ? saved : []
  if (!list.some((x) => String(x) === String(val))) {
    list.push(val)
    await setSetting(Setting, 'savedJobs', list)
  }
  res.json({ success: true, message: 'Job saved', savedJobIds: list })
})

// DELETE /job/unsave/:id
export const unsaveJobMain = wrap(async (req, res) => {
  const rawId = req.params.id
  const saved = await getSetting(Setting, 'savedJobs', [])
  const next = (Array.isArray(saved) ? saved : []).filter((x) => String(x) !== String(rawId))
  await setSetting(Setting, 'savedJobs', next)
  res.json({ success: true, message: 'Job removed from saved', savedJobIds: next })
})

// GET /job/referrals
export const getReferralJobs = wrap(async (_req, res) => {
  const jobs = (await loadAllJobsSafe()).filter((j) => j.isActive !== false && (j.verified || j.directEmployer))
  res.json({ success: true, jobs })
})

// GET /job/validate-battle-level/:jobId
export const validateBattleArenaLevel = wrap(async (req, res) => {
  const rawId = req.params.jobId
  const jobs = await loadAllJobsSafe()
  const job = jobs.find((j) => String(j.id) === String(rawId) || String(j._id) === String(rawId))
  if (!job) {
    return res.status(404).json({ success: false, error: 'Job not found' })
  }
  const requiredLevel = Number(job.minimumBattleArenaLevel || 0)
  const userLevel = Number(req.user?.battleArenaLevel ?? req.result?.battleArenaLevel ?? 1)
  const eligible = requiredLevel <= 0 || userLevel >= requiredLevel
  res.json({
    success: true,
    eligible,
    userLevel,
    requiredLevel,
    message: eligible
      ? `Battle Arena Level ${userLevel} meets requirement (${requiredLevel}).`
      : `Requires Battle Arena Level ${requiredLevel} (current: ${userLevel}). Use an Eligibility Code to bypass.`
  })
})

// PATCH /job/open/:id & /job/close/:id
export const openJob = wrap(async (req, res) => {
  const rawId = req.params.id
  const filter = findJobFilter(rawId)
  if (isConnected) {
    try {
      const updated = await Job.findOneAndUpdate(filter, { $set: { isActive: true, status: 'Active' } }, { new: true }).lean()
      if (updated) return res.json({ success: true, message: 'Job opened successfully', job: clean(updated) })
    } catch {}
  }
  const localJobs = loadLocalJobs()
  const idx = localJobs.findIndex((j) => String(j.id) === String(rawId))
  if (idx === -1) return res.status(404).json({ success: false, error: 'Job not found' })
  localJobs[idx] = { ...localJobs[idx], isActive: true, status: 'Active' }
  saveLocalJobs(localJobs)
  res.json({ success: true, message: 'Job opened successfully', job: localJobs[idx] })
})

export const closeJob = wrap(async (req, res) => {
  const rawId = req.params.id
  const filter = findJobFilter(rawId)
  if (isConnected) {
    try {
      const updated = await Job.findOneAndUpdate(filter, { $set: { isActive: false, status: 'Closed' } }, { new: true }).lean()
      if (updated) return res.json({ success: true, message: 'Job closed successfully', job: clean(updated) })
    } catch {}
  }
  const localJobs = loadLocalJobs()
  const idx = localJobs.findIndex((j) => String(j.id) === String(rawId))
  if (idx === -1) return res.status(404).json({ success: false, error: 'Job not found' })
  localJobs[idx] = { ...localJobs[idx], isActive: false, status: 'Closed' }
  saveLocalJobs(localJobs)
  res.json({ success: true, message: 'Job closed successfully', job: localJobs[idx] })
})

// GET /job/admin/analytics/:jobId
export const getJobAnalytics = wrap(async (req, res) => {
  const rawId = req.params.jobId
  const jobs = await loadAllJobsSafe()
  const job = jobs.find((j) => String(j.id) === String(rawId) || String(j._id) === String(rawId))
  if (!job) return res.status(404).json({ success: false, error: 'Job not found' })

  let apps = []
  if (isConnected) {
    try {
      apps = cleanAll(await Application.find({ $or: [{ jobId: job.id }, { jobId: String(job.id) }] }).lean())
    } catch {
      apps = getLocalCollection('applications').filter((a) => String(a.jobId) === String(job.id))
    }
  } else {
    apps = getLocalCollection('applications').filter((a) => String(a.jobId) === String(job.id))
  }

  const byStatus = {}
  for (const a of apps) {
    const st = a.status || 'Applied'
    byStatus[st] = (byStatus[st] || 0) + 1
  }
  const views = Number(job.totalViews ?? job.views ?? 0)
  const totalApplications = Math.max(apps.length, Number(job.totalApplications ?? job.apps ?? 0))
  res.json({
    success: true,
    analytics: {
      jobId: job.id,
      title: job.title,
      views,
      totalApplications,
      conversionRate: views > 0 ? Math.round((totalApplications / views) * 1000) / 10 : 0,
      byStatus
    }
  })
})

// GET /job/admin/analytics
export const getAllJobsAnalytics = wrap(async (_req, res) => {
  const jobs = await loadAllJobsSafe()
  const totalJobs = jobs.length
  const activeJobs = jobs.filter((j) => j.isActive !== false && (j.status || 'Active') !== 'Closed').length
  const totalViews = jobs.reduce((s, j) => s + (Number(j.totalViews ?? j.views ?? 0)), 0)
  const totalApplications = jobs.reduce((s, j) => s + (Number(j.totalApplications ?? j.apps ?? 0)), 0)
  res.json({
    success: true,
    analytics: {
      totalJobs,
      activeJobs,
      closedJobs: totalJobs - activeJobs,
      totalViews,
      totalApplications
    }
  })
})
