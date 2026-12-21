import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import { api, getAuthToken } from './utils/api.js'

// Seeker Pages
import Dashboard from './pages/Dashboard.jsx'
import Profile from './pages/Profile.jsx'
import ResumeStudio from './pages/ResumeStudio.jsx'
import PublicProfile from './pages/PublicProfile.jsx'
import { FindJobs, SavedJobs } from './pages/Jobs.jsx'
import SmartMatches from './pages/SmartMatches.jsx'
import JobAlerts from './pages/JobAlerts.jsx'
import SalaryAndReviews from './pages/SalaryAndReviews.jsx'
import Applications from './pages/Applications.jsx'
import { Interviews } from './pages/Hiring.jsx'
import { Documents, Certificates } from './pages/Library.jsx'
import Messages from './pages/Messages.jsx'
import { Guidance, Settings, Help } from './pages/More.jsx'
import Referrals from './pages/Referrals.jsx'

// Recruiter Pages
import RecruiterDashboard from './pages/recruiter/Dashboard.jsx'
import PostJob from './pages/recruiter/PostJob.jsx'
import ManageJobs from './pages/recruiter/ManageJobs.jsx'
import Applicants from './pages/recruiter/Applicants.jsx'
import FindCandidates from './pages/recruiter/FindCandidates.jsx'
import TalentPool from './pages/recruiter/TalentPool.jsx'
import CampusHiring from './pages/recruiter/CampusHiring.jsx'
import SuperAdmin from './pages/recruiter/SuperAdmin.jsx'
import { Shortlisted, Interviews as RecruiterInterviews } from './pages/recruiter/Pipeline.jsx'
import { Assessments as RecruiterAssessments, Messages as RecruiterMessages } from './pages/recruiter/Tools.jsx'
import { Company, Analytics, TeamMembers, Subscription, Settings as RecruiterSettings, Help as RecruiterHelp } from './pages/recruiter/Admin.jsx'

export default function App() {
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
      const [jobsData, appsData, savedData, notifs, prof, cands, st, ints] = await Promise.allSettled([
        api.getJobs(),
        api.getApplications(),
        api.getSavedJobs(),
        api.getNotifications(),
        api.getProfile(),
        api.getCandidates(),
        api.getStats(),
        api.getInterviews()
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
      console.warn('Sync load warning:', err)
    } finally {
      setInitialLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 4000)
    return () => clearInterval(interval)
  }, [])

  // Seeker actions
  const toggleSave = (id) => {
    setSaved((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
    api.toggleSaveJob(id).catch(err => console.error('Save job error:', err))
  }

  const apply = (job, details = {}) => {
    const tempId = 'APP-' + (1001 + apps.length)
    const newApp = {
      id: tempId,
      jobId: job.id,
      status: 'Applied',
      applied: 'Today',
      updated: 'Today',
      next: 'Wait for employer review',
      resume: details.resumeFile?.name || details.resume || 'Master_Resume.pdf',
      currentPhoto: details.currentPhotoFile?.name || ''
    }
    setApps(prev => [newApp, ...prev])

    const useMultipartRoute = Boolean(details.resumeFile || details.currentPhotoFile || getAuthToken())
    let reqPromise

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
      reqPromise = api.applyToJob(formData)
    } else {
      reqPromise = api.apply(job.id, details)
    }

    reqPromise.then(res => {
      if (res && res.id) {
        setApps(prev => prev.map(a => a.id === tempId ? res : a))
      }
      loadData()
    }).catch(err => console.error('Apply error:', err))
    return tempId
  }

  const deleteApplication = async (applicationId) => {
    setApps(prev => prev.filter(a => a.id !== applicationId))
    if (getAuthToken()) {
      await api.deleteMyApplication(applicationId).catch(err => console.error('Delete application error:', err))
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
    deleteApplication,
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
    <Routes>
      <Route element={<Layout ctx={ctx} />}>
        {/* =========================================
            JOB SEEKER ROUTES
            ========================================= */}
        {/* Default route is Explore (Find Jobs) matching Image 2 */}
        <Route index element={<Dashboard />} />
        <Route path="explore" element={<FindJobs />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="profile" element={<Profile />} />
        <Route path="resume-studio" element={<ResumeStudio />} />
        <Route path="portfolio" element={<PublicProfile />} />
        <Route path="u/:slug" element={<PublicProfile />} />
        <Route path="jobs" element={<FindJobs />} />
        <Route path="jobs/:jobId" element={<FindJobs />} />
        <Route path="smart-matches" element={<SmartMatches />} />
        <Route path="job-alerts" element={<JobAlerts />} />
        <Route path="salary-insights" element={<SalaryAndReviews />} />
        <Route path="saved" element={<SavedJobs />} />
        <Route path="applications" element={<Applications />} />
        <Route path="interviews" element={<Interviews />} />
        <Route path="referrals" element={<Referrals />} />
        <Route path="documents" element={<Documents />} />
        <Route path="certificates" element={<Certificates />} />
        <Route path="messages" element={<Messages />} />
        <Route path="guidance" element={<Guidance />} />
        <Route path="settings" element={<Settings />} />
        <Route path="help" element={<Help />} />

        {/* =========================================
            RECRUITER ROUTES
            ========================================= */}
        <Route path="recruiter" element={<RecruiterDashboard basePath="/recruiter" />} />
        <Route path="recruiter/dashboard" element={<RecruiterDashboard basePath="/recruiter" />} />
        <Route path="recruiter/post-job" element={<PostJob />} />
        <Route path="recruiter/jobs" element={<ManageJobs />} />
        <Route path="recruiter/applicants" element={<Applicants />} />
        <Route path="recruiter/shortlisted" element={<Shortlisted />} />
        <Route path="recruiter/find-candidates" element={<FindCandidates basePath="/recruiter" />} />
        <Route path="recruiter/talent-pool" element={<TalentPool />} />
        <Route path="recruiter/campus-hiring" element={<CampusHiring />} />
        <Route path="recruiter/interviews" element={<RecruiterInterviews />} />
        <Route path="recruiter/assessments" element={<RecruiterAssessments />} />
        <Route path="recruiter/messages" element={<RecruiterMessages />} />
        <Route path="recruiter/company" element={<Company />} />
        <Route path="recruiter/team" element={<TeamMembers />} />
        <Route path="recruiter/subscription" element={<Subscription />} />
        <Route path="recruiter/analytics" element={<Analytics />} />
        <Route path="recruiter/settings" element={<RecruiterSettings />} />
        <Route path="recruiter/help" element={<RecruiterHelp />} />
        <Route path="recruiter/superadmin" element={<SuperAdmin />} />
        <Route path="recruiter/admin" element={<SuperAdmin />} />
      </Route>
    </Routes>
  )
}
