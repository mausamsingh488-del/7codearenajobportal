import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Btn, Status, Tabs, Empty } from '../components/UI.jsx'
import { api, API_ORIGIN } from '../utils/api.js'

export function Documents() {
  const { profile, apps = [] } = useOutletContext() || {}
  const [resumes, setResumes] = useState([])
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [loadError, setLoadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6

  const loadResumes = () => {
    if (!api.getAuthToken?.()) {
      setResumes([])
      setLoading(false)
      return
    }
    setLoading(true)
    api.getResumes()
      .then((list) => {
        setResumes(Array.isArray(list) ? list : [])
        setLoadError('')
      })
      .catch((err) => {
        setLoadError(err.message || 'Could not load uploaded resumes.')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadResumes()
  }, [])

  const notify = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3500)
  }

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      notify('Resume file must be 5 MB or less.')
      return
    }
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('resume', file)
      formData.append('name', file.name)
      const created = await api.uploadResumeFile(formData)
      if (created) {
        setResumes((prev) => [...prev, created])
      }
      notify(`Uploaded "${file.name}".`)
    } catch (err) {
      notify(err.message || 'Resume upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleMakeDefault = async (item) => {
    try {
      await api.setDefaultResume(item.id)
      setResumes((prev) => prev.map((r) => ({ ...r, isDefault: r.id === item.id })))
      notify(`"${item.name}" is now your default resume.`)
    } catch (err) {
      notify(err.message || 'Could not update default resume.')
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete resume "${item.name}"?`)) return
    try {
      await api.deleteResume(item.id)
      setResumes((prev) => prev.filter((r) => r.id !== item.id))
      notify(`Deleted "${item.name}".`)
    } catch (err) {
      notify(err.message || 'Could not delete resume.')
    }
  }

  const handlePreview = async (item) => {
    if (item.fileUrl) {
      try {
        await api.downloadAuthorizedFile(item.fileUrl)
      } catch (err) {
        notify(err.message || 'Could not preview resume file.')
      }
    } else {
      notify('Upload a new PDF/DOCX file to preview it directly in browser.')
    }
  }

  const checklistItems = [
    { label: 'Contact & headline details', done: Boolean(profile?.name && profile?.email) },
    { label: 'Education details', done: Boolean(profile?.education?.college) },
    { label: 'Technical skills (3+)', done: Array.isArray(profile?.skills) && profile.skills.length >= 3 },
    { label: 'GitHub or LinkedIn links', done: Boolean(profile?.links?.github || profile?.links?.linkedin) },
    { label: 'At least one resume uploaded', done: resumes.length > 0 }
  ]

  const filteredResumes = resumes.filter((r) => {
    const q = searchQ.trim().toLowerCase()
    return !q || `${r.name || ''} ${r.uploaded || ''}`.toLowerCase().includes(q)
  })
  const totalPages = Math.max(1, Math.ceil(filteredResumes.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedResumes = filteredResumes.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <>
      <PageHead title="Resume and documents" sub="Upload and manage resumes used across your applications">
        <input
          type="search"
          value={searchQ}
          onChange={(e) => { setSearchQ(e.target.value); setPage(1) }}
          placeholder="Search documents..."
          aria-label="Search uploaded documents"
          style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
        />
      </PageHead>
      {loadError && <div className="rc-badge bad" role="alert" style={{ marginBottom: 10 }}>{loadError}</div>}
      {notice && <p className="toast" role="status">{notice}</p>}
      <Card
        title="Resumes"
        action={
          <label className="btn primary" style={{ cursor: 'pointer' }}>
            {uploading ? 'Uploading...' : 'Upload resume'}
            <input type="file" accept=".pdf,.doc,.docx,.txt" className="sr" onChange={handleUpload} disabled={uploading} />
          </label>
        }
      >
        <p className="muted">PDF, DOC or DOCX up to 5 MB.</p>
        {!api.getAuthToken?.() ? (
          <Empty>Sign in to upload and manage your personal resumes.</Empty>
        ) : loading ? (
          <p className="muted">Loading uploaded resumes...</p>
        ) : filteredResumes.length === 0 ? (
          <Empty>No matching resumes found. Upload your PDF or DOCX resume to apply faster.</Empty>
        ) : (
          <>
            {pagedResumes.map((r) => (
              <div className="li" key={r.id || r.name}>
                <div className="grow">
                  <b>{r.name}</b>
                  <div className="muted">
                    {r.size || '—'} · Uploaded {r.uploaded || 'Recently'}
                  </div>
                </div>
                {r.isDefault ? (
                  <span className="badge ok"><b aria-hidden="true">✓</b>Default</span>
                ) : (
                  <Btn v="sm" onClick={() => handleMakeDefault(r)}>Make default</Btn>
                )}
                <Btn v="sm" onClick={() => handlePreview(r)}>Preview</Btn>
                <Btn v="sm danger" onClick={() => handleDelete(r)}>Delete</Btn>
              </div>
            ))}
            {totalPages > 1 && (
              <div className="row between items-center" style={{ marginTop: 10, fontSize: 12 }}>
                <span className="muted">Page {safePage} of {totalPages}</span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                  <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
      <div className="grid2">
        <Card title="Application history files">
          {apps.length === 0 ? (
            <Empty>Resumes submitted with job applications appear here.</Empty>
          ) : (
            apps.slice(0, 5).map((a) => (
              <div className="li" key={a.id}>
                <div className="grow">
                  <b>{a.resume || 'Submitted Resume'}</b>
                  <div className="muted">{a.role || 'Job Application'} · {a.applied || 'Recent'}</div>
                </div>
                <Status s={a.status || 'Applied'} />
              </div>
            ))
          )}
        </Card>
        <Card title="Resume readiness checklist">
          <ul className="check">
            {checklistItems.map((item) => (
              <li key={item.label} className={item.done ? '' : 'todo'}>{item.label}</li>
            ))}
          </ul>
          <p className="muted">Checklist updates dynamically from your live Candidate Profile and uploaded resumes.</p>
        </Card>
      </div>
    </>
  )
}

export function Certificates() {
  const [tab, setTab] = useState('Assessments')
  const [assessments, setAssessments] = useState([])
  const [liveSubs, setLiveSubs] = useState([])
  const [questions, setQuestions] = useState([])
  const [activeTest, setActiveTest] = useState(null)
  const [answers, setAnswers] = useState({})
  const [codeAnswer, setCodeAnswer] = useState('')
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6

  const loadData = async () => {
    if (!api.getAuthToken?.()) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [testsRes, subsRes] = await Promise.all([
        api.getAssessments({ page: 1, limit: 50 }),
        api.getMySubmissions({ page: 1, limit: 50 })
      ])
      setAssessments(Array.isArray(testsRes) ? testsRes : (testsRes?.assessments || []))
      setLiveSubs(Array.isArray(subsRes) ? subsRes : (subsRes?.submissions || []))
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load assessments and credentials.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const startAssessment = async (test) => {
    setError('')
    setAnswers({})
    setCodeAnswer('')
    try {
      const qs = await api.getAssessmentQuestions({ testId: test.id, limit: 20 })
      const qList = Array.isArray(qs) ? qs : (qs?.questions || [])
      setQuestions(qList)
      setActiveTest(test)
    } catch (err) {
      setError(err.message || 'Could not load assessment questions.')
    }
  }

  const handleSubmitAttempt = async (e) => {
    e.preventDefault()
    if (!activeTest || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const created = await api.submitAssessment({
        testId: activeTest.id,
        testTitle: activeTest.title,
        answers,
        code: codeAnswer,
        tabSwitches: 0
      })
      setLiveSubs(prev => [created, ...prev])
      setNotice(`Assessment "${activeTest.title}" submitted! Score: ${created.score ?? '—'}% (${created.status || 'Completed'}).`)
      setActiveTest(null)
      setTab('My Results')
      setTimeout(() => setNotice(''), 5000)
    } catch (err) {
      setError(err.message || 'Could not submit assessment attempt.')
    } finally {
      setSubmitting(false)
    }
  }

  const q = searchQ.trim().toLowerCase()
  const filteredAssessments = assessments.filter((a) =>
    !q || `${a.title || ''} ${a.job || ''} ${a.employer || ''}`.toLowerCase().includes(q)
  )
  const filteredSubs = liveSubs.filter((s) => {
    if (tab === 'Verified' && s.status !== 'Passed' && s.status !== 'Evaluated' && s.flags !== 'Clean') return false
    return !q || `${s.testTitle || ''} ${s.testId || ''} ${s.status || ''}`.toLowerCase().includes(q)
  })

  const activeItems = tab === 'Assessments' ? filteredAssessments : filteredSubs
  const totalPages = Math.max(1, Math.ceil(activeItems.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedItems = activeItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <>
      <PageHead title="Certificates & Skill Assessments" sub="Take live skill evaluations and view your verified credentials">
        <input
          type="search"
          value={searchQ}
          onChange={(e) => { setSearchQ(e.target.value); setPage(1) }}
          placeholder="Search assessments or credentials..."
          aria-label="Search assessments"
          style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
        />
      </PageHead>
      {error && <div className="rc-badge bad" role="alert" style={{ marginBottom: 10 }}>{error}</div>}
      {notice && <p className="toast" role="status">{notice}</p>}

      {activeTest ? (
        <Card title={`Taking: ${activeTest.title}`}>
          <p className="muted" style={{ marginBottom: 12 }}>
            {activeTest.employer || '7CodeArena'} · {activeTest.mins || 45} mins · {activeTest.type || 'Technical'}
          </p>
          <form onSubmit={handleSubmitAttempt} className="stack" style={{ gap: 14 }}>
            {questions.slice(0, 6).map((item, idx) => {
              const qKey = String(item.id || idx)
              const opts = Array.isArray(item.opts)
                ? item.opts
                : (Array.isArray(item.options) ? item.options : (Array.isArray(item.o) ? item.o : []))
              return (
                <div key={qKey} style={{ padding: 12, borderRadius: 10, border: '1px solid #EAEEF2', background: '#FAFAFC' }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>
                    Q{idx + 1}. {item.q || item.prompt || item.title}
                  </div>
                  {opts.length > 0 ? (
                    <div className="stack" style={{ gap: 6 }}>
                      {opts.map((opt, optIdx) => (
                        <label key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                          <input
                            type="radio"
                            name={`q-${qKey}`}
                            value={String(optIdx)}
                            checked={String(answers[qKey] ?? '') === String(optIdx)}
                            onChange={(e) => setAnswers(prev => ({ ...prev, [qKey]: e.target.value }))}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <input
                      value={answers[qKey] || ''}
                      onChange={(e) => setAnswers(prev => ({ ...prev, [qKey]: e.target.value }))}
                      placeholder="Your answer..."
                    />
                  )}
                </div>
              )
            })}
            <div>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 13, marginBottom: 6 }}>
                Coding / Solution Scratchpad (Optional)
              </label>
              <textarea
                rows="4"
                value={codeAnswer}
                onChange={(e) => setCodeAnswer(e.target.value)}
                placeholder="Write your algorithm, complexity notes, or implementation..."
                style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #D0D5DD', fontFamily: 'monospace' }}
              />
            </div>
            <div className="row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setActiveTest(null)}>Cancel</Btn>
              <Btn v="primary" type="submit" disabled={submitting}>
                {submitting ? 'Grading & Submitting...' : 'Submit Assessment'}
              </Btn>
            </div>
          </form>
        </Card>
      ) : (
        <Card>
          <Tabs
            items={['Assessments', 'My Results', 'Verified']}
            value={tab}
            onChange={(next) => { setTab(next); setPage(1) }}
          />
          {!api.getAuthToken?.() ? (
            <Empty>Sign in to take skill assessments and view your verified credentials.</Empty>
          ) : loading ? (
            <p className="muted">Loading skill assessments and results...</p>
          ) : pagedItems.length === 0 ? (
            <Empty>
              {tab === 'Assessments'
                ? 'No matching skill assessments available right now.'
                : 'No completed assessment credentials yet. Switch to Assessments to take a test.'}
            </Empty>
          ) : tab === 'Assessments' ? (
            <>
              {pagedItems.map((test) => {
                const alreadyTaken = liveSubs.some((s) => String(s.testId) === String(test.id))
                return (
                  <div className="li" key={test.id}>
                    <div className="grow">
                      <b>{test.title}</b>
                      <div className="muted">
                        {test.employer || '7CodeArena'} · {test.type || 'Technical'} · {test.mins || 45} mins · Role: {test.job || 'Engineering'}
                      </div>
                    </div>
                    <Status s={alreadyTaken ? 'Completed' : (test.status || 'Active')} />
                    <Btn v={alreadyTaken ? 'sm' : 'sm primary'} onClick={() => startAssessment(test)}>
                      {alreadyTaken ? 'Retake Test' : 'Take Assessment'}
                    </Btn>
                  </div>
                )
              })}
              {totalPages > 1 && (
                <div className="row between items-center" style={{ marginTop: 10, fontSize: 12 }}>
                  <span className="muted">Page {safePage} of {totalPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {pagedItems.map((s) => (
                <div className="li" key={s.id}>
                  <div className="grow">
                    <b>{s.testTitle || `Assessment ${s.testId || s.id}`}</b>
                    <div className="muted">
                      Score {s.score ?? '—'}% · Integrity: {s.flags || 'Clean'} · Submitted {s.date || 'Recent'}
                    </div>
                  </div>
                  <Status s={s.status || 'Completed'} />
                </div>
              ))}
              {totalPages > 1 && (
                <div className="row between items-center" style={{ marginTop: 10, fontSize: 12 }}>
                  <span className="muted">Page {safePage} of {totalPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      )}
    </>
  )
}
