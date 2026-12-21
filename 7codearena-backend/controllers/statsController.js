import { wrap } from '../utils/response.js'
import {
  getJobseekerSimpleStats,
  getRecruiterSimpleStats,
  buildRecruiterOverview,
  buildSeekerOverview
} from '../services/recruiterService.js'

// GET /api/stats/jobseeker
export const getJobseekerStats = wrap(async (req, res) => {
  return res.json(await getJobseekerSimpleStats(req.user))
})

// GET /api/stats/recruiter
export const getRecruiterStats = wrap(async (req, res) => {
  return res.json(await getRecruiterSimpleStats(req.user))
})

// GET /api/stats/recruiter-overview
export const getRecruiterOverview = wrap(async (req, res) => {
  return res.json(await buildRecruiterOverview(req.user))
})

// GET /api/stats/seeker-overview
export const getSeekerOverview = wrap(async (req, res) => {
  return res.json(await buildSeekerOverview(req.user))
})
