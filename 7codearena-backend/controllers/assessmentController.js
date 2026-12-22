import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import {
  listAssessments,
  listAssessmentQuestions,
  listAssessmentSubmissions,
  listMyAssessmentSubmissions,
  submitAssessmentAttempt,
  createAssessmentRecord
} from '../services/recruiterService.js'

// GET /api/assessments
export const getAssessments = wrap(async (req, res) => {
  const list = await listAssessments(req.user, req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'assessments' })
})

// GET /api/assessments/questions
export const getQuestions = wrap(async (req, res) => {
  const list = await listAssessmentQuestions(req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'questions' })
})

// GET /api/assessments/submissions
export const getSubmissions = wrap(async (req, res) => {
  const list = await listAssessmentSubmissions(req.user, req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'submissions' })
})

// GET /api/assessments/my-submissions
export const getMySubmissions = wrap(async (req, res) => {
  const list = await listMyAssessmentSubmissions(req.user, req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'submissions' })
})

// POST /api/assessments/submit
export const submitAssessment = wrap(async (req, res) => {
  const created = await submitAssessmentAttempt(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})

// POST /api/assessments
export const createAssessment = wrap(async (req, res) => {
  const created = await createAssessmentRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})
