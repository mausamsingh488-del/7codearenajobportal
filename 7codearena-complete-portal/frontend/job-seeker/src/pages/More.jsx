import { useState, useEffect } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { Card, PageHead, Progress, Tabs, Toggle, Field, Btn, Status, Table, Empty } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export function Guidance() {
  const navigate = useNavigate()
  const { profile } = useOutletContext() || {}
  const [done, setDone] = useState([0])
  const [overview, setOverview] = useState(null)

  useEffect(() => {
    api.getSeekerOverview().then(setOverview).catch(() => {})
  }, [])

  const roadmapSteps = [
    'Complete your profile details',
    'Add 2+ verified portfolio projects',
    'Analyze & optimize resume ATS score',
    'Apply to matching verified roles'
  ]

  const currentSkills = Array.isArray(overview?.profileSummary?.skills) && overview.profileSummary.skills.length
    ? overview.profileSummary.skills
    : (Array.isArray(profile?.skills) ? profile.skills : [])
  const missingSkills = Array.isArray(overview?.recommendedSkillsToLearn) ? overview.recommendedSkillsToLearn : []

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Career guidance" sub="Live skill-gap insights derived from your profile and active 7CodeArena roles" />
      <div className="grid2">
        <Card title="Skill-gap map">
          {currentSkills.length === 0 && missingSkills.length === 0 ? (
            <Empty>Add skills in My Profile to view your personalized skill-gap analysis.</Empty>
          ) : (
            <div className="stack">
              {currentSkills.slice(0, 4).map((sk) => (
                <div key={sk} className="stack">
                  <span>{sk} · Strong Match</span>
                  <Progress value={90} label={`${sk} proficiency`} />
                </div>
              ))}
              {missingSkills.slice(0, 3).map((item) => (
                <div key={item.skill} className="stack">
                  <span>{item.skill} · Requested in {item.demandCount} jobs</span>
                  <Progress value={30} label={`${item.skill} target`} />
                </div>
              ))}
            </div>
          )}
          <p className="muted">Update your verified skills anytime in My Profile to recalculate job match scores.</p>
        </Card>

        <Card title="Your roadmap">
          {roadmapSteps.map((stepLabel, i) => (
            <label className="toggle" key={stepLabel}>
              <span>{stepLabel}</span>
              <input
                type="checkbox"
                checked={done.includes(i)}
                onChange={() => setDone(done.includes(i) ? done.filter((x) => x !== i) : [...done, i])}
              />
            </label>
          ))}
          <Progress value={Math.round((done.length / roadmapSteps.length) * 100)} label="Roadmap progress" />
        </Card>
      </div>

      <Card title="Preparation tools">
        <div className="row wrap" style={{ gap: 8 }}>
          <Btn v="primary" onClick={() => navigate('/smart-matches')}>AI Career &amp; Mock Interview</Btn>
          <Btn onClick={() => navigate('/resume-studio')}>ATS Resume Analyzer</Btn>
          <Btn onClick={() => navigate('/jobs')}>Browse Matching Jobs</Btn>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Recommendations reflect real skill demand across active job postings on 7CodeArena.
        </p>
      </Card>
    </div>
  )
}

export function Settings() {
  const { currentUser, userProfile, changePassword } = useAuth()
  const [tab, setTab] = useState('Account')
  const [form, setForm] = useState({ name: '', email: '', phone: '', preferredRoles: '' })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' })
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.getProfile().then((prof) => {
      setForm({
        name: prof?.name || userProfile?.name || currentUser?.displayName || '',
        email: prof?.email || userProfile?.email || currentUser?.email || '',
        phone: prof?.phone || '',
        preferredRoles: prof?.headline || 'Full Stack Developer'
      })
    }).catch(() => {})
  }, [currentUser, userProfile])

  const notify = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3500)
  }

  const saveAccount = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await api.updateProfile({ name: form.name, email: form.email, phone: form.phone, headline: form.preferredRoles })
      notify('Account settings saved.')
    } catch (err) {
      notify(err.message || 'Could not update settings.')
    } finally {
      setSaving(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()
    if (!pwForm.newPassword || pwForm.newPassword.length < 6) {
      notify('New password must be at least 6 characters.')
      return
    }
    try {
      await changePassword(pwForm.currentPassword, pwForm.newPassword)
      setPwForm({ currentPassword: '', newPassword: '' })
      notify('Password updated successfully.')
    } catch (err) {
      notify(err.message || 'Could not update password.')
    }
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Settings" sub="Account details, privacy controls and notification preferences" />
      {notice && <p className="toast" role="status">{notice}</p>}
      <Card>
        <Tabs items={['Account', 'Privacy & security', 'Preferences']} value={tab} onChange={setTab} />
        {tab === 'Account' && (
          <form onSubmit={saveAccount} className="form">
            <Field label="Full Name">
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label="Email">
              <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required />
            </Field>
            <Field label="Mobile">
              <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+91 ..." />
            </Field>
            <Field label="Target Headline">
              <input value={form.preferredRoles} onChange={e => setForm({ ...form, preferredRoles: e.target.value })} />
            </Field>
            <div className="wide row end">
              <Btn v="primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Account Details'}</Btn>
            </div>
          </form>
        )}
        {tab === 'Privacy & security' && (
          <div className="stack">
            <Toggle label="Show my public portfolio to verified recruiters" on />
            <Toggle label="Allow recruiters to send interview invites" on />
            <form onSubmit={handlePasswordChange} className="form" style={{ marginTop: 8 }}>
              <Field label="Current Password">
                <input type="password" value={pwForm.currentPassword} onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
              </Field>
              <Field label="New Password">
                <input type="password" value={pwForm.newPassword} onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })} />
              </Field>
              <div className="wide row end">
                <Btn type="submit">Update Password</Btn>
              </div>
            </form>
          </div>
        )}
        {tab === 'Preferences' && (
          <div className="stack">
            <Toggle label="Email job alerts" on />
            <Toggle label="In-app application status updates" on />
            <Toggle label="Interview reminder alerts" on />
          </div>
        )}
      </Card>
    </div>
  )
}

export function Help() {
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ category: 'Applications', subject: '', desc: '' })

  useEffect(() => {
    api.getTickets()
      .then((list) => { if (Array.isArray(list)) setTickets(list) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const submitTicket = async (e) => {
    e.preventDefault()
    if (!form.subject.trim()) return
    setSubmitting(true)
    try {
      const created = await api.createTicket(form)
      setTickets((prev) => [created, ...prev])
      setForm({ category: 'Applications', subject: '', desc: '' })
      setNotice(`Support ticket "${created.id || 'New'}" submitted.`)
      setTimeout(() => setNotice(''), 4000)
    } catch (err) {
      setNotice(err.message || 'Could not submit support ticket.')
    } finally {
      setSubmitting(false)
    }
  }

  const faqs = [
    ['How do I apply for a job?', 'Open any verified job in Find Jobs, choose View & Apply, select your uploaded resume, and submit.'],
    ['How is my ATS & match score calculated?', 'Match scores compare your My Profile technical skills, preferred location, and resume completeness with live job requirements.'],
    ['Who can see my uploaded documents?', 'Only verified recruiters for roles you explicitly apply to can view your submitted resume.']
  ]

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Help and support" sub="Guides, FAQs and live support ticket tracking" />
      {notice && <p className="toast" role="status">{notice}</p>}
      <Card title="Frequently asked questions">
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p className="muted">{a}</p>
          </details>
        ))}
      </Card>
      <div className="grid2">
        <Card title="Raise a ticket">
          <form onSubmit={submitTicket} className="form one">
            <Field label="Category">
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                <option>Applications</option>
                <option>Assessments</option>
                <option>Account</option>
                <option>Report Fraudulent Job</option>
              </select>
            </Field>
            <Field label="Subject">
              <input value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="Briefly describe your issue" required />
            </Field>
            <Field label="Details">
              <textarea rows="3" value={form.desc} onChange={e => setForm({ ...form, desc: e.target.value })} placeholder="Include application ID or job title if relevant..." />
            </Field>
            <Btn v="primary" type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit ticket'}
            </Btn>
          </form>
        </Card>
        <Card title="Ticket history">
          {loading ? (
            <p className="muted">Loading tickets...</p>
          ) : tickets.length === 0 ? (
            <Empty>No support tickets submitted yet.</Empty>
          ) : (
            <Table
              cols={['Ticket', 'Subject', 'Status']}
              rows={tickets.map((t) => [t.id, t.subject, <Status key={t.id} s={t.status || 'Open'} />])}
            />
          )}
        </Card>
      </div>
    </div>
  )
}
