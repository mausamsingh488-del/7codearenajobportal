import { Job, Setting } from '../models/index.js'
import { wrap, clean, cleanAll, getSetting, stripId, NEWEST_FIRST } from '../utils/helpers.js'

// GET /api/jobs?q=&mode=&type=&status=
export const getJobs = wrap(async (req, res) => {
  const { q, mode, type, status } = req.query
  let jobs = cleanAll(await Job.find().sort(NEWEST_FIRST).lean())
  if (q) {
    const s = String(q).toLowerCase()
    jobs = jobs.filter(j =>
      (j.title + ' ' + j.company + ' ' + (j.skills || []).join(' ') + ' ' + (j.desc || '')).toLowerCase().includes(s)
    )
  }
  if (mode && mode !== 'All') jobs = jobs.filter(j => j.mode === mode)
  if (type && type !== 'All') jobs = jobs.filter(j => j.type === type)
  if (status && status !== 'All') jobs = jobs.filter(j => j.status === status)
  res.json(jobs)
})

// GET /api/jobs/:id
export const getJobById = wrap(async (req, res) => {
  const job = await Job.findOne({ id: parseInt(req.params.id, 10) }).lean()
  if (!job) return res.status(404).json({ error: 'Job not found' })
  res.json(clean(job))
})

// POST /api/jobs
export const createJob = wrap(async (req, res) => {
  const body = req.body || {}
  const last = await Job.findOne().sort({ id: -1 }).lean()
  const company = await getSetting(Setting, 'company', {})
  const created = await Job.create({
    id: (last?.id || 0) + 1,
    title: body.title || 'Untitled Role',
    company: body.company || company.name || '7CodeArena Partner',
    dept: body.dept || 'Engineering',
    loc: body.location || body.loc || 'Remote',
    mode: body.mode || 'Hybrid',
    type: body.type || 'Full-time',
    exp: body.exp || '0–2 years',
    pay: body.salary || body.pay || '₹6–10 LPA',
    skills: Array.isArray(body.skills) && body.skills.length ? body.skills : ['React', 'Node.js'],
    deadline: body.deadline || '31 Dec 2026',
    status: body.status || 'Active',
    match: Math.floor(75 + Math.random() * 20),
    why: 'Matches required technical criteria',
    verified: true,
    elig: `Min CGPA ${body.cgpa || '7.0'} · Max backlogs ${body.backlogs || '0'}`,
    openings: parseInt(body.openings || '1', 10),
    cgpa: body.cgpa || '7.0',
    backlogs: body.backlogs || '0',
    apps: 0,
    desc: body.desc || ''
  })
  res.status(201).json(clean(created))
})

// PUT/PATCH /api/jobs/:id
export const updateJob = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const updated = await Job.findOneAndUpdate({ id }, { $set: stripId(req.body) }, { new: true, strict: false }).lean()
  if (!updated) return res.status(404).json({ error: 'Job not found' })
  res.json(clean(updated))
})
