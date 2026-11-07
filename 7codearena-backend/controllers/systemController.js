const PORT = process.env.PORT || 5000

export const getOverview = (req, res) => {
  res.json({
    status: 'online',
    service: '7CodeArena Unified API Server',
    port: Number(PORT),
    message: 'Backend is running and attached to Job Seeker (http://localhost:5173) and Recruiter Panel (http://localhost:5174)!',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/api/health',
      jobs: '/api/jobs',
      candidates: '/api/candidates',
      applications: '/api/applications',
      assessments: '/api/assessments',
      interviews: '/api/interviews',
      messages: '/api/messages',
      profile: '/api/profile',
      recruiterStats: '/api/stats/recruiter',
      jobseekerStats: '/api/stats/jobseeker'
    }
  })
}
