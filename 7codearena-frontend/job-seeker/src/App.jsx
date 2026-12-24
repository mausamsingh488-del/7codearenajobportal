import { Suspense, lazy, useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { FEATURE_FLAGS } from './config/featureFlags.js'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import { BrandLockup } from './components/BrandMark.jsx'
import { useAuth } from './context/AuthContext.jsx'
import { api, getAuthToken } from './utils/api.js'

// Lazy-loaded Seeker & Public Pages (code-split routes for faster initial load)
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const ResumeStudio = lazy(() => import('./pages/ResumeStudio.jsx'))
const PublicProfile = lazy(() => import('./pages/PublicProfile.jsx'))
const FindJobs = lazy(() => import('./pages/Jobs.jsx').then((m) => ({ default: m.FindJobs })))
const SavedJobs = lazy(() => import('./pages/Jobs.jsx').then((m) => ({ default: m.SavedJobs })))
const JobDetail = lazy(() => import('./pages/JobDetail.jsx'))
const Companies = lazy(() => import('./pages/Companies.jsx'))
const SmartMatches = lazy(() => import('./pages/SmartMatches.jsx'))
const JobAlerts = lazy(() => import('./pages/JobAlerts.jsx'))
const SalaryAndReviews = lazy(() => import('./pages/SalaryAndReviews.jsx'))
const Applications = lazy(() => import('./pages/Applications.jsx'))
const Interviews = lazy(() => import('./pages/Hiring.jsx').then((m) => ({ default: m.Interviews })))
const Documents = lazy(() => import('./pages/Library.jsx').then((m) => ({ default: m.Documents })))
const Certificates = lazy(() => import('./pages/Library.jsx').then((m) => ({ default: m.Certificates })))
const Messages = lazy(() => import('./pages/Messages.jsx'))
const Guidance = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Guidance })))
const Settings = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Settings })))
const Help = lazy(() => import('./pages/More.jsx').then((m) => ({ default: m.Help })))
const Referrals = lazy(() => import('./pages/Referrals.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))

// Lazy-loaded Recruiter & Admin Pages
const RecruiterDashboard = lazy(() => import('./pages/recruiter/Dashboard.jsx'))
const PostJob = lazy(() => import('./pages/recruiter/PostJob.jsx'))
const ManageJobs = lazy(() => import('./pages/recruiter/ManageJobs.jsx'))
const Applicants = lazy(() => import('./pages/recruiter/Applicants.jsx'))
const FindCandidates = lazy(() => import('./pages/recruiter/FindCandidates.jsx'))
const TalentPool = lazy(() => import('./pages/recruiter/TalentPool.jsx'))
const CampusHiring = lazy(() => import('./pages/recruiter/CampusHiring.jsx'))
const SuperAdmin = lazy(() => import('./pages/recruiter/SuperAdmin.jsx'))
const Shortlisted = lazy(() => import('./pages/recruiter/Pipeline.jsx').then((m) => ({ default: m.Shortlisted })))
const RecruiterInterviews = lazy(() => import('./pages/recruiter/Pipeline.jsx').then((m) => ({ default: m.Interviews })))
const RecruiterAssessments = lazy(() => import('./pages/recruiter/Tools.jsx').then((m) => ({ default: m.Assessments })))
const RecruiterMessages = lazy(() => import('./pages/recruiter/Tools.jsx').then((m) => ({ default: m.Messages })))
const Company = lazy(() => import('./pages/recruiter/Admin.jsx').then((m) => ({ default: m.Company })))
const Analytics = lazy(() => import('./pages/recruiter/Admin.jsx').then((m) => ({ default: m.Analytics })))
const TeamMembers = lazy(() => import('./pages/recruiter/Admin.jsx').then((m) => ({ default: m.TeamMembers })))
const Subscription = lazy(() => import('./pages/recruiter/Admin.jsx').then((m) => ({ default: m.Subscription })))
const RecruiterSettings = lazy(() => import('./pages/recruiter/Admin.jsx').then((m) => ({ default: m.Settings })))
const RecruiterHelp = lazy(() => import('./pages/recruiter/Admin.jsx').then((m) => ({ default: m.Help })))

function RouteLoadingFallback() {
  return (
    <div className="rc-card" role="status" aria-live="polite" style={{ padding: 28, textAlign: 'center', alignItems: 'center' }}>
      <BrandLockup size={34} subtitle="Loading workspace..." center />
    </div>
  )
}

export default function App() {
  const { currentUser, isRecruiter } = useAuth()
  const [jobs, setJobs] = useState([])
  const [saved, setSaved] = useState([])
  const [apps, setApps] = useState([])
  const [interviews, setInterviews] = useState([])
  const [unread, setUnread] = useState(0)
  const [profile, setProfile] = useState(null)
  const [initialLoading, setInitialLoading] = useState(true)

  // Recruiter state
  const [candidates, setCandidates] = useState([])
  const [stats, setStats] = useState(null)

  const loadData = async () => {
    try {
      const hasToken = Boolean(currentUser && getAuthToken())
      const [jobsData, appsData, savedData, notifs, prof, cands, st, ints] = await Promise.allSettled([
        api.getJobs(),
        hasToken ? api.getApplications() : Promise.resolve([]),
        hasToken ? api.getSavedJobs() : Promise.resolve([]),
        hasToken ? api.getNotifications() : Promise.resolve([]),
        hasToken ? api.getProfile() : Promise.resolve(null),
        hasToken && isRecruiter ? api.getCandidates() : Promise.resolve([]),
        hasToken ? (isRecruiter ? api.getRecruiterStats() : api.getStats()) : Promise.resolve(null),
        hasToken ? api.getInterviews() : Promise.resolve([])
      ])

      if (jobsData.status === 'fulfilled' && Array.isArray(jobsData.value)) setJobs(jobsData.value)
      if (appsData.status === 'fulfilled' && Array.isArray(appsData.value)) setApps(appsData.value)
      if (savedData.status === 'fulfilled' && Array.isArray(savedData.value)) setSaved(savedData.value)
      if (notifs.status === 'fulfilled' && Array.isArray(notifs.value)) {
        setUnread(notifs.value.filter(n => !n.read).length)
      }
      if (prof.status === 'fulfilled') setProfile(prof.value)
      if (cands.status === 'fulfilled' && Array.isArray(cands.value)) {
        setCandidates(cands.value)
      }
      if (st.status === 'fulfilled') setStats(st.value)
      if (ints.status === 'fulfilled' && Array.isArray(ints.value)) setInterviews(ints.value)
    } catch (err) {
      console.warn('Sync load warning:', err?.message || 'Unable to sync')
    } finally {
      setInitialLoading(false)
    }
  }

  useEffect(() => {
    if (!currentUser) {
      setApps([])
      setSaved([])
      setProfile(null)
      setCandidates([])
      setInterviews([])
      setStats(null)
      setUnread(0)
    }
    loadData()
    // Refresh gently every 30s only while tab is visible (avoids needless background traffic)
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      loadData()
    }, 30000)
    return () => clearInterval(interval)
  }, [currentUser?.uid, isRecruiter])

  // Seeker actions
  const toggleSave = async (id) => {
    if (!getAuthToken()) {
      throw new Error('Please sign in to save jobs.')
    }
    const prevSaved = saved
    setSaved((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
    try {
      const res = await api.toggleSaveJob(id)
      if (res && Array.isArray(res.savedJobIds)) {
        setSaved(res.savedJobIds)
      }
      return res
    } catch (err) {
      setSaved(prevSaved)
      console.error('Save job error:', err?.message || 'Save failed')
      throw err
    }
  }

  const apply = async (job, details = {}) => {
    if (!getAuthToken()) {
      throw new Error('Please sign in to apply for jobs.')
    }
    const useMultipartRoute = Boolean(details.resumeFile || details.currentPhotoFile || getAuthToken())
    let res

    if (useMultipartRoute) {
      const formData = new FormData()
      formData.append('jobId', String(job.id))
      if (details.resume) formData.append('resumeName', details.resume)
      if (details.answer || details.coverNote || details.coverLetter) {
        const letter = details.coverLetter || details.answer || details.coverNote
        formData.append('coverNote', letter)
        formData.append('coverLetter', letter)
      }
      const optionalFields = [
        'fullName', 'email', 'phone', 'dateOfBirth', 'currentLocation',
        'aadhaarNumber', 'isAppearingStudent',
        'college', 'course', 'branch', 'graduationYear', 'cgpa',
        'github', 'linkedin', 'portfolio', 'eligibilityCode',
        'instagramUsername', 'socialLinkedin'
      ]
      optionalFields.forEach((k) => {
        if (details[k] !== undefined && details[k] !== '') formData.append(k, String(details[k]))
      })
      if (details.joinedWhatsappChannel !== undefined) {
        formData.append('joinedWhatsappChannel', String(Boolean(details.joinedWhatsappChannel)))
      }
      if (details.resumeFile) formData.append('resume', details.resumeFile)
      if (details.currentPhotoFile) formData.append('currentPhoto', details.currentPhotoFile)
      res = await api.applyToJob(formData)
    } else {
      res = await api.apply(job.id, details)
    }

    const created = res?.application || res
    if (created && created.id) {
      setApps(prev => [created, ...prev.filter(a => a.id !== created.id)])
    }
    await loadData()
    return created?.id || res?.id || ('APP-' + (1001 + apps.length))
  }

  const withdrawApplication = async (applicationId, reason = '') => {
    if (!getAuthToken()) {
      throw new Error('Please sign in to withdraw an application.')
    }
    const res = await api.withdrawApplication(applicationId, reason)
    const updatedApp = res?.application || res
    setApps(prev => prev.map(a => (a.id === applicationId ? { ...a, ...updatedApp, status: 'Withdrawn' } : a)))
    await loadData()
    return updatedApp
  }

  const deleteApplication = async (applicationId) => {
    setApps(prev => prev.filter(a => a.id !== applicationId))
    if (getAuthToken()) {
      await api.deleteMyApplication(applicationId).catch(err => console.error('Delete application error:', err?.message || 'Delete failed'))
    }
    loadData()
  }

  const handleSetApps = (action) => {
    setApps(prev => {
      const nextApps = typeof action === 'function' ? action(prev) : action
      if (Array.isArray(nextApps)) {
        nextApps.forEach(item => {
          const orig = prev.find(p => p.id === item.id)
          if (orig && (orig.status !== item.status || orig.next !== item.next)) {
            api.updateApplication(item.id, { status: item.status, next: item.next }).catch(() => {})
          }
        })
      }
      return nextApps
    })
  }

  // Recruiter actions
  const handleSetCandidates = (action) => {
    setCandidates((prev) => {
      const nextCands = typeof action === 'function' ? action(prev) : action
      if (Array.isArray(nextCands)) {
        nextCands.forEach((cand) => {
          const old = prev.find((p) => p.id === cand.id)
          if (old && old.status !== cand.status) {
            api.updateCandidateStatus(cand.id, cand.status).catch(() => {})
          }
        })
      }
      return nextCands
    })
  }

  const ctx = {
    // Seeker props
    jobs,
    setJobs,
    saved,
    toggleSave,
    apps,
    setApps: handleSetApps,
    apply,
    withdrawApplication,
    deleteApplication,
    loadData,
    unread,
    setUnread,
    profile,
    interviews,
    initialLoading,
    // Recruiter props
    candidates,
    setCandidates: handleSetCandidates,
    stats,
    refreshData: loadData
  }

  return (
    <ErrorBoundary>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route element={<Layout ctx={ctx} />}>
            {/* =========================================
                JOB SEEKER ROUTES
                ========================================= */}
            <Route index element={<Dashboard />} />
            <Route path="explore" element={<FindJobs />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route
              path="resume-studio"
              element={
                FEATURE_FLAGS.SHOW_RESUME_STUDIO
                  ? <ProtectedRoute><ResumeStudio /></ProtectedRoute>
                  : <Navigate to="/dashboard" replace />
              }
            />
            <Route path="portfolio" element={<PublicProfile />} />
            <Route path="u/:slug" element={<PublicProfile />} />
            <Route path="jobs" element={<FindJobs />} />
            <Route path="jobs/:jobId" element={<JobDetail />} />
            <Route path="companies" element={<Companies />} />
            <Route path="companies/:slug" element={<Companies />} />
            <Route path="smart-matches" element={<SmartMatches />} />
            <Route path="job-alerts" element={<ProtectedRoute><JobAlerts /></ProtectedRoute>} />
            <Route path="salary-insights" element={<SalaryAndReviews />} />
            <Route path="saved" element={<ProtectedRoute><SavedJobs /></ProtectedRoute>} />
            <Route path="applications" element={<ProtectedRoute><Applications /></ProtectedRoute>} />
            <Route path="interviews" element={<ProtectedRoute><Interviews /></ProtectedRoute>} />
            <Route path="referrals" element={<ProtectedRoute><Referrals /></ProtectedRoute>} />
            <Route path="documents" element={<ProtectedRoute><Documents /></ProtectedRoute>} />
            <Route path="certificates" element={<ProtectedRoute><Certificates /></ProtectedRoute>} />
            <Route path="messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="guidance" element={<Guidance />} />
            <Route path="settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            <Route path="help" element={<Help />} />

            {/* =========================================
                RECRUITER ROUTES
                ========================================= */}
            <Route path="recruiter" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']}><RecruiterDashboard basePath="/recruiter" /></ProtectedRoute>} />
            <Route path="recruiter/dashboard" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']}><RecruiterDashboard basePath="/recruiter" /></ProtectedRoute>} />
            <Route path="recruiter/post-job" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><PostJob /></ProtectedRoute>} />
            <Route path="recruiter/jobs" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><ManageJobs /></ProtectedRoute>} />
            <Route path="recruiter/applicants" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><Applicants /></ProtectedRoute>} />
            <Route path="recruiter/shortlisted" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><Shortlisted /></ProtectedRoute>} />
            <Route path="recruiter/find-candidates" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><FindCandidates basePath="/recruiter" /></ProtectedRoute>} />
            <Route path="recruiter/talent-pool" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><TalentPool /></ProtectedRoute>} />
            <Route path="recruiter/campus-hiring" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><CampusHiring /></ProtectedRoute>} />
            <Route path="recruiter/interviews" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><RecruiterInterviews /></ProtectedRoute>} />
            <Route path="recruiter/assessments" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><RecruiterAssessments /></ProtectedRoute>} />
            <Route path="recruiter/messages" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><RecruiterMessages /></ProtectedRoute>} />
            <Route path="recruiter/company" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']}><Company /></ProtectedRoute>} />
            <Route path="recruiter/team" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><TeamMembers /></ProtectedRoute>} />
            <Route path="recruiter/subscription" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']} requireApproved><Subscription /></ProtectedRoute>} />
            <Route path="recruiter/analytics" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']}><Analytics /></ProtectedRoute>} />
            <Route path="recruiter/settings" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']}><RecruiterSettings /></ProtectedRoute>} />
            <Route path="recruiter/help" element={<ProtectedRoute allowedRoles={['recruiter', 'admin', 'superadmin']}><RecruiterHelp /></ProtectedRoute>} />
            <Route path="recruiter/superadmin" element={<ProtectedRoute allowedRoles={['admin', 'superadmin']} requireApproved><SuperAdmin /></ProtectedRoute>} />
            <Route path="recruiter/admin" element={<ProtectedRoute allowedRoles={['admin', 'superadmin']} requireApproved><SuperAdmin /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}
