import { useState, useEffect } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { FEATURE_FLAGS } from '../config/featureFlags.js'
import { Card, PageHead, Progress, Tabs, Toggle, Field, Btn, Status, Table, Empty } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export function Guidance() {
  const navigate = useNavigate()
  const { profile } = useOutletContext() || {}
  const [done, setDone] = useState([0])
  const [overview, setOverview] = useState(null)

  useEffect(() => {
    if (!api.getAuthToken?.()) return
    api.getSeekerOverview().then(setOverview).catch(() => {})
    api.getPreferences().then((res) => {
      const p = res?.preferences || res
      if (Array.isArray(p?.guidanceRoadmap)) setDone(p.guidanceRoadmap)
    }).catch(() => {})
  }, [])

  const toggleRoadmapStep = async (i) => {
    const prev = done
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]
    setDone(next)
    if (api.getAuthToken?.()) {
      try {
        await api.updatePreferences({ guidanceRoadmap: next })
      } catch {
        setDone(prev)
      }
    }
  }

  const roadmapSteps = [
    'Complete your profile details',
    'Add 2+ verified portfolio projects',
    FEATURE_FLAGS.SHOW_RESUME_STUDIO
      ? 'Analyze & optimize resume ATS score'
      : 'Upload your latest resume in Documents & Files',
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
                onChange={() => toggleRoadmapStep(i)}
              />
            </label>
          ))}
          <Progress value={Math.round((done.length / roadmapSteps.length) * 100)} label="Roadmap progress" />
        </Card>
      </div>

      <Card title="Preparation tools">
        <div className="row wrap" style={{ gap: 8 }}>
          <Btn v="primary" onClick={() => navigate('/smart-matches')}>AI Career &amp; Mock Interview</Btn>
          {FEATURE_FLAGS.SHOW_RESUME_STUDIO && (
            <Btn onClick={() => navigate('/resume-studio')}>ATS Resume Analyzer</Btn>
          )}
          <Btn onClick={() => navigate('/certificates')}>Verified Skill Assessments</Btn>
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
  const [prefs, setPrefs] = useState({
    emailAlerts: true,
    inAppUpdates: true,
    interviewReminders: true,
    publicPortfolioVisible: true,
    allowRecruiterInvites: true
  })
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!api.getAuthToken?.()) return
    api.getProfile().then((prof) => {
      setForm({
        name: prof?.name || userProfile?.name || currentUser?.displayName || '',
        email: prof?.email || userProfile?.email || currentUser?.email || '',
        phone: prof?.phone || '',
        preferredRoles: prof?.headline || 'Full Stack Developer'
      })
    }).catch(() => {})
    api.getPreferences().then((res) => {
      const p = res?.preferences || res
      if (p && typeof p === 'object') setPrefs(prev => ({ ...prev, ...p }))
    }).catch(() => {})
  }, [currentUser, userProfile])

  const notify = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3500)
  }

  const updatePref = async (key, value) => {
    setError('')
    const prev = prefs
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    try {
      const res = await api.updatePreferences({ [key]: value })
      const saved = res?.preferences || res
      if (saved && typeof saved === 'object') setPrefs(curr => ({ ...curr, ...saved }))
      notify('Preference updated.')
    } catch (err) {
      setPrefs(prev)
      setError(err.message || 'Could not save preference.')
    }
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
      {error && <div className="rc-badge bad" role="alert" style={{ alignSelf: 'flex-start' }}>{error}</div>}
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
            <Toggle
              label="Show my public portfolio to verified recruiters"
              checked={Boolean(prefs.publicPortfolioVisible)}
              onChange={(val) => updatePref('publicPortfolioVisible', val)}
            />
            <Toggle
              label="Allow recruiters to send interview invites"
              checked={Boolean(prefs.allowRecruiterInvites)}
              onChange={(val) => updatePref('allowRecruiterInvites', val)}
            />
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
            <Toggle
              label="Email job alerts"
              checked={Boolean(prefs.emailAlerts)}
              onChange={(val) => updatePref('emailAlerts', val)}
            />
            <Toggle
              label="In-app application status updates"
              checked={Boolean(prefs.inAppUpdates)}
              onChange={(val) => updatePref('inAppUpdates', val)}
            />
            <Toggle
              label="Interview reminder alerts"
              checked={Boolean(prefs.interviewReminders)}
              onChange={(val) => updatePref('interviewReminders', val)}
            />
          </div>
        )}
      </Card>
    </div>
  )
}

export function Help() {
  const [tickets, setTickets] = useState([])
  const [faqs, setFaqs] = useState([])
  const [faqQuery, setFaqQuery] = useState('')
  const [ticketQuery, setTicketQuery] = useState('')
  const [ticketPage, setTicketPage] = useState(1)
  const TICKETS_PER_PAGE = 6
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [faqLoading, setFaqLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ category: 'Applications', subject: '', desc: '' })

  useEffect(() => {
    api.getFaqs({ audience: 'seeker', page: 1, limit: 50 })
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.faqs || [])
        setFaqs(list)
      })
      .catch(() => {})
      .finally(() => setFaqLoading(false))

    if (!api.getAuthToken?.()) {
      setLoading(false)
      return
    }
    api.getTickets()
      .then((list) => {
        setTickets(Array.isArray(list) ? list : [])
        setError('')
      })
      .catch((err) => setError(err.message || 'Could not load support tickets.'))
      .finally(() => setLoading(false))
  }, [])

  const submitTicket = async (e) => {
    e.preventDefault()
    if (!api.getAuthToken?.()) {
      setError('Please sign in to submit a support ticket.')
      return
    }
    if (!form.subject.trim()) return
    setError('')
    setSubmitting(true)
    try {
      const created = await api.createTicket(form)
      setTickets((prev) => [created, ...prev])
      setForm({ category: 'Applications', subject: '', desc: '' })
      setNotice(`Support ticket "${created.id || 'New'}" submitted.`)
      setTimeout(() => setNotice(''), 4000)
    } catch (err) {
      setError(err.message || 'Could not submit support ticket.')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredFaqs = faqs.filter((item) => {
    const q = faqQuery.trim().toLowerCase()
    return !q || `${item.question || ''} ${item.answer || ''} ${item.category || ''}`.toLowerCase().includes(q)
  })
  const filteredTickets = tickets.filter((t) => {
    const q = ticketQuery.trim().toLowerCase()
    return !q || `${t.id || ''} ${t.subject || ''} ${t.category || ''} ${t.status || ''}`.toLowerCase().includes(q)
  })
  const totalTicketPages = Math.max(1, Math.ceil(filteredTickets.length / TICKETS_PER_PAGE))
  const safeTicketPage = Math.min(ticketPage, totalTicketPages)
  const pagedTickets = filteredTickets.slice((safeTicketPage - 1) * TICKETS_PER_PAGE, safeTicketPage * TICKETS_PER_PAGE)

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Help and support" sub="Guides, FAQs and live support ticket tracking" />
      {error && <div className="rc-badge bad" role="alert" style={{ alignSelf: 'flex-start' }}>{error}</div>}
      {notice && <p className="toast" role="status">{notice}</p>}
      <Card
        title="Frequently asked questions"
        action={
          <input
            type="search"
            value={faqQuery}
            onChange={(e) => setFaqQuery(e.target.value)}
            placeholder="Search FAQs..."
            aria-label="Search FAQs"
            style={{ padding: '5px 9px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12 }}
          />
        }
      >
        {faqLoading ? (
          <p className="muted">Loading FAQs...</p>
        ) : filteredFaqs.length === 0 ? (
          <Empty>No FAQs match your search query.</Empty>
        ) : (
          filteredFaqs.map((item) => (
            <details key={item.id || item.question}>
              <summary>{item.question}</summary>
              <p className="muted">{item.answer}</p>
            </details>
          ))
        )}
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
        <Card
          title="Ticket history"
          action={
            <input
              type="search"
              value={ticketQuery}
              onChange={(e) => { setTicketQuery(e.target.value); setTicketPage(1) }}
              placeholder="Search tickets..."
              aria-label="Search tickets"
              style={{ padding: '5px 9px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12 }}
            />
          }
        >
          {!api.getAuthToken?.() ? (
            <Empty>Sign in to view and submit support tickets.</Empty>
          ) : loading ? (
            <p className="muted">Loading tickets...</p>
          ) : filteredTickets.length === 0 ? (
            <Empty>No support tickets submitted yet.</Empty>
          ) : (
            <>
              <Table
                cols={['Ticket', 'Subject', 'Status']}
                rows={pagedTickets.map((t) => [t.id, t.subject, <Status key={t.id} s={t.status || 'Open'} />])}
              />
              {totalTicketPages > 1 && (
                <div className="row between items-center" style={{ marginTop: 10, fontSize: 12 }}>
                  <span className="muted">Page {safeTicketPage} of {totalTicketPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safeTicketPage <= 1} onClick={() => setTicketPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safeTicketPage >= totalTicketPages} onClick={() => setTicketPage(p => Math.min(totalTicketPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
