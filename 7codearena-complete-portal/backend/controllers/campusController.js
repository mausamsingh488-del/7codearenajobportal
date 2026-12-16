import { CampusDrive } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, stripId, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

const DEFAULT_DRIVES = [
  {
    id: 1,
    title: '2026 Engineering Campus Placement Drive',
    colleges: ['IIT Kharagpur', 'Jadavpur University', 'NIT Durgapur'],
    targetRoles: ['Frontend Engineer', 'Backend Developer Intern'],
    minCgpa: '7.5',
    maxBacklogs: '0',
    driveDate: '2026-12-18',
    mode: 'Hybrid',
    status: 'Active',
    registeredStudents: 142,
    currentRound: 'Coding Assessment',
    rounds: [
      { name: 'Registration', status: 'Completed', count: 142 },
      { name: 'Coding Assessment', status: 'In Progress', count: 86 },
      { name: 'Technical Interview', status: 'Upcoming', count: 24 },
      { name: 'HR & Offer', status: 'Upcoming', count: 0 }
    ],
    createdAt: '2026-11-10T09:00:00.000Z'
  },
  {
    id: 2,
    title: 'Winter Data & AI Fresher Cohort',
    colleges: ['IIEST Shibpur', 'Heritage Institute'],
    targetRoles: ['Data Analyst'],
    minCgpa: '7.0',
    maxBacklogs: '1',
    driveDate: '2026-12-28',
    mode: 'Online',
    status: 'Scheduled',
    registeredStudents: 64,
    currentRound: 'Registration',
    rounds: [
      { name: 'Registration', status: 'In Progress', count: 64 },
      { name: 'Technical MCQ', status: 'Upcoming', count: 0 },
      { name: 'Final Interview', status: 'Upcoming', count: 0 }
    ],
    createdAt: '2026-11-14T11:30:00.000Z'
  }
]

async function loadDrives() {
  if (isConnected) {
    try {
      const rows = cleanAll(await CampusDrive.find().sort(NEWEST_FIRST).lean())
      if (rows.length) return rows
    } catch {}
  }
  const local = getLocalCollection('campusDrives')
  if (local && local.length) return local
  return DEFAULT_DRIVES
}

// GET /api/campus-drives
export const getCampusDrives = wrap(async (_req, res) => {
  const drives = await loadDrives()
  res.json(drives)
})

// POST /api/campus-drives
export const createCampusDrive = wrap(async (req, res) => {
  const body = req.body || {}
  const list = await loadDrives()
  const maxId = list.reduce((m, d) => Math.max(m, Number(d.id) || 0), 0)

  const colleges = Array.isArray(body.colleges)
    ? body.colleges.filter(Boolean)
    : String(body.colleges || 'IIT Kharagpur').split(',').map(s => s.trim()).filter(Boolean)

  const targetRoles = Array.isArray(body.targetRoles)
    ? body.targetRoles.filter(Boolean)
    : String(body.targetRoles || 'Software Engineer').split(',').map(s => s.trim()).filter(Boolean)

  const newDrive = {
    id: maxId + 1,
    title: body.title || 'Campus Placement Drive',
    colleges,
    targetRoles,
    minCgpa: String(body.minCgpa || '7.0'),
    maxBacklogs: String(body.maxBacklogs || '0'),
    driveDate: body.driveDate || '2026-12-22',
    mode: body.mode || 'Online',
    status: body.status || 'Active',
    registeredStudents: parseInt(body.registeredStudents || '0', 10),
    currentRound: body.currentRound || 'Registration',
    rounds: Array.isArray(body.rounds) && body.rounds.length
      ? body.rounds
      : [
          { name: 'Registration', status: 'In Progress', count: 0 },
          { name: 'Coding Assessment', status: 'Upcoming', count: 0 },
          { name: 'Technical Interview', status: 'Upcoming', count: 0 },
          { name: 'HR & Offer', status: 'Upcoming', count: 0 }
        ],
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      const created = await CampusDrive.create(newDrive)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('campusDrives', [newDrive, ...list])
  res.status(201).json(newDrive)
})

// PATCH/PUT /api/campus-drives/:id
export const updateCampusDrive = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const updates = stripId(req.body || {})

  if (isConnected) {
    try {
      const updated = await CampusDrive.findOneAndUpdate({ id }, { $set: updates }, { new: true, strict: false }).lean()
      if (updated) return res.json(clean(updated))
    } catch {}
  }

  const list = await loadDrives()
  const idx = list.findIndex(d => d.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Campus drive not found' })
  list[idx] = { ...list[idx], ...updates }
  saveLocalCollection('campusDrives', list)
  res.json(list[idx])
})
