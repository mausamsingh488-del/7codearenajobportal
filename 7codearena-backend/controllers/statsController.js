import { Application, Job, Candidate, Interview } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, getLocalCollection } from '../utils/helpers.js'

// GET /api/stats/jobseeker
export const getJobseekerStats = wrap(async (_req, res) => {
  let apps = []
  let interviews = []

  if (isConnected) {
    try {
      apps = await Application.find().lean()
      interviews = await Interview.find().lean()
    } catch {
      apps = getLocalCollection('applications')
      interviews = getLocalCollection('interviews')
    }
  } else {
    apps = getLocalCollection('applications')
    interviews = getLocalCollection('interviews')
  }

  res.json({
    applied: apps.length,
    underReview: apps.filter(a => a.status === 'Applied' || a.status === 'Under Review').length,
    shortlisted: apps.filter(a => a.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter(i => i.status === 'Scheduled').length
  })
})

// GET /api/stats/recruiter
export const getRecruiterStats = wrap(async (_req, res) => {
  let jobs = []
  let cands = []
  let interviews = []

  if (isConnected) {
    try {
      jobs = await Job.find().lean()
      cands = await Candidate.find().lean()
      interviews = await Interview.find().lean()
    } catch {
      jobs = getLocalCollection('jobs')
      cands = getLocalCollection('candidates')
      interviews = getLocalCollection('interviews')
    }
  } else {
    jobs = getLocalCollection('jobs')
    cands = getLocalCollection('candidates')
    interviews = getLocalCollection('interviews')
  }

  res.json({
    activeJobs: jobs.filter(j => j.status === 'Active').length,
    totalCandidates: cands.length,
    shortlisted: cands.filter(c => c.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter(i => i.status === 'Scheduled').length
  })
})
