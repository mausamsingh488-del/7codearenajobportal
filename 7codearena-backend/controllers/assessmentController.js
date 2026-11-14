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
