import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import { CANDIDATES, JOBS } from './utils/data.js'
import { api } from './utils/api.js'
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
  const [candidates, setCandidates] = useState(CANDIDATES)
  const [jobs, setJobs] = useState(JOBS)
  const [stats, setStats] = useState(null)
  const [profile, setProfile] = useState(null)

  const loadData = async () => {
    try {
      const [cands, st, jobsRes, profRes] = await Promise.allSettled([
        api.getCandidates(),
        api.getStats(),
        api.getJobs(),
        api.getProfile()
      ])
      if (cands.status === 'fulfilled' && Array.isArray(cands.value) && cands.value.length) {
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
  }, [])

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
        <Route index element={<Dashboard basePath="" />} />
        <Route path="post-job" element={<PostJob />} />
        <Route path="jobs" element={<ManageJobs />} />
        <Route path="applicants" element={<Applicants />} />
        <Route path="shortlisted" element={<Shortlisted />} />
        <Route path="find-candidates" element={<FindCandidates basePath="" />} />
        <Route path="talent-pool" element={<TalentPool />} />
        <Route path="campus-hiring" element={<CampusHiring />} />
        <Route path="interviews" element={<Interviews />} />
        <Route path="assessments" element={<Assessments />} />
        <Route path="messages" element={<Messages />} />
        <Route path="company" element={<Company />} />
        <Route path="team" element={<TeamMembers />} />
        <Route path="subscription" element={<Subscription />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="settings" element={<Settings />} />
        <Route path="help" element={<Help />} />
        <Route path="superadmin" element={<SuperAdmin />} />
      </Route>
    </Routes>
  )
}
