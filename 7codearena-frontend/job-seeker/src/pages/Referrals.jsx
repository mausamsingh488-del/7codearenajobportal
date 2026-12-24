import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Btn, Field, Status, Empty } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export default function Referrals() {
  const { profile, jobs = [] } = useOutletContext() || {}
  const [copied, setCopied] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Frontend Engineer')
  const [referrals, setReferrals] = useState([])
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6

  const loadReferrals = async () => {
    if (!api.getAuthToken?.()) {
      setReferrals([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await api.getReferrals({ page: 1, limit: 100 })
      const list = Array.isArray(res) ? res : (res?.referrals || [])
      setReferrals(list)
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load referrals.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReferrals()
  }, [])

  const slug = profile?.publicSlug || 'member'
  const referralLink = `${typeof window !== 'undefined' ? window.location.origin : ''}/u/${encodeURIComponent(slug)}?ref=7ca`

  const copyLink = () => {
    if (typeof navigator !== 'undefined') navigator.clipboard?.writeText(referralLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const handleRefer = async (e) => {
    e.preventDefault()
    if (!api.getAuthToken?.()) {
      setError('Please sign in to submit referrals.')
      return
    }
    if (!name.trim() || !email.trim()) return
    setError('')
    setSubmitting(true)
    try {
      const res = await api.createReferral({
        candidateName: name.trim(),
        candidateEmail: email.trim(),
        role,
        company: '7CodeArena Partner'
      })
      const created = res?.referral || res
      setReferrals((prev) => [created, ...prev])
      setName('')
      setEmail('')
      setToast(`Referral invite sent for ${created.candidateName || name.trim()}!`)
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setError(err.message || 'Could not send referral.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteReferral = async (id) => {
    setError('')
    const prev = referrals
    setReferrals((curr) => curr.filter((r) => r.id !== id))
    try {
      await api.deleteReferral(id)
    } catch (err) {
      setReferrals(prev)
      setError(err.message || 'Could not withdraw referral.')
    }
  }

  const filteredReferrals = referrals.filter((r) => {
    if (statusFilter !== 'All' && String(r.status || '') !== statusFilter) return false
    const q = searchQ.trim().toLowerCase()
    if (q && !`${r.candidateName || r.name || ''} ${r.candidateEmail || r.email || ''} ${r.role || ''}`.toLowerCase().includes(q)) return false
    return true
  })
  const totalPages = Math.max(1, Math.ceil(filteredReferrals.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedReferrals = filteredReferrals.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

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

      {error && <div className="rc-badge bad" role="alert" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{error}</div>}
      {toast && <div className="toast" role="status">{toast}</div>}

      <Card style={{ background: '#3A0F34', color: '#FFFFFF', borderColor: '#3A0F34', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: 1, minWidth: 'min(240px, 100%)' }}>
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
                flex: '1 1 200px',
                minWidth: 'min(220px, 100%)',
                maxWidth: '100%'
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
            <Btn v="primary" type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Referral Recommendation'}
            </Btn>
          </form>
        </Card>

        <Card title={`Track Your Referrals (${filteredReferrals.length})`}>
          <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
            <input
              type="search"
              value={searchQ}
              onChange={(e) => { setSearchQ(e.target.value); setPage(1) }}
              placeholder="Search referrals..."
              aria-label="Search referrals"
              style={{ flex: 1, minWidth: 150, padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
            />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
              aria-label="Filter referral status"
              style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
            >
              <option value="All">All Status</option>
              <option value="Invited">Invited</option>
              <option value="Shortlisted">Shortlisted</option>
              <option value="Hired">Hired</option>
            </select>
          </div>
          {!api.getAuthToken?.() ? (
            <Empty>Sign in to submit and track peer referrals.</Empty>
          ) : loading ? (
            <p className="muted">Loading referrals...</p>
          ) : filteredReferrals.length === 0 ? (
            <Empty>No matching referrals yet. Refer a peer using the form to start tracking rewards.</Empty>
          ) : (
            <>
              <div className="tw">
                <table>
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Target Role</th>
                      <th>Status</th>
                      <th>Bounty</th>
                      <th>Referred On</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pagedReferrals.map(r => (
                      <tr key={r.id}>
                        <td>
                          <strong>{r.candidateName || r.name}</strong>
                          <div className="muted" style={{ fontSize: 11.5 }}>{r.candidateEmail || r.email}</div>
                        </td>
                        <td>
                          {r.role}
                          <div className="muted" style={{ fontSize: 12 }}>{r.company}</div>
                        </td>
                        <td><Status s={r.status} /></td>
                        <td><strong style={{ color: '#067647' }}>{r.reward}</strong></td>
                        <td className="muted">{r.date}</td>
                        <td>
                          <Btn v="sm danger" type="button" onClick={() => handleDeleteReferral(r.id)}>Withdraw</Btn>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
      </div>
    </div>
  )
}
