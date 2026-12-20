import { wrap } from '../utils/response.js'
import {
  listAssessments,
  listAssessmentQuestions,
  listAssessmentSubmissions,
  submitAssessmentAttempt,
  createAssessmentRecord
} from '../services/recruiterService.js'

// GET /api/assessments
export const getAssessments = wrap(async (_req, res) => {
  return res.json(await listAssessments())
})

// GET /api/assessments/questions
export const getQuestions = wrap(async (_req, res) => {
  return res.json(await listAssessmentQuestions())
})

// GET /api/assessments/submissions
export const getSubmissions = wrap(async (_req, res) => {
  return res.json(await listAssessmentSubmissions())
})

// POST /api/assessments/submit
export const submitAssessment = wrap(async (req, res) => {
  const created = await submitAssessmentAttempt(req.body || {})
  return res.status(201).json(created)
})

// POST /api/assessments
export const createAssessment = wrap(async (req, res) => {
  const created = await createAssessmentRecord(req.validatedBody || req.body || {})
  return res.status(201).json(created)
})
