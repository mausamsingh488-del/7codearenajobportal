const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const API_BASE = API_ORIGIN + '/api'
export { API_ORIGIN }

let currentAuthToken = localStorage.getItem('7ca_auth_token') || null

export function setAuthToken(token) {
  currentAuthToken = token
  if (token) {
    localStorage.setItem('7ca_auth_token', token)
  } else {
    localStorage.removeItem('7ca_auth_token')
  }
}

export function getAuthToken() {
  return currentAuthToken
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(currentAuthToken ? { Authorization: `Bearer ${currentAuthToken}` } : {}),
    ...(options.headers || {})
  }
  try {
    const res = await fetch(url, { ...options, headers })
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}))
      const err = new Error(errBody.error || `HTTP error! status: ${res.status}`)
      err.status = res.status
      err.data = errBody
      throw err
    }
    return await res.json()
  } catch (err) {
    console.error(`API Error on ${url}:`, err)
    throw err
  }
}

export const api = {
  // Auth & Profile
  setAuthToken,
  getAuthToken,
  getPlatformStatus: () => request('/platform-status'),
  registerProfile: (data) => request('/auth/register-profile', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getMe: () => request('/auth/me'),
  updateUserProfile: (data) => request('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(data)
  }),

  // Admin & Superadmin
  getAdminUsers: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/users${query ? `?${query}` : ''}`)
  },
  getAdminDashboard: () => request('/admin/dashboard'),
  getAdminAuditLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/audit-logs${query ? `?${query}` : ''}`)
  },
  getPendingCompanies: () => request('/admin/pending-companies'),
  updateUserRole: (uid, role) => request(`/admin/users/${uid}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role })
  }),
  updateUserPermissions: (uid, permissions) => request(`/admin/users/${uid}/permissions`, {
    method: 'PATCH',
    body: JSON.stringify({ permissions })
  }),
  updateUserStatus: (uid, status) => request(`/admin/users/${uid}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  }),
  deleteAdminUser: (uid) => request(`/admin/users/${uid}`, {
    method: 'DELETE'
  }),
  getAdminJobs: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/jobs${query ? `?${query}` : ''}`)
  },
  moderateAdminJob: (jobId, payload) => request(`/admin/jobs/${jobId}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  }),
  getAdminRecruiters: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/recruiters${query ? `?${query}` : ''}`)
  },
  getAdminJobSeekers: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/job-seekers${query ? `?${query}` : ''}`)
  },
  moderateAdminApplication: (applicationId, payload) => request(`/admin/applications/${applicationId}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  }),
  updateJobReportStatus: (reportId, payload) => request(`/admin/reports/${reportId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  }),
  getAdminAnalytics: () => request('/admin/analytics'),
  getAdminTickets: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/tickets${query ? `?${query}` : ''}`)
  },
  updateAdminTicket: (ticketId, payload) => request(`/admin/tickets/${ticketId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  }),
  getAdminReports: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/reports${query ? `?${query}` : ''}`)
  },
  getAdminSettings: () => request('/admin/settings'),
  updateAdminSettings: (payload) => request('/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(payload)
  }),
  getAdminSubscriptions: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/admin/subscriptions${query ? `?${query}` : ''}`)
  },
  getFaqs: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/faqs${query ? `?${query}` : ''}`)
  },
  createFaq: (payload) => request('/faqs', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  updateFaq: (id, payload) => request(`/faqs/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  }),
  deleteFaq: (id) => request(`/faqs/${id}`, {
    method: 'DELETE'
  }),
  // Main 7CodeArena Platform /superadmin endpoints
  getSuperAdminDashboard: () => request('/superadmin/dashboard'),
  getSuperAdminAdmins: () => request('/superadmin/admins'),
  getSuperAdminAuditLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/superadmin/audit-logs${query ? `?${query}` : ''}`)
  },
  updateSuperAdminPermissions: (userId, permissions) => request(`/superadmin/admins/${userId}/permissions`, {
    method: 'PATCH',
    body: JSON.stringify({ permissions })
  }),
  changeSuperAdminUserRole: (userId, role) => request(`/superadmin/users/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role })
  }),

  // Jobs
  getJobs: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
    )
    const query = new URLSearchParams(cleanParams).toString()
    return request(`/jobs${query ? `?${query}` : ''}`)
  },
  getSimilarJobs: (id) => request(`/jobs/${encodeURIComponent(id)}/similar`),
  getRecommendedJobs: () => request('/jobs/recommended'),
  getCompanies: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
    )
    const query = new URLSearchParams(cleanParams).toString()
    return request(`/companies${query ? `?${query}` : ''}`)
  },
  getCompanyBySlug: (slug) => request(`/companies/${encodeURIComponent(slug)}`),
  getAdminJobsMain: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/job/admin/getalljobs${query ? `?${query}` : ''}`)
  },
  getExpiringJobs: (days = 7) => request(`/jobs/expiring?days=${days}`),
  getJob: (id) => request(`/jobs/${id}`),
  getJobFilters: () => request('/jobs/filters'),
  getJobMetadata: () => request('/jobs/metadata'),
  createJobMain: (jobData) => request('/job/create', {
    method: 'POST',
    body: JSON.stringify(jobData)
  }),
  createJob: (jobData) => request('/jobs', {
    method: 'POST',
    body: JSON.stringify(jobData)
  }),
  postJob: (jobData) => request('/jobs', {
    method: 'POST',
    body: JSON.stringify(jobData)
  }),
  updateJobMain: (jobId, updates) => request(`/job/update/${jobId}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),
  updateJob: (id, updates) => request(`/jobs/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),
  renewJob: (id, data = { expiryDurationDays: 30 }) => request(`/jobs/${id}/renew`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateJobStatus: (id, status, reason = '') => request(`/jobs/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason })
  }),
  runAdminExpirySweep: () => request('/admin/jobs/run-expiry-sweep', {
    method: 'POST'
  }),
  getAdminSchedulerStatus: () => request('/admin/jobs/scheduler-status'),
  deleteJobMain: (jobId) => request(`/job/delete/${jobId}`, {
    method: 'DELETE'
  }),
  deleteJob: (id) => request(`/jobs/${id}`, {
    method: 'DELETE'
  }),

  // Applications
  getApplications: () => request('/applications'),
  apply: (jobId, details = {}) => request('/applications', {
    method: 'POST',
    body: JSON.stringify({ jobId, ...details })
  }),
  applyToJob: (payload) => request('/job/application/apply', {
    method: 'POST',
    body: payload instanceof FormData ? payload : JSON.stringify(payload)
  }),
  getAppliedJobs: () => request('/job/application/applied'),
  checkJobApplication: (jobId) => request(`/job/application/check/${jobId}`),
  getJobApplicationById: (applicationId) => request(`/job/application/${applicationId}`),
  deleteMyApplication: (applicationId) => request(`/job/application/${applicationId}`, {
    method: 'DELETE'
  }),
  withdrawApplication: (applicationId, reason = '') => request(`/job/application/${applicationId}/withdraw`, {
    method: 'PATCH',
    body: JSON.stringify({ reason })
  }),
  getJobApplicationsByJob: (jobId) => request(`/job/application/job/${jobId}`),
  updateJobApplicationStatus: (applicationId, status, extra = {}) => {
    const payload = typeof extra === 'string' ? { status, next: extra } : { status, ...extra }
    return request(`/job/application/${applicationId}/status`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    })
  },
  getAdminApplications: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/job/application/admin/all${query ? `?${query}` : ''}`)
  },
  deleteAdminApplication: (applicationId) => request(`/job/application/admin/${applicationId}`, {
    method: 'DELETE'
  }),
  getApplicationStats: (jobId) => request(`/job/application/admin/stats${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`),
  updateApplication: (id, updates) => request(`/applications/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),

  // Main 7CodeArena Platform Job & Eligibility Code Endpoints
  validateBattleLevel: (jobId) => request(`/job/validate-battle-level/${jobId}`),
  openJobMain: (id) => request(`/job/open/${id}`, { method: 'PATCH' }),
  closeJobMain: (id) => request(`/job/close/${id}`, { method: 'PATCH' }),
  getJobAnalytics: (jobId) => request(`/job/admin/analytics${jobId ? `/${jobId}` : ''}`),
  verifyEligibilityCode: (jobId, code) => request('/jobEligibilityCode/verify', {
    method: 'POST',
    body: JSON.stringify({ jobId, code })
  }),
  generateEligibilityCodes: (payload) => request('/jobEligibilityCode/generate', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  getJobEligibilityCodes: (jobId) => request(`/jobEligibilityCode/job/${jobId}`),
  revokeEligibilityCode: (codeId) => request(`/jobEligibilityCode/revoke/${codeId}`, { method: 'PATCH' }),
  activateEligibilityCode: (codeId) => request(`/jobEligibilityCode/activate/${codeId}`, { method: 'PATCH' }),
  deleteEligibilityCode: (codeId) => request(`/jobEligibilityCode/delete/${codeId}`, { method: 'DELETE' }),

  // Saved Jobs
  getSavedJobs: () => request('/saved-jobs'),
  toggleSaveJob: (jobId) => request('/saved-jobs/toggle', {
    method: 'POST',
    body: JSON.stringify({ jobId })
  }),

  // Assessments
  getAssessments: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/assessments${query ? `?${query}` : ''}`)
  },
  getAssessmentQuestions: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/assessments/questions${query ? `?${query}` : ''}`)
  },
  createAssessment: (data) => request('/assessments', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getSubmissions: () => request('/assessments/submissions'),
  getMySubmissions: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/assessments/my-submissions${query ? `?${query}` : ''}`)
  },
  submitAssessment: (payload) => request('/assessments/submit', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),

  // Interviews
  getInterviews: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/interviews${query ? `?${query}` : ''}`)
  },
  scheduleInterview: (data) => request('/interviews', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateInterview: (id, updates) => request(`/interviews/${id}`, {
    method: 'PUT',
    body: JSON.stringify(updates)
  }),
  respondToInterview: (id, data) => request(`/interviews/${id}/respond`, {
    method: 'PATCH',
    body: JSON.stringify(data)
  }),

  // Candidates
  getCandidates: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/candidates${query ? `?${query}` : ''}`)
  },
  getCandidate: (id) => request(`/candidates/${id}`),
  updateCandidateStatus: (id, status) => request(`/candidates/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ status })
  }),

  // Messages & Notifications
  getMessages: (candidateId = 1, applicationId = null) => {
    const qs = new URLSearchParams()
    if (candidateId != null && candidateId !== '') qs.set('candidateId', candidateId)
    if (applicationId != null && applicationId !== '') qs.set('applicationId', applicationId)
    return request(`/messages${qs.toString() ? `?${qs.toString()}` : ''}`)
  },
  sendMessage: (text, candidateId = 1, sender = 'seeker', senderName, applicationId = null) => request('/messages', {
    method: 'POST',
    body: JSON.stringify({
      sender,
      senderName,
      text,
      ...(candidateId != null ? { candidateId } : {}),
      ...(applicationId != null ? { applicationId } : {})
    })
  }),
  getNotifications: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/notifications${query ? `?${query}` : ''}`)
  },
  toggleNotification: (id) => request(`/notifications/${id}/toggle`, {
    method: 'POST'
  }),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, {
    method: 'PATCH'
  }),
  markNotificationUnread: (id) => request(`/notifications/${id}/unread`, {
    method: 'PATCH'
  }),
  markAllNotificationsRead: () => request('/notifications/read-all', {
    method: 'POST'
  }),
  deleteNotification: (id) => request(`/notifications/${id}`, {
    method: 'DELETE'
  }),

  // Profile & Company
  getProfile: () => request('/profile'),
  updateProfile: (data) => request('/profile', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  getPublicProfile: (slug = 'aarav-mehta') => request(`/public-profile/${encodeURIComponent(slug)}`),
  getCompany: () => request('/company'),
  updateCompany: (data) => request('/company', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  uploadCompanyLogo: (formData) => request('/company/logo', {
    method: 'POST',
    body: formData
  }),
  submitCompanyVerification: (data) => request('/company/verify', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getCompanyTeam: () => request('/company/team'),
  inviteTeamMember: (data) => request('/company/team', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateTeamMember: (id, data) => request(`/company/team/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data)
  }),
  deleteTeamMember: (id) => request(`/company/team/${id}`, {
    method: 'DELETE'
  }),
  getCompanySettings: () => request('/company/settings'),
  updateCompanySettings: (data) => request('/company/settings', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  getCompanySubscription: () => request('/company/subscription'),
  updateCompanySubscription: (data) => request('/company/subscription', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  getPreferences: () => request('/auth/preferences'),
  updatePreferences: (data) => request('/auth/preferences', {
    method: 'PATCH',
    body: JSON.stringify(data)
  }),

  // Resume Studio & ATS Analyzer
  getResumeProfiles: () => request('/resume-profiles'),
  createResumeProfile: (data) => request('/resume-profiles', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateResumeProfile: (id, data) => request(`/resume-profiles/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  deleteResumeProfile: (id) => request(`/resume-profiles/${id}`, {
    method: 'DELETE'
  }),
  aiGenerateResume: (data) => request('/resume-profiles/ai-generate', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  analyzeAts: (data) => request('/ats/analyze', {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  // Resumes & Documents
  getResumes: () => request('/resumes'),
  uploadResume: (name, size) => request('/resumes', {
    method: 'POST',
    body: JSON.stringify({ name, size })
  }),
  uploadResumeFile: (formData) => request('/resumes', {
    method: 'POST',
    body: formData
  }),
  setDefaultResume: (id) => request(`/resumes/${id}/default`, {
    method: 'PATCH'
  }),
  deleteResume: (id) => request(`/resumes/${id}`, {
    method: 'DELETE'
  }),

  // Tickets
  getTickets: () => request('/tickets'),
  createTicket: (data) => request('/tickets', {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  // Stats, AI Assistant & Campus Hiring
  getStats: () => request('/stats/jobseeker'),
  getSeekerOverview: () => request('/stats/seeker-overview'),
  getRecruiterStats: () => request('/stats/recruiter'),
  getRecruiterOverview: () => request('/stats/recruiter-overview'),

  // Job Alerts, Reviews, Salary Insights & Job Reports
  getJobAlerts: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/job-alerts${query ? `?${query}` : ''}`)
  },
  createJobAlert: (data) => request('/job-alerts', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateJobAlert: (id, updates) => request(`/job-alerts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates)
  }),
  deleteJobAlert: (id) => request(`/job-alerts/${id}`, {
    method: 'DELETE'
  }),
  getReviews: (companyOrParams = 'All') => {
    if (companyOrParams && typeof companyOrParams === 'object') {
      const query = new URLSearchParams(companyOrParams).toString()
      return request(`/reviews${query ? `?${query}` : ''}`)
    }
    return request(`/reviews${companyOrParams && companyOrParams !== 'All' ? `?company=${encodeURIComponent(companyOrParams)}` : ''}`)
  },
  createReview: (data) => request('/reviews', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getSalaryInsights: () => request('/salary-insights'),
  reportJob: (data) => request('/job-reports', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getJobReports: () => request('/job-reports'),

  // Referrals
  getReferrals: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/referrals${query ? `?${query}` : ''}`)
  },
  createReferral: (data) => request('/referrals', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  deleteReferral: (id) => request(`/referrals/${id}`, {
    method: 'DELETE'
  }),

  getSeekerAtsSummary: () => request('/ai/seeker-ats'),
  askHiringAssistant: (prompt) => request('/ai/hiring-assistant', {
    method: 'POST',
    body: JSON.stringify({ prompt })
  }),
  downloadAuthorizedFile: async (fileUrl) => {
    if (!fileUrl) return
    const targetUrl = String(fileUrl).startsWith('http') ? fileUrl : `${API_ORIGIN}${fileUrl}`
    const res = await fetch(targetUrl, {
      headers: currentAuthToken ? { Authorization: `Bearer ${currentAuthToken}` } : {}
    })
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    window.open(objectUrl, '_blank', 'noopener,noreferrer')
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000)
  },
  getCampusDrives: () => request('/campus-drives'),
  createCampusDrive: (data) => request('/campus-drives', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateCampusDrive: (id, updates) => request(`/campus-drives/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates)
  })
}
