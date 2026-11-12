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
  getJob: (id) => request(`/jobs/${id}`),
  getJobFilters: () => request('/jobs/filters'),
  getJobMetadata: () => request('/jobs/metadata'),

  // Applications
  getApplications: () => request('/applications'),
  apply: (jobId, details = {}) => request('/applications', {
    method: 'POST',
    body: JSON.stringify({ jobId, ...details })
  }),
  updateApplication: (id, updates) => request(`/applications/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),

  // Saved Jobs
  getSavedJobs: () => request('/saved-jobs'),
  toggleSaveJob: (jobId) => request('/saved-jobs/toggle', {
    method: 'POST',
    body: JSON.stringify({ jobId })
  }),

  // Assessments
  getAssessments: () => request('/assessments'),
  getQuestions: () => request('/assessments/questions'),
  submitAssessment: (testId, answers, tabSwitches = 0) => request('/assessments/submit', {
    method: 'POST',
    body: JSON.stringify({ testId, answers, tabSwitches })
  }),

  // Interviews
  getInterviews: () => request('/interviews'),
  updateInterview: (id, updates) => request(`/interviews/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),

  // Messages & Notifications
  getMessages: (candidateId = 1) => request(`/messages?candidateId=${candidateId}`),
  sendMessage: (text, candidateId = 1) => request('/messages', {
    method: 'POST',
    body: JSON.stringify({ sender: 'seeker', candidateId, text })
  }),
  getNotifications: () => request('/notifications'),
  toggleNotification: (id) => request(`/notifications/${id}/toggle`, {
    method: 'POST'
  }),

  // Profile
  getProfile: () => request('/profile'),
  updateProfile: (data) => request('/profile', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),

  // Resumes & Documents
  getResumes: () => request('/resumes'),
  uploadResume: (name, size) => request('/resumes', {
    method: 'POST',
    body: JSON.stringify({ name, size })
  }),

  // Tickets
  getTickets: () => request('/tickets'),
  createTicket: (data) => request('/tickets', {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  // Stats
  getStats: () => request('/stats/jobseeker')
}

