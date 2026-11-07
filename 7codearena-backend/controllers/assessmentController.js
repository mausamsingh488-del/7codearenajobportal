import { Assessment, Question, Submission, Notification, Setting } from '../models/index.js'
import { wrap, cleanAll, clean, getSetting, NEWEST_FIRST, OLDEST_FIRST } from '../utils/helpers.js'

// GET /api/assessments
export const getAssessments = wrap(async (req, res) => {
  res.json(cleanAll(await Assessment.find().sort(OLDEST_FIRST).lean()))
})

// GET /api/assessments/questions  (correct answers are not exposed)
export const getQuestions = wrap(async (req, res) => {
  const questions = cleanAll(await Question.find().sort(OLDEST_FIRST).lean())
  res.json(questions.map(({ a, ...q }) => q))
})

// GET /api/assessments/submissions
export const getSubmissions = wrap(async (req, res) => {
  res.json(cleanAll(await Submission.find().sort(NEWEST_FIRST).lean()))
})

// POST /api/assessments/submit
export const submitAssessment = wrap(async (req, res) => {
  const { testId, answers = {}, tabSwitches = 0 } = req.body || {}
  const questions = cleanAll(await Question.find().sort(OLDEST_FIRST).lean())

  let correctCount = 0
  questions.forEach((q, idx) => {
    if (answers[idx] === q.a) correctCount++
  })

  const total = questions.length
  const score = total ? Math.round((correctCount / total) * 100) : 0
  const passed = score >= 60

  const profile = await getSetting(Setting, 'profile', {})
  const count = await Submission.countDocuments()
  const submission = await Submission.create({
    id: count + 1,
    candidateId: 1,
    candidateName: profile?.name || 'Aarav Mehta',
    testTitle: 'Frontend Coding Round',
    score,
    maxScore: 100,
    flags: tabSwitches > 0 ? `Tab switch ×${tabSwitches}` : 'Clean',
    submittedAt: 'Today',
    status: 'Evaluated'
  })

  await Assessment.updateOne({ id: parseInt(testId, 10) }, { $set: { status: 'Evaluated' } }, { strict: false })

  await Notification.create({
    id: Date.now(),
    title: `Assessment completed! You scored ${score}%. Results shared with employer.`,
    read: false,
    time: 'Just now'
  })

  res.json({ submission: clean(submission), score, correctCount, total, passed })
})
