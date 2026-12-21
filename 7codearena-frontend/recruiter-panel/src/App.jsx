import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import { useAuth } from './context/AuthContext.jsx'
import { api, getAuthToken } from './utils/api.js'
import Dashboard from './pages/Dashboard.jsx'
import PostJob from './pages/PostJob.jsx'
import ManageJobs from './pages/ManageJobs.jsx'
import Applicants from './pages/Applicants.jsx'
import FindCandidates from './pages/FindCandidates.jsx'
import TalentPool from './pages/TalentPool.jsx'
import CampusHiring from './pages/CampusHiring.jsx'
import { Shortlisted, Interviews } from './pages/Pipeline.jsx'
import { Assessments, Messages } from './pages/Tools.jsx'
import { Company, Analytics, TeamMembers, Subscription, Settings, Help } from './pages/Admin.jsx'
import SuperAdmin from './pages/SuperAdmin.jsx'

export default function App() {
  const { currentUser, isRecruiter } = useAuth()
  const [candidates, setCandidates] = useState([])
  const [jobs, setJobs] = useState([])
  const [stats, setStats] = useState(null)
  const [profile, setProfile] = useState(null)

  const loadData = async () => {
    try {
      if (!currentUser || !getAuthToken() || !isRecruiter) {
        setCandidates([])
        setJobs([])
        setStats(null)
        setProfile(null)
        return
      }
      const [cands, st, jobsRes, profRes] = await Promise.allSettled([
        api.getCandidates(),
        api.getStats(),
        api.getJobs({ scope: 'recruiter' }),
        api.getProfile()
      ])
      if (cands.status === 'fulfilled' && Array.isArray(cands.value)) {
        setCandidates(cands.value)
      }
      if (st.status === 'fulfilled') setStats(st.value)
      if (jobsRes.status === 'fulfilled' && Array.isArray(jobsRes.value)) setJobs(jobsRes.value)
      if (profRes.status === 'fulfilled') setProfile(profRes.value)
    } catch (err) {
      console.warn('Recruiter App data load error:', err)
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 5000)
    return () => clearInterval(interval)
  }, [currentUser?.uid, isRecruiter])

  const handleSetCandidates = (action) => {
    setCandidates((prev) => {
      const nextCands = typeof action === 'function' ? action(prev) : action
      if (Array.isArray(nextCands)) {
        nextCands.forEach((cand) => {
          const old = prev.find((p) => p.id === cand.id)
          if (old && old.status !== cand.status) {
            api.updateCandidateStatus(cand.id, cand.status).catch(err => {
              console.error('Update candidate status error:', err)
            })
          }
        })
      }
      return nextCands
    })
  }

  const ctx = {
    candidates,
    setCandidates: handleSetCandidates,
    jobs,
    setJobs,
    stats,
    profile,
    refreshData: loadData
  }

  return (
    <Routes>
      <Route element={<Layout ctx={ctx} />}>
        <Route index element={<ProtectedRoute><Dashboard basePath="" /></ProtectedRoute>} />
        <Route path="post-job" element={<ProtectedRoute requireApproved><PostJob /></ProtectedRoute>} />
        <Route path="jobs" element={<ProtectedRoute requireApproved><ManageJobs /></ProtectedRoute>} />
        <Route path="applicants" element={<ProtectedRoute requireApproved><Applicants /></ProtectedRoute>} />
        <Route path="shortlisted" element={<ProtectedRoute requireApproved><Shortlisted /></ProtectedRoute>} />
        <Route path="find-candidates" element={<ProtectedRoute requireApproved><FindCandidates basePath="" /></ProtectedRoute>} />
        <Route path="talent-pool" element={<ProtectedRoute requireApproved><TalentPool /></ProtectedRoute>} />
        <Route path="campus-hiring" element={<ProtectedRoute requireApproved><CampusHiring /></ProtectedRoute>} />
        <Route path="interviews" element={<ProtectedRoute requireApproved><Interviews /></ProtectedRoute>} />
        <Route path="assessments" element={<ProtectedRoute requireApproved><Assessments /></ProtectedRoute>} />
        <Route path="messages" element={<ProtectedRoute requireApproved><Messages /></ProtectedRoute>} />
        <Route path="company" element={<ProtectedRoute><Company /></ProtectedRoute>} />
        <Route path="team" element={<ProtectedRoute requireApproved><TeamMembers /></ProtectedRoute>} />
        <Route path="subscription" element={<ProtectedRoute requireApproved><Subscription /></ProtectedRoute>} />
        <Route path="analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
        <Route path="settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="help" element={<ProtectedRoute><Help /></ProtectedRoute>} />
        <Route path="superadmin" element={<ProtectedRoute allowedRoles={['admin', 'superadmin']} requireApproved><SuperAdmin /></ProtectedRoute>} />
        <Route path="admin" element={<ProtectedRoute allowedRoles={['admin', 'superadmin']} requireApproved><SuperAdmin /></ProtectedRoute>} />
      </Route>
    </Routes>
  )
}
