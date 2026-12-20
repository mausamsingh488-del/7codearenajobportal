import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Btn, Status, Tabs, Empty } from '../components/UI.jsx'
import { api, API_ORIGIN } from '../utils/api.js'

export function Documents() {
  const { profile, apps = [] } = useOutletContext() || {}
  const [resumes, setResumes] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState('')

  const loadResumes = () => {
    setLoading(true)
    api.getResumes()
      .then((list) => {
        if (Array.isArray(list)) setResumes(list)
      })
      .catch(() => {})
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

  const handlePreview = (item) => {
    if (item.fileUrl) {
      window.open(`${API_ORIGIN}${item.fileUrl}`, '_blank', 'noopener,noreferrer')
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

  return (
    <>
      <PageHead title="Resume and documents" sub="Upload and manage resumes used across your applications" />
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
        {loading ? (
          <p className="muted">Loading uploaded resumes...</p>
        ) : resumes.length === 0 ? (
          <Empty>No resumes uploaded yet. Upload your PDF or DOCX resume to apply faster.</Empty>
        ) : (
          resumes.map((r) => (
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
          ))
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
  const [tab, setTab] = useState('All')
  const { submissions = [] } = useOutletContext() || {}
  const [liveSubs, setLiveSubs] = useState(submissions)

  useEffect(() => {
    api.getSubmissions()
      .then((data) => {
        if (Array.isArray(data)) setLiveSubs(data)
      })
      .catch(() => {})
  }, [])

  return (
    <>
      <PageHead title="Certificates & Verified Assessments" sub="Verified evaluation credentials earned on 7CodeArena" />
      <Card>
        <Tabs items={['All', 'Verified']} value={tab} onChange={setTab} />
        {liveSubs.length === 0 ? (
          <Empty>No completed assessment credentials yet.</Empty>
        ) : (
          liveSubs
            .filter((s) => tab === 'All' || s.status === 'Evaluated' || s.flags === 'Clean')
            .map((s) => (
              <div className="li" key={s.id}>
                <div className="grow">
                  <b>Assessment {s.testId || s.id}</b>
                  <div className="muted">Score {s.score ?? '—'}% · Submitted {s.date || 'Recent'}</div>
                </div>
                <Status s={s.status || 'Evaluated'} />
              </div>
            ))
        )}
      </Card>
    </>
  )
}
