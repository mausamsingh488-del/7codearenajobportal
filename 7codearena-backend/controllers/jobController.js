import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Job, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, getSetting, setSetting, stripId, NEWEST_FIRST } from '../utils/helpers.js'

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

// POST /api/jobs
export const createJob = wrap(async (req, res) => {
  const body = req.body || {}
  const localJobs = loadLocalJobs()
  const maxId = localJobs.reduce((m, j) => Math.max(m, j.id || 0), 0)
  const company = isConnected ? await getSetting(Setting, 'company', {}) : {}

  const creatorUid = req.user ? req.user.uid : 'seed_company_uid'
  const creatorCompany = (req.user && req.user.companyName) || body.company || company.name || '7CodeArena Partner'

  const newJob = {
    id: maxId + 1,
    title: body.title || 'Untitled Role',
    company: creatorCompany,
    createdBy: creatorUid,
    dept: body.dept || 'Engineering',
    category: body.category || 'Software Development',
    loc: body.location || body.loc || 'Remote',
    state: body.state || 'Karnataka',
    country: body.country || 'India',
    mode: body.mode || 'Hybrid',
    type: body.type || 'Full-time',
    exp: body.exp || '0–2 years',
    expLevel: body.exp || '0–2 Years',
    pay: body.salary || body.pay || '₹6–10 LPA',
    salaryMin: body.salaryMin || 600000,
    salaryMax: body.salaryMax || 1000000,
    salaryPeriod: body.salaryPeriod || 'Yearly',
    skills: Array.isArray(body.skills) && body.skills.length ? body.skills : ['React', 'Node.js'],
    deadline: body.deadline || '31 Dec 2026',
    posted: 'Just now',
    postedHours: 1,
    status: body.status || 'Active',
    match: Math.floor(75 + Math.random() * 20),
    why: 'Matches required technical criteria',
    verified: true,
    companyType: body.companyType || 'Startup',
    industry: body.industry || 'Product / SaaS',
    directEmployer: true,
    easyApply: true,
    immediate: true,
    walkin: false,
    relocation: false,
    visa: false,
    elig: `Min CGPA ${body.cgpa || '7.0'} · Max backlogs ${body.backlogs || '0'}`,
    education: body.education || 'B.Tech / B.E.',
    openings: parseInt(body.openings || '1', 10),
    cgpa: body.cgpa || '7.0',
    backlogs: body.backlogs || '0',
    apps: 0,
    desc: body.desc || ''
  }

  if (isConnected) {
    try {
      const created = await Job.create(newJob)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalJobs([newJob, ...localJobs])
  res.status(201).json(newJob)
})

// PUT/PATCH /api/jobs/:id
export const updateJob = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)

  // Ownership verification: superadmin can edit any job; admin can only edit their own
  if (req.user && req.user.role !== 'superadmin') {
    let existingJob = null
    if (isConnected) {
      try {
        existingJob = await Job.findOne({ id }).lean()
      } catch {}
    }
    if (!existingJob) {
      const localJobs = loadLocalJobs()
      existingJob = localJobs.find(j => j.id === id)
    }
    if (!existingJob) return res.status(404).json({ error: 'Job not found' })
    if (existingJob.createdBy && existingJob.createdBy !== req.user.uid) {
      return res.status(403).json({ error: 'Unauthorized: You can only update your own job postings' })
    }
  }

  if (isConnected) {
    try {
      const updated = await Job.findOneAndUpdate({ id }, { $set: stripId(req.body) }, { new: true, strict: false }).lean()
      if (updated) return res.json(clean(updated))
    } catch {}
  }

  const localJobs = loadLocalJobs()
  const idx = localJobs.findIndex(j => j.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Job not found' })
  localJobs[idx] = { ...localJobs[idx], ...stripId(req.body) }
  saveLocalJobs(localJobs)
  res.json(localJobs[idx])
})

// DELETE /api/jobs/:id
export const deleteJob = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)

  let existingJob = null
  if (isConnected) {
    try {
      existingJob = await Job.findOne({ id }).lean()
    } catch {}
  }
  if (!existingJob) {
    const localJobs = loadLocalJobs()
    existingJob = localJobs.find(j => j.id === id)
  }
  if (!existingJob) return res.status(404).json({ error: 'Job not found' })

  // Ownership check: superadmin can delete any job; admin can only delete their own
  if (req.user && req.user.role !== 'superadmin') {
    if (existingJob.createdBy && existingJob.createdBy !== req.user.uid) {
      return res.status(403).json({ error: 'Unauthorized: You can only delete your own job postings' })
    }
  }

  if (isConnected) {
    try {
      await Job.findOneAndDelete({ id })
    } catch {}
  }

  const localJobs = loadLocalJobs()
  const filtered = localJobs.filter(j => j.id !== id)
  saveLocalJobs(filtered)
  res.json({ message: 'Job deleted successfully', id })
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
