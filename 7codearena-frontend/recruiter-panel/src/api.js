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
  getSubmissions: () => request('/assessments/submissions'),

  // Messages
  getMessages: (candidateId) => request(`/messages${candidateId ? `?candidateId=${candidateId}` : ''}`),
  sendMessage: (text, candidateId = 1) => request('/messages', {
    method: 'POST',
    body: JSON.stringify({ sender: 'recruiter', senderName: 'Recruiter HR', candidateId, text })
  }),

  // Stats
  getStats: () => request('/stats/recruiter'),

  // Company Profile
  getCompany: () => request('/company'),
  updateCompany: (data) => request('/company', {
    method: 'PUT',
    body: JSON.stringify(data)
  })
}

