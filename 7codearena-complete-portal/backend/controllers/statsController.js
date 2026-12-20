import { wrap } from '../utils/response.js'
import {
  getJobseekerSimpleStats,
  getRecruiterSimpleStats,
  buildRecruiterOverview,
  buildSeekerOverview
} from '../services/recruiterService.js'

// GET /api/stats/jobseeker
export const getJobseekerStats = wrap(async (_req, res) => {
  return res.json(await getJobseekerSimpleStats())
})

// GET /api/stats/recruiter
export const getRecruiterStats = wrap(async (_req, res) => {
  return res.json(await getRecruiterSimpleStats())
})

// GET /api/stats/recruiter-overview
export const getRecruiterOverview = wrap(async (_req, res) => {
  return res.json(await buildRecruiterOverview())
})

// GET /api/stats/seeker-overview
export const getSeekerOverview = wrap(async (req, res) => {
  return res.json(await buildSeekerOverview(req.user))
})
