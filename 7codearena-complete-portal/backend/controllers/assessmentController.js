import { Assessment, Question, Submission } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, OLDEST_FIRST, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/assessments
export const getAssessments = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Assessment.find().sort(OLDEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('assessments'))
})

// GET /api/assessments/questions
export const getQuestions = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Question.find().sort(OLDEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('questions'))
})

// GET /api/assessments/submissions
export const getSubmissions = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Submission.find().sort(NEWEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('submissions'))
})

// POST /api/assessments/submit
export const submitAssessment = wrap(async (req, res) => {
  const body = req.body || {}
  const submissions = getLocalCollection('submissions')
  const newSub = {
    id: `SUB-${100 + submissions.length + 1}`,
    testId: body.testId,
    answers: body.answers || {},
    tabSwitches: body.tabSwitches || 0,
    score: Math.floor(70 + Math.random() * 25),
    date: 'Today',
    status: 'Completed'
  }

  if (isConnected) {
    try {
      const created = await Submission.create(newSub)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('submissions', [newSub, ...submissions])
  res.status(201).json(newSub)
})

// POST /api/assessments
export const createAssessment = wrap(async (req, res) => {
  const body = req.body || {}
  const list = getLocalCollection('assessments')
  const maxId = list.reduce((m, a) => Math.max(m, Number(a.id) || 0), 0)
  const newAssessment = {
    id: maxId + 1,
    title: body.title || 'Coding & Technical Round',
    type: body.type || 'Coding (IDE)',
    employer: body.employer || '7CodeArena Technologies Pvt. Ltd.',
    job: body.job || 'Software Engineer',
    mins: parseInt(body.mins || '60', 10),
    totalMarks: parseInt(body.totalMarks || '100', 10),
    cutoff: parseInt(body.cutoff || '40', 10),
    negativeMarking: body.negativeMarking || '0',
    deadline: body.deadline || '30 Nov 2026, 11:59 PM IST',
    attempts: body.attempts || '1 of 1',
    status: body.status || 'Assigned',
    skills: Array.isArray(body.skills) ? body.skills : ['React', 'JavaScript', 'DSA'],
    createdAt: new Date().toISOString()
  }

  if (isConnected) {
    try {
      const created = await Assessment.create(newAssessment)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('assessments', [newAssessment, ...list])
  res.status(201).json(newAssessment)
})
