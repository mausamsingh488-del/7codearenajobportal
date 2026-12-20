import { useState, useEffect, useMemo } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { Card, Tabs, Badge, Avatar, Btn, Meter, PageHead } from '../../components/UI.jsx'
import { api, API_ORIGIN, getAuthToken } from '../../utils/api.js'
import { tone } from '../../utils/recruiterData.js'

const TABS = [
  'All',
  'Applied',
  'Under Review',
  'Shortlisted',
  'Interview Scheduled',
  'Selected',
  'Hired',
  'Rejected'
]

export default function Applicants() {
  const { candidates = [], setCandidates, apps = [], jobs = [], refreshData } = useOutletContext()
  const [searchParams] = useSearchParams()

  const initialStage = searchParams.get('stage')
  const [tab, setTab] = useState(TABS.includes(initialStage) ? initialStage : 'All')
  const [jobFilter, setJobFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [adminApps, setAdminApps] = useState([])
  const [selectedKey, setSelectedKey] = useState(null)
  const [showAadhaar, setShowAadhaar] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [appStats, setAppStats] = useState(null)
  const [adminNotes, setAdminNotes] = useState('')
  const [interviewDate, setInterviewDate] = useState('')
  const [interviewTime, setInterviewTime] = useState('3:00 PM IST')
  const [interviewRound, setInterviewRound] = useState('Technical Round 1')
  const [interviewMode, setInterviewMode] = useState('Video')
  const [rejectionReason, setRejectionReason] = useState('')

  const loadAdminApplications = async () => {
    try {
      if (getAuthToken() && api.getAdminApplications) {
        const res = await api.getAdminApplications({ limit: 100 }).catch(() => null)
        if (res && Array.isArray(res.applications)) {
          setAdminApps(res.applications)
        }
        api.getApplicationStats().then(setAppStats).catch(() => {})
      } else {
        setAdminApps(Array.isArray(apps) ? apps : [])
      }
    } catch {
      setAdminApps(Array.isArray(apps) ? apps : [])
    }
  }

  useEffect(() => {
    loadAdminApplications()
  }, [apps.length])

  // Merge live applications from /job/application/admin/all + fallback candidate cards
  const records = useMemo(() => {
    const sourceApps = adminApps.length ? adminApps : apps
    const mappedApps = sourceApps.map((a) => {
      const matchedCand = candidates.find(
        (c) => String(c.id) === String(a.candidateId) ||
          (c.email && (a.email || a.candidateEmail) && c.email.toLowerCase() === (a.email || a.candidateEmail).toLowerCase())
      )
      return {
        key: `app-${a.id || a._id}`,
        applicationId: a.id || a._id,
        candidateId: matchedCand?.id || a.candidateId || null,
        name: a.fullName || a.candidateName || matchedCand?.name || '7CodeArena Candidate',
        email: a.email || a.candidateEmail || matchedCand?.email || '',
        phone: a.phone || matchedCand?.phone || '',
        role: a.role || matchedCand?.role || 'Applicant',
        company: a.company || '7CodeArena',
        jobId: a.jobId ?? a.job,
        status: a.status || 'Applied',
        college: a.college || matchedCand?.college || '',
        course: a.course || '',
        branch: a.branch || '',
        graduationYear: a.graduationYear || '',
        cgpa: a.cgpa ?? matchedCand?.cgpa ?? '',
        currentLocation: a.currentLocation || matchedCand?.location || '',
        dateOfBirth: a.dateOfBirth || '',
        aadhaarNumber: a.aadhaarNumber || '',
        isAppearingStudent: a.isAppearingStudent || '',
        github: a.github || matchedCand?.github || '',
        linkedin: a.linkedin || matchedCand?.linkedin || '',
        portfolio: a.portfolio || matchedCand?.portfolio || '',
        instagramUsername: a.instagramUsername || '',
        socialLinkedin: a.socialLinkedin || '',
        joinedWhatsappChannel: Boolean(a.joinedWhatsappChannel),
        eligibilityCode: a.eligibilityCode || '',
        eligibilityCodeUsed: Boolean(a.eligibilityCodeUsed),
        eligibilityBypassed: Boolean(a.eligibilityBypassed),
        coverLetter: a.coverLetter || a.coverNote || a.why || '',
        resume: a.resume || '',
        resumeUrl: a.resumeUrl || a.resumeFile?.url || '',
        currentPhotoUrl: a.currentPhotoUrl || a.currentPhotoFile?.url || '',
        adminNotes: a.adminNotes || '',
        rejectionReason: a.rejectionReason || '',
        interviewDate: a.interviewDate || '',
        appliedAt: a.appliedAt || a.applied || 'Recent',
        ai: matchedCand?.ai ?? null,
        skills: matchedCand?.skills || []
      }
    })

    // Include any candidates not yet represented in mappedApps
    const appEmails = new Set(mappedApps.map(m => m.email.toLowerCase()).filter(Boolean))
    const extraCands = candidates
      .filter(c => !c.email || !appEmails.has(c.email.toLowerCase()))
      .map(c => ({
        key: `cand-${c.id}`,
        applicationId: null,
        candidateId: c.id,
        name: c.name,
        email: c.email || '',
        phone: c.phone || '',
        role: c.role || 'Candidate',
        company: '7CodeArena',
        jobId: null,
        status: c.status === 'New' ? 'Applied' : (c.status || 'Applied'),
        college: c.college || '',
        course: '',
        branch: '',
        graduationYear: '',
        cgpa: c.cgpa || '',
        currentLocation: c.location || '',
        github: c.github || '',
        linkedin: c.linkedin || '',
        portfolio: c.portfolio || '',
        coverLetter: c.summary || '',
        ai: c.ai ?? null,
        skills: c.skills || [],
        appliedAt: 'Talent Pool'
      }))

    return [...mappedApps, ...extraCands]
  }, [adminApps, apps, candidates])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      const matchesTab = tab === 'All' || (r.status || '').toLowerCase() === tab.toLowerCase()
      const matchesJob = jobFilter === 'All' || String(r.jobId) === String(jobFilter)
      const matchesQ = !q || `${r.name} ${r.email} ${r.role} ${r.college} ${r.branch} ${r.applicationId || ''}`.toLowerCase().includes(q)
      return matchesTab && matchesJob && matchesQ
    })
  }, [records, tab, jobFilter, search])

  const activeItem = filtered.find((r) => r.key === selectedKey) || filtered[0] || null

  useEffect(() => {
    if (activeItem) {
      setAdminNotes(activeItem.adminNotes || '')
      setRejectionReason(activeItem.rejectionReason || '')
      setInterviewDate(
        activeItem.interviewDate && typeof activeItem.interviewDate === 'string'
          ? activeItem.interviewDate.slice(0, 10)
          : ''
      )
      setShowAadhaar(false)
    }
  }, [activeItem?.key])

  const act = async (status) => {
    if (!activeItem) return
    if (status === 'Rejected' && !window.confirm(`Reject application from ${activeItem.name}?`)) return
    if (activeItem.applicationId) {
      setAdminApps(prev => prev.map(a =>
        (a.id || a._id) === activeItem.applicationId
          ? { ...a, status, adminNotes, rejectionReason, interviewDate }
          : a
      ))
      await api.updateJobApplicationStatus(activeItem.applicationId, status, {
        ...(adminNotes ? { adminNotes } : {}),
        ...(interviewDate ? { interviewDate } : {}),
        ...(status === 'Rejected' && rejectionReason ? { rejectionReason } : {})
      }).catch(() => api.updateApplication(activeItem.applicationId, { status, adminNotes, rejectionReason, interviewDate }).catch(() => {}))
    }
    if (status === 'Interview Scheduled') {
      await api.scheduleInterview({
        candidateId: activeItem.candidateId || 1,
        applicationId: activeItem.applicationId || null,
        name: activeItem.name,
        role: activeItem.role || 'Candidate',
        jobTitle: activeItem.role || 'Candidate',
        company: activeItem.company || '7CodeArena',
        date: interviewDate || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        time: interviewTime || '3:00 PM IST',
        round: interviewRound || 'Technical Round 1',
        mode: interviewMode || 'Video',
        notes: adminNotes || ''
      }).catch(() => {})
    }
    if (activeItem.candidateId && setCandidates) {
      setCandidates(prev => prev.map(x => (x.id === activeItem.candidateId ? { ...x, status } : x)))
    }
    if (refreshData) refreshData()
    setFeedback(
      status === 'Interview Scheduled'
        ? `Interview scheduled for ${activeItem.name} (${interviewRound}).`
        : `${activeItem.name} status updated to "${status}".`
    )
    setTimeout(() => setFeedback(''), 3500)
  }

  const handleDeleteApp = async () => {
    if (!activeItem?.applicationId) return
    if (!window.confirm(`Permanently delete application from ${activeItem.name}?`)) return
    try {
      await api.deleteAdminApplication(activeItem.applicationId)
      setAdminApps(prev => prev.filter(a => (a.id || a._id) !== activeItem.applicationId))
      if (refreshData) refreshData()
      setFeedback(`Deleted application ${activeItem.applicationId}.`)
      setTimeout(() => setFeedback(''), 3500)
    } catch (err) {
      setFeedback(err.message || 'Could not delete application.')
    }
  }

  const skillEntries = activeItem?.skills
    ? (Array.isArray(activeItem.skills) ? activeItem.skills.map(s => [s, 85]) : Object.entries(activeItem.skills))
    : []

  const maskAadhaar = (val) => {
    if (!val) return 'Not provided'
    if (showAadhaar) return val
    return `•••• •••• ${String(val).slice(-4)}`
  }

  return (
    <>
      <PageHead title="Applications Review" sub="Inspect 7CodeArena applicant profiles, academic/Aadhaar/community verification & update stages">
        <div className="row wrap" style={{ gap: 8 }}>
          {appStats && (
            <Badge tone="ok">
              Total: {appStats.total} · Shortlisted: {appStats.byStatus?.Shortlisted || 0}
            </Badge>
          )}
          <select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter by Job">
            <option value="All">All Jobs</option>
            {jobs.map(j => (
              <option key={j.id || j._id} value={j.id || j._id}>{j.title}</option>
            ))}
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, college, email..."
            style={{ minWidth: 200 }}
          />
        </div>
      </PageHead>

      {feedback && <p className="toast" role="status" style={{ marginBottom: 12 }}>{feedback}</p>}

      <div className="split">
        <Card>
          <Tabs items={TABS} value={tab} onChange={setTab} />
          <div className="stack" style={{ marginTop: 8, maxHeight: '68vh', overflowY: 'auto' }}>
            {filtered.map((x) => (
              <button
                key={x.key}
                type="button"
                className={'li pick' + (activeItem?.key === x.key ? ' on' : '')}
                onClick={() => setSelectedKey(x.key)}
              >
                <Avatar name={x.name} />
                <span className="grow" style={{ textAlign: 'left' }}>
                  <b>{x.name}</b>
                  <span className="muted block" style={{ fontSize: 12 }}>
                    {x.role} {x.college ? `· ${x.college}` : ''}
                  </span>
                </span>
                <div className="row" style={{ gap: 4 }}>
                  {x.eligibilityCodeUsed && <Badge tone="info">Code</Badge>}
                  <Badge tone={tone[x.status] || (x.status === 'Shortlisted' || x.status === 'Hired' || x.status === 'Selected' ? 'ok' : x.status === 'Rejected' ? 'bad' : 'info')}>
                    {x.status}
                  </Badge>
                </div>
              </button>
            ))}
            {!filtered.length && <p className="empty">No applications match this filter.</p>}
          </div>
        </Card>

        {activeItem && (
          <Card>
            <div className="row between wrap" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 12 }}>
                {activeItem.currentPhotoUrl ? (
                  <img
                    src={`${API_ORIGIN}${activeItem.currentPhotoUrl}`}
                    alt={activeItem.name}
                    style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', border: '2px solid #DDE3E8' }}
                  />
                ) : (
                  <Avatar name={activeItem.name} />
                )}
                <div>
                  <h2 style={{ margin: 0 }}>{activeItem.name}</h2>
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    {activeItem.role} · {activeItem.email} {activeItem.phone ? `· ${activeItem.phone}` : ''}
                  </span>
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {activeItem.applicationId && <Badge>{activeItem.applicationId}</Badge>}
                <Badge tone={tone[activeItem.status] || 'ok'}>{activeItem.status}</Badge>
              </div>
            </div>

            {/* Academic & Identity Snapshot */}
            <div className="grid2" style={{ marginTop: 12, gap: 10, padding: 12, borderRadius: 10, background: '#F8FAFC', border: '1px solid #EAEEF2' }}>
              <div>
                <div className="lbl" style={{ marginBottom: 4 }}>Education & Campus</div>
                <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                  <div><strong>College:</strong> {activeItem.college || '—'}</div>
                  <div><strong>Degree / Branch:</strong> {[activeItem.course, activeItem.branch].filter(Boolean).join(' · ') || '—'}</div>
                  <div><strong>Batch / CGPA:</strong> {activeItem.graduationYear || '—'} · CGPA {activeItem.cgpa || '—'}</div>
                  <div><strong>Appearing Student:</strong> {activeItem.isAppearingStudent ? activeItem.isAppearingStudent.toUpperCase() : '—'}</div>
                </div>
              </div>
              <div>
                <div className="lbl" style={{ marginBottom: 4 }}>Identity & 7CodeArena Verification</div>
                <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                  <div>
                    <strong>Aadhaar:</strong> {maskAadhaar(activeItem.aadhaarNumber)}{' '}
                    {activeItem.aadhaarNumber && (
                      <button type="button" onClick={() => setShowAadhaar(v => !v)} style={{ border: 0, background: 'none', color: '#3A0F34', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                        {showAadhaar ? 'Hide' : 'Show'}
                      </button>
                    )}
                  </div>
                  <div><strong>Location:</strong> {activeItem.currentLocation || '—'}</div>
                  <div><strong>Instagram:</strong> {activeItem.instagramUsername || '—'} · <strong>WhatsApp:</strong> {activeItem.joinedWhatsappChannel ? 'Joined ✓' : 'No'}</div>
                  <div>
                    <strong>Eligibility Code:</strong>{' '}
                    {activeItem.eligibilityCode ? `${activeItem.eligibilityCode} (${activeItem.eligibilityBypassed ? 'Verified' : 'Submitted'})` : 'Standard Arena Level'}
                  </div>
                </div>
              </div>
            </div>

            {skillEntries.length > 0 && (
              <>
                <p className="lbl" style={{ marginTop: 12 }}>Skill Match</p>
                {skillEntries.map(([k, v]) => <Meter key={k} label={k} value={v} />)}
              </>
            )}

            {activeItem.coverLetter && (
              <div style={{ marginTop: 10 }}>
                <p className="lbl">Cover Note / Fit Statement</p>
                <p style={{ fontSize: 13, color: '#344054', background: '#F9FAFB', padding: 10, borderRadius: 8 }}>{activeItem.coverLetter}</p>
              </div>
            )}

            <p className="lbl" style={{ marginTop: 10 }}>Links & Uploaded Files</p>
            <div className="row wrap" style={{ gap: 6 }}>
              {activeItem.github && <a className="rc-btn sm" href={activeItem.github} target="_blank" rel="noreferrer">GitHub</a>}
              {(activeItem.linkedin || activeItem.socialLinkedin) && (
                <a className="rc-btn sm" href={activeItem.linkedin || activeItem.socialLinkedin} target="_blank" rel="noreferrer">LinkedIn</a>
              )}
              {activeItem.portfolio && <a className="rc-btn sm" href={activeItem.portfolio} target="_blank" rel="noreferrer">Portfolio</a>}
              {activeItem.resumeUrl ? (
                <a className="rc-btn sm primary" href={`${API_ORIGIN}${activeItem.resumeUrl}`} target="_blank" rel="noreferrer">
                  View Resume ({activeItem.resume || 'PDF'})
                </a>
              ) : (
                <Btn v="sm">{activeItem.resume || 'Resume PDF'}</Btn>
              )}
              {activeItem.currentPhotoUrl && (
                <a className="rc-btn sm" href={`${API_ORIGIN}${activeItem.currentPhotoUrl}`} target="_blank" rel="noreferrer">
                  Current Photo
                </a>
              )}
            </div>

            <div className="stack" style={{ gap: 8, marginTop: 12 }}>
              <input
                type="text"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Recruiter admin notes (saved on status update)"
              />
              <div className="row wrap" style={{ gap: 8 }}>
                <input
                  type="date"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  aria-label="Interview date"
                />
                <input
                  type="text"
                  value={interviewTime}
                  onChange={(e) => setInterviewTime(e.target.value)}
                  placeholder="Time (e.g. 3:00 PM IST)"
                  aria-label="Interview time"
                  style={{ width: 140 }}
                />
                <input
                  type="text"
                  value={interviewRound}
                  onChange={(e) => setInterviewRound(e.target.value)}
                  placeholder="Round (e.g. Technical Round 1)"
                  aria-label="Interview round"
                  style={{ flex: 1 }}
                />
                <select value={interviewMode} onChange={(e) => setInterviewMode(e.target.value)} aria-label="Interview mode">
                  <option value="Video">Video</option>
                  <option value="In-person">In-person</option>
                  <option value="Phone">Phone</option>
                </select>
              </div>
              <input
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Rejection reason (optional if rejecting)"
              />
            </div>

            <div className="row between wrap" style={{ gap: 8, marginTop: 12 }}>
              {activeItem.applicationId && (
                <Btn v="sm danger" onClick={handleDeleteApp}>Delete Application</Btn>
              )}
              <div className="row wrap" style={{ gap: 6, marginLeft: 'auto' }}>
                <Btn v="sm" onClick={() => act('Under Review')}>Under Review</Btn>
                <Btn v="sm danger" onClick={() => act('Rejected')}>Reject</Btn>
                <Btn v="sm" onClick={() => act('Interview Scheduled')}>Schedule Interview</Btn>
                <Btn v="sm" onClick={() => act('Selected')}>Selected</Btn>
                <Btn v="sm" onClick={() => act('Hired')}>Hired</Btn>
                <Btn v="sm primary" onClick={() => act('Shortlisted')}>Shortlist</Btn>
              </div>
            </div>
          </Card>
        )}
      </div>
    </>
  )
}
