import {
  Application, Job, Candidate, Interview, Assessment, Submission, Notification, CampusDrive, Setting, Resume, JobAlert
} from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, cleanAll, getLocalCollection, getSetting } from '../utils/helpers.js'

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

// GET /api/stats/recruiter-overview
export const getRecruiterOverview = wrap(async (_req, res) => {
  let jobs = []
  let candidates = []
  let applications = []
  let interviews = []
  let assessments = []
  let submissions = []
  let notifications = []
  let campusDrives = []

  if (isConnected) {
    try {
      const [j, c, a, i, as, sub, n, cd] = await Promise.all([
        Job.find().lean(),
        Candidate.find().lean(),
        Application.find().lean(),
        Interview.find().lean(),
        Assessment.find().lean(),
        Submission.find().lean(),
        Notification.find().lean(),
        CampusDrive.find().lean()
      ])
      jobs = cleanAll(j)
      candidates = cleanAll(c)
      applications = cleanAll(a)
      interviews = cleanAll(i)
      assessments = cleanAll(as)
      submissions = cleanAll(sub)
      notifications = cleanAll(n)
      campusDrives = cleanAll(cd)
    } catch {
      jobs = getLocalCollection('jobs')
      candidates = getLocalCollection('candidates')
      applications = getLocalCollection('applications')
      interviews = getLocalCollection('interviews')
      assessments = getLocalCollection('assessments')
      submissions = getLocalCollection('submissions')
      notifications = getLocalCollection('notifications')
      campusDrives = getLocalCollection('campusDrives')
    }
  } else {
    jobs = getLocalCollection('jobs')
    candidates = getLocalCollection('candidates')
    applications = getLocalCollection('applications')
    interviews = getLocalCollection('interviews')
    assessments = getLocalCollection('assessments')
    submissions = getLocalCollection('submissions')
    notifications = getLocalCollection('notifications')
    campusDrives = getLocalCollection('campusDrives')
  }

  const activeJobsList = jobs.filter(j => j.status === 'Active' || j.status === 'Open')
  const shortlistedList = candidates.filter(c => c.status === 'Shortlisted')
  const hiredList = candidates.filter(c => c.status === 'Hired' || c.status === 'Selected')
  const pendingReviewList = candidates.filter(c =>
    ['new', 'under review', 'pending'].includes((c.status || '').toLowerCase())
  )
  const scheduledInterviews = interviews.filter(i =>
    ['scheduled', 'confirmed'].includes((i.status || 'Scheduled').toLowerCase())
  )

  const totalPortalAppsVolume = jobs.reduce((sum, j) => sum + (Number(j.apps) || 0), 0)

  // Real 6-stage hiring funnel computed directly from backend collections
  const appliedCount = candidates.length
  const screeningCount = candidates.filter(c => c.status !== 'Rejected').length
  const distinctSubmissionIds = new Set(submissions.map(s => s.candidateId || s.candidateName).filter(Boolean))
  const assessmentCount = distinctSubmissionIds.size
  const distinctInterviewNames = new Set(interviews.map(i => i.name || i.candidateId).filter(Boolean))
  const interviewCount = distinctInterviewNames.size
  const selectedCount = candidates.filter(c => ['Shortlisted', 'Selected', 'Hired'].includes(c.status)).length
  const hiredCount = candidates.filter(c => c.status === 'Hired').length

  const rawStages = [
    { stage: 'Applied', filterKey: 'All', count: appliedCount },
    { stage: 'Screening', filterKey: 'Under review', count: screeningCount },
    { stage: 'Assessment', filterKey: 'All', count: assessmentCount },
    { stage: 'Interview', filterKey: 'Shortlisted', count: interviewCount },
    { stage: 'Selected', filterKey: 'Shortlisted', count: selectedCount },
    { stage: 'Hired', filterKey: 'Hired', count: hiredCount }
  ]

  const funnel = rawStages.map((item, idx) => {
    const prev = idx > 0 ? rawStages[idx - 1].count : item.count
    const conversionRate = appliedCount > 0 ? Math.round((item.count / appliedCount) * 100) : 0
    const dropOffRate = idx === 0
      ? 0
      : prev > 0
        ? Math.max(0, Math.round(((prev - item.count) / prev) * 100))
        : 0
    return {
      ...item,
      conversionRate,
      dropOffRate,
      stageProgress: conversionRate
    }
  })

  // Job Performance computed from real jobs
  const statusBreakdown = {
    active: jobs.filter(j => j.status === 'Active' || j.status === 'Open').length,
    paused: jobs.filter(j => j.status === 'Paused').length,
    draft: jobs.filter(j => j.status === 'Draft').length,
    expired: jobs.filter(j => j.status === 'Expired').length,
    closed: jobs.filter(j => j.status === 'Closed').length
  }

  const topJobs = [...jobs]
    .sort((a, b) => (Number(b.apps) || 0) - (Number(a.apps) || 0))
    .slice(0, 6)
    .map(j => {
      const views = Number(j.views) || 0
      const apps = Number(j.apps) || 0
      const conversionRate = views > 0 ? Number(((apps / views) * 100).toFixed(1)) : null
      return {
        id: j.id,
        title: j.title,
        company: j.company,
        dept: j.dept || j.category,
        type: j.type,
        mode: j.mode,
        status: j.status,
        apps,
        views,
        conversionRate,
        deadline: j.deadline
      }
    })

  // Upcoming activities aggregated from real DB items
  const activities = [
    ...interviews.map(i => ({
      id: `int-${i.id || i.name}`,
      category: 'interview',
      title: `${i.name} · ${i.round}`,
      subtitle: `${i.role || 'Candidate'} (${i.mode})`,
      date: i.date || 'Today',
      time: i.time || '10:00',
      badge: i.status || 'Scheduled',
      route: '/interviews'
    })),
    ...pendingReviewList.slice(0, 3).map(c => ({
      id: `rev-${c.id}`,
      category: 'review',
      title: `Review application: ${c.name}`,
      subtitle: `${c.role}${c.ai ? ` · AI Match ${c.ai}%` : ''}`,
      date: 'Pending',
      time: c.status,
      badge: 'Action needed',
      route: '/applicants'
    })),
    ...assessments.slice(0, 3).map(a => ({
      id: `ass-${a.id}`,
      category: 'assessment',
      title: `Assessment deadline: ${a.title}`,
      subtitle: `${a.job} · ${a.mins} mins`,
      date: a.deadline || 'Upcoming',
      time: a.status,
      badge: 'Assessment',
      route: '/assessments'
    })),
    ...activeJobsList
      .filter(j => j.deadline && j.deadline !== '—')
      .slice(0, 2)
      .map(j => ({
        id: `exp-${j.id}`,
        category: 'expiry',
        title: `Job expiry watch: ${j.title}`,
        subtitle: `${j.apps || 0} applicants · ${j.loc}`,
        date: j.deadline,
        time: j.status,
        badge: 'Deadline',
        route: '/jobs'
      }))
  ]

  res.json({
    kpis: {
      activeJobs: activeJobsList.length,
      totalJobs: jobs.length,
      totalApplicants: candidates.length,
      portalApplicationsCount: applications.length,
      totalJobAppsVolume: totalPortalAppsVolume,
      shortlisted: shortlistedList.length,
      interviewsScheduled: scheduledInterviews.length,
      totalInterviews: interviews.length,
      hired: hiredCount,
      selected: selectedCount,
      pendingReviews: pendingReviewList.length
    },
    funnel,
    jobPerformance: {
      statusBreakdown,
      topJobs
    },
    upcomingActivities: activities,
    assessmentsSummary: {
      totalAssessments: assessments.length,
      totalSubmissions: submissions.length,
      cleanSubmissions: submissions.filter(s => s.flags === 'Clean').length,
      flaggedSubmissions: submissions.filter(s => s.flags && s.flags !== 'Clean').length,
      avgScore: submissions.length
        ? Math.round(submissions.reduce((s, x) => s + (Number(x.score) || 0), 0) / submissions.length)
        : 0
    },
    campusDrivesCount: campusDrives.length,
    unreadNotificationsCount: notifications.filter(n => !n.read).length
  })
})

// GET /api/stats/seeker-overview
export const getSeekerOverview = wrap(async (req, res) => {
  let jobs = []
  let applications = []
  let interviews = []
  let assessments = []
  let notifications = []
  let resumes = []
  let alerts = []

  if (isConnected) {
    try {
      const [j, a, i, as, n, r, al] = await Promise.all([
        Job.find().lean(),
        Application.find().lean(),
        Interview.find().lean(),
        Assessment.find().lean(),
        Notification.find().lean(),
        Resume.find().lean(),
        JobAlert.find().lean()
      ])
      jobs = cleanAll(j)
      applications = cleanAll(a)
      interviews = cleanAll(i)
      assessments = cleanAll(as)
      notifications = cleanAll(n)
      resumes = cleanAll(r)
      alerts = cleanAll(al)
    } catch {
      jobs = getLocalCollection('jobs')
      applications = getLocalCollection('applications')
      interviews = getLocalCollection('interviews')
      assessments = getLocalCollection('assessments')
      notifications = getLocalCollection('notifications')
      resumes = getLocalCollection('resumes')
      alerts = getLocalCollection('jobAlerts')
    }
  } else {
    jobs = getLocalCollection('jobs')
    applications = getLocalCollection('applications')
    interviews = getLocalCollection('interviews')
    assessments = getLocalCollection('assessments')
    notifications = getLocalCollection('notifications')
    resumes = getLocalCollection('resumes')
    alerts = getLocalCollection('jobAlerts')
  }

  const profile = await getSetting(Setting, 'profile', {})
  const savedKey = req.user?.uid ? `savedJobs_${req.user.uid}` : 'savedJobs'
  const savedJobsIds = await getSetting(Setting, savedKey, [])

  // Compute real profile completion checklist & percentage
  const checks = [
    { key: 'contact', label: 'Contact & headline details', done: Boolean(profile.name && profile.email && profile.headline) },
    { key: 'education', label: 'Education & CGPA added', done: Boolean(profile.education?.college && profile.education?.degree) },
    { key: 'skills', label: 'Technical skills (3+)', done: Array.isArray(profile.skills) && profile.skills.length >= 3 },
    { key: 'experience', label: 'Work / internship experience', done: Array.isArray(profile.experience) && profile.experience.length > 0 },
    { key: 'projects', label: 'Projects & live demos', done: Array.isArray(profile.projects) && profile.projects.length > 0 },
    { key: 'links', label: 'GitHub & LinkedIn links', done: Boolean(profile.links?.github || profile.links?.linkedin) },
    { key: 'resume', label: 'Resume uploaded', done: resumes.length > 0 }
  ]
  const doneCount = checks.filter(c => c.done).length
  const profileCompletion = Math.round((doneCount / checks.length) * 100)

  // Resume readiness score grounded in real profile & resume data
  let resumeScore = 0
  if (resumes.length > 0) resumeScore += 35
  if (profile.name && profile.email && profile.headline) resumeScore += 15
  if (Array.isArray(profile.skills) && profile.skills.length >= 4) resumeScore += 20
  if (Array.isArray(profile.projects) && profile.projects.length > 0) resumeScore += 15
  if (profile.links?.github || profile.links?.portfolio) resumeScore += 15
  resumeScore = Math.min(100, resumeScore)

  // Smart Job Recommendations scored dynamically against user's profile skills & preferred locations
  const userSkills = (profile.skills || []).map(s => String(s).toLowerCase())
  const prefLocs = String(profile.preferredLocations || profile.city || '')
    .toLowerCase()
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)

  const activeJobs = jobs.filter(j => !j.status || ['active', 'open'].includes(j.status.toLowerCase()))
  const scoredJobs = activeJobs.map(j => {
    const jobSkills = (j.skills || []).map(s => String(s).toLowerCase())
    const matchedSkills = (j.skills || []).filter(sk =>
      userSkills.some(us => sk.toLowerCase().includes(us) || us.includes(sk.toLowerCase()))
    )
    const missingSkills = (j.skills || []).filter(sk => !matchedSkills.includes(sk))

    const skillScore = jobSkills.length
      ? Math.round((matchedSkills.length / jobSkills.length) * 65)
      : 35
    const locMatch = prefLocs.some(pl =>
      (j.loc || '').toLowerCase().includes(pl) ||
      (j.mode || '').toLowerCase().includes(pl) ||
      (j.mode || '').toLowerCase() === 'remote'
    )
    const locScore = locMatch ? 20 : 8
    const verifiedBonus = j.verified ? 15 : 5
    const matchScore = Math.min(99, skillScore + locScore + verifiedBonus)

    const reasons = []
    if (matchedSkills.length) reasons.push(`Matches your ${matchedSkills.slice(0, 3).join(', ')} skill(s)`)
    if ((j.mode || '').toLowerCase() === 'remote' || locMatch) reasons.push(`Fits ${j.loc} (${j.mode}) preference`)
    if (j.verified) reasons.push('Verified employer')

    return {
      ...j,
      matchScore,
      matchedSkills,
      missingSkills,
      matchReason: reasons.join(' · ') || j.why || 'Aligned with your profile'
    }
  }).sort((a, b) => b.matchScore - a.matchScore)

  // Recommended skills to learn (top skills requested by active jobs missing from user profile)
  const missingSkillFreq = new Map()
  activeJobs.forEach(j => {
    (j.skills || []).forEach(sk => {
      const low = sk.toLowerCase()
      const hasIt = userSkills.some(us => low.includes(us) || us.includes(low))
      if (!hasIt) {
        missingSkillFreq.set(sk, (missingSkillFreq.get(sk) || 0) + 1)
      }
    })
  })
  const recommendedSkillsToLearn = Array.from(missingSkillFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([skill, demandCount]) => ({ skill, demandCount }))

  const applicationStats = {
    total: applications.length,
    applied: applications.filter(a => a.status === 'Applied').length,
    underReview: applications.filter(a => a.status === 'Under Review').length,
    shortlisted: applications.filter(a => a.status === 'Shortlisted').length,
    interview: applications.filter(a => (a.status || '').toLowerCase().includes('interview')).length,
    selected: applications.filter(a => ['Selected', 'Offer Released', 'Hired'].includes(a.status)).length,
    rejected: applications.filter(a => a.status === 'Rejected').length,
    savedCount: Array.isArray(savedJobsIds) ? savedJobsIds.length : 0
  }

  const pendingAssessments = assessments.filter(a => a.status !== 'Evaluated')

  res.json({
    profileSummary: {
      name: profile.name || 'Candidate',
      headline: profile.headline || 'Software Engineer',
      city: profile.city || '',
      college: profile.education?.college || '',
      skills: profile.skills || [],
      completion: profileCompletion,
      checklist: checks,
      resumeScore,
      resumesCount: resumes.length
    },
    applicationStats,
    recommendedJobs: scoredJobs.slice(0, 6),
    upcomingInterviews: interviews,
    pendingAssessments,
    recommendedSkillsToLearn,
    recentActivities: [
      ...applications.slice(0, 3).map(a => ({
        id: `app-${a.id}`,
        type: 'application',
        title: `Application ${a.status}: ${a.role}`,
        subtitle: `${a.company} · Updated ${a.updated || a.applied}`,
        time: a.applied || 'Recent'
      })),
      ...notifications.slice(0, 3).map(n => ({
        id: `notif-${n.id}`,
        type: 'notification',
        title: n.title,
        subtitle: n.read ? 'Read' : 'Unread alert',
        time: n.time || 'Recent'
      }))
    ],
    alertsSummary: {
      totalAlerts: alerts.length,
      activeAlerts: alerts.filter(a => a.active !== false).length
    },
    unreadNotificationsCount: notifications.filter(n => !n.read).length
  })
})
