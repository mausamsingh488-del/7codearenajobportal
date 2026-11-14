import { Job, Candidate, Application, Assessment, Interview, Notification } from '../models/index.js'
import { wrap } from '../utils/helpers.js'

// GET /api/stats/jobseeker
export const getJobseekerStats = wrap(async (req, res) => {
  const [jobsApplied, shortlisted, assessmentsPending, interviewsScheduled, unreadNotifications] = await Promise.all([
    Application.countDocuments(),
    Application.countDocuments({ status: 'Shortlisted' }),
    Assessment.countDocuments({ status: { $ne: 'Evaluated' } }),
    Interview.countDocuments({ status: 'Scheduled' }),
    Notification.countDocuments({ read: false })
  ])
  res.json({
    profileViews: 28,
    jobsApplied,
    shortlisted,
    assessmentsPending,
    interviewsScheduled,
    certificatesEarned: 3,
    unreadNotifications
  })
})

// GET /api/stats/recruiter
export const getRecruiterStats = wrap(async (req, res) => {
  const [candCount, appCount, activeJobs, candShort, appShort, interviewsCount] = await Promise.all([
    Candidate.countDocuments(),
    Application.countDocuments(),
    Job.countDocuments({ status: { $in: ['Active', 'Open'] } }),
    Candidate.countDocuments({ status: 'Shortlisted' }),
    Application.countDocuments({ status: 'Shortlisted' }),
    Interview.countDocuments()
  ])
  res.json({
    activeJobs,
    totalApplicants: candCount + appCount,
    shortlisted: candShort + appShort,
    interviewsCount,
    funnel: [
      { stage: 'Applied', pct: 100 },
      { stage: 'Screened', pct: 72 },
      { stage: 'Assessed', pct: 50 },
      { stage: 'Interviewed', pct: 30 },
      { stage: 'Hired', pct: 12 }
    ]
  })
})
