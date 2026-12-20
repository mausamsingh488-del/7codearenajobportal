import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Btn, Field, Status, Empty } from '../components/UI.jsx'
import { api } from '../utils/api.js'

const STORAGE_KEY = '7ca_referrals_list'

export default function Referrals() {
  const { profile, jobs = [] } = useOutletContext() || {}
  const [copied, setCopied] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Frontend Engineer')
  const [referrals, setReferrals] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
      return Array.isArray(saved) ? saved : []
    } catch {
      return []
    }
  })
  const [toast, setToast] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(referrals))
    } catch {}
  }, [referrals])

  const slug = profile?.publicSlug || 'member'
  const referralLink = `${window.location.origin}/u/${encodeURIComponent(slug)}?ref=7ca`

  const copyLink = () => {
    navigator.clipboard?.writeText(referralLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const handleRefer = async (e) => {
    e.preventDefault()
    if (!name.trim() || !email.trim()) return
    const newRef = {
      id: Date.now(),
      name: name.trim(),
      email: email.trim(),
      role,
      company: '7CodeArena Partner',
      status: 'Applied',
      reward: '₹5,000',
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    }
    setReferrals((prev) => [newRef, ...prev])
    await api.createTicket({
      subject: `Candidate Referral: ${newRef.name} (${newRef.role})`,
      category: 'Referrals',
      desc: `Referred ${newRef.name} <${newRef.email}> for ${newRef.role}.`
    }).catch(() => {})
    setName('')
    setEmail('')
    setToast(`Referral invite sent for ${newRef.name}!`)
    setTimeout(() => setToast(''), 4000)
  }

  const hiredCount = referrals.filter((r) => r.status === 'Hired').length
  const activeCount = referrals.filter((r) => r.status !== 'Hired' && r.status !== 'Rejected').length
  const totalRewards = referrals.reduce((sum, r) => {
    if (r.status !== 'Hired' && r.status !== 'Shortlisted') return sum
    const num = parseInt(String(r.reward || '0').replace(/[^\d]/g, ''), 10) || 0
    return sum + num
  }, 0)
  const successRate = referrals.length ? `${Math.round(((hiredCount + referrals.filter(r => r.status === 'Shortlisted').length) / referrals.length) * 100)}%` : '0%'
  const roleOptions = [...new Set(['Frontend Engineer', 'Backend Developer', 'Full Stack Engineer', ...jobs.slice(0, 6).map(j => j.title).filter(Boolean)])]

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead
        title="Referrals & Rewards"
        sub="Refer talented peers to verified 7CodeArena openings and track referral status"
      />

      {toast && <div className="toast" role="status">{toast}</div>}

      <Card style={{ background: '#3A0F34', color: '#FFFFFF', borderColor: '#3A0F34', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <span className="rc-badge info" style={{ marginBottom: 8 }}>
              7CODEARENA REFERRAL PROGRAM
            </span>
            <h2 style={{ fontSize: 21, fontWeight: 800, margin: '4px 0 6px', color: '#FFFFFF' }}>
              Invite Peers &amp; Earn Hiring Bounties
            </h2>
            <p style={{ color: '#DDE3E8', fontSize: 13.5, margin: 0 }}>
              Share your verified referral link with fellow developers or submit a direct recommendation below.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="text"
              readOnly
              value={referralLink}
              aria-label="Your unique referral link"
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                border: '1px solid rgba(191,233,255,0.35)',
                borderRadius: 8,
                padding: '9px 12px',
                fontSize: 12.5,
                fontFamily: 'monospace',
                minWidth: 240
              }}
            />
            <Btn v="sm" onClick={copyLink} style={{ background: '#BFE9FF', borderColor: '#BFE9FF', color: '#0B557A', minHeight: 38 }}>
              {copied ? '✓ Copied Link' : 'Copy Link'}
            </Btn>
          </div>
        </div>
      </Card>

      <div className="grid4">
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Total Referred</div>
          <strong style={{ fontSize: 24, color: '#101828' }}>{referrals.length}</strong>
        </Card>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Active in Pipeline</div>
          <strong style={{ fontSize: 24, color: '#0B557A' }}>{activeCount}</strong>
        </Card>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Earned Rewards</div>
          <strong style={{ fontSize: 24, color: '#067647' }}>₹{totalRewards.toLocaleString('en-IN')}</strong>
        </Card>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Shortlist / Hire Rate</div>
          <strong style={{ fontSize: 24, color: '#3A0F34' }}>{successRate}</strong>
        </Card>
      </div>

      <div className="split">
        <Card title="Refer a Colleague">
          <form onSubmit={handleRefer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label="Candidate Full Name">
              <input
                type="text"
                placeholder="e.g. Sneha Roy"
                value={name}
                onChange={e => setName(e.target.value)}
                required
              />
            </Field>
            <Field label="Candidate Email">
              <input
                type="email"
                placeholder="sneha@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field label="Target Opportunity">
              <select value={role} onChange={e => setRole(e.target.value)}>
                {roleOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </Field>
            <Btn v="primary" type="submit">
              Send Referral Recommendation
            </Btn>
          </form>
        </Card>

        <Card title="Track Your Referrals">
          {referrals.length === 0 ? (
            <Empty>No referrals submitted yet. Refer a peer using the form to start tracking rewards.</Empty>
          ) : (
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Target Role</th>
                    <th>Status</th>
                    <th>Bounty</th>
                    <th>Referred On</th>
                  </tr>
                </thead>
                <tbody>
                  {referrals.map(r => (
                    <tr key={r.id}>
                      <td><strong>{r.name}</strong></td>
                      <td>
                        {r.role}
                        <div className="muted" style={{ fontSize: 12 }}>{r.company}</div>
                      </td>
                      <td><Status s={r.status} /></td>
                      <td><strong style={{ color: '#067647' }}>{r.reward}</strong></td>
                      <td className="muted">{r.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
