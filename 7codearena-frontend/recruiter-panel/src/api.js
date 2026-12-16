const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api'

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  }
  try {
    const res = await fetch(url, { ...options, headers })
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}))
      throw new Error(errBody.error || `HTTP error! status: ${res.status}`)
    }
    return await res.json()
  } catch (err) {
    console.error(`API Error on ${url}:`, err)
    throw err
  }
}

export const api = {
  // Jobs
  getJobs: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/jobs${query ? `?${query}` : ''}`)
  },
  postJob: (jobData) => request('/jobs', {
    method: 'POST',
    body: JSON.stringify(jobData)
  }),
  updateJob: (id, updates) => request(`/jobs/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),

  // Candidates & Applicants
  getCandidates: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/candidates${query ? `?${query}` : ''}`)
  },
  getCandidate: (id) => request(`/candidates/${id}`),
  updateCandidateStatus: (id, status) => request(`/candidates/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ status })
  }),

  // Applications
  getApplications: () => request('/applications'),
  getJobApplicationsByJob: (jobId) => request(`/job/application/job/${jobId}`),
  updateJobApplicationStatus: (applicationId, status, next) => request(`/job/application/${applicationId}/status`, {
    method: 'PUT',
    body: JSON.stringify(next !== undefined ? { status, next } : { status })
  }),
  getAdminApplications: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/job/application/admin/all${query ? `?${query}` : ''}`)
  },
  deleteAdminApplication: (applicationId) => request(`/job/application/admin/${applicationId}`, {
    method: 'DELETE'
  }),
  getApplicationStats: (jobId) => request(`/job/application/admin/stats${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`),
  openJobMain: (id) => request(`/job/open/${id}`, { method: 'PATCH' }),
  closeJobMain: (id) => request(`/job/close/${id}`, { method: 'PATCH' }),
  getJobAnalytics: (jobId) => request(`/job/admin/analytics${jobId ? `/${jobId}` : ''}`),
  generateEligibilityCodes: (payload) => request('/jobEligibilityCode/generate', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  getJobEligibilityCodes: (jobId) => request(`/jobEligibilityCode/job/${jobId}`),
  revokeEligibilityCode: (codeId) => request(`/jobEligibilityCode/revoke/${codeId}`, { method: 'PATCH' }),
  activateEligibilityCode: (codeId) => request(`/jobEligibilityCode/activate/${codeId}`, { method: 'PATCH' }),
  deleteEligibilityCode: (codeId) => request(`/jobEligibilityCode/delete/${codeId}`, { method: 'DELETE' }),

  // Interviews
  getInterviews: () => request('/interviews'),
  scheduleInterview: (data) => request('/interviews', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateInterview: (id, updates) => request(`/interviews/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),

  // Assessments
  getAssessments: () => request('/assessments'),
  createAssessment: (data) => request('/assessments', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getSubmissions: () => request('/assessments/submissions'),

  // Messages & Notifications
  getMessages: (candidateId) => request(`/messages${candidateId ? `?candidateId=${candidateId}` : ''}`),
  sendMessage: (text, candidateId = 1) => request('/messages', {
    method: 'POST',
    body: JSON.stringify({ sender: 'recruiter', senderName: 'Talent Team', candidateId, text })
  }),
  getNotifications: () => request('/notifications'),
  toggleNotification: (id) => request(`/notifications/${id}/toggle`, {
    method: 'POST'
  }),

  // Stats, AI Assistant & Campus Hiring
  getStats: () => request('/stats/recruiter'),
  getRecruiterOverview: () => request('/stats/recruiter-overview'),
  askHiringAssistant: (prompt) => request('/ai/hiring-assistant', {
    method: 'POST',
    body: JSON.stringify({ prompt })
  }),
  getCampusDrives: () => request('/campus-drives'),
  createCampusDrive: (data) => request('/campus-drives', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateCampusDrive: (id, updates) => request(`/campus-drives/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates)
  }),

  // Profile & Company Profile
  getProfile: () => request('/profile'),
  getCompany: () => request('/company'),
  updateCompany: (data) => request('/company', {
    method: 'PUT',
    body: JSON.stringify(data)
  })
}

