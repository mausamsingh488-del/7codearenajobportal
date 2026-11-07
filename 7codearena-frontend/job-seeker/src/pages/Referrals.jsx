import { useState } from 'react'
import { Card, PageHead, Btn, Field, Status } from '../components/ui.jsx'

export default function Referrals() {
  const [copied, setCopied] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Frontend Engineer')
  const [referrals, setReferrals] = useState([
    { id: 1, name: 'Rohan Sharma', role: 'Frontend Engineer', company: 'Northwind Labs', status: 'Shortlisted', reward: '₹5,000', date: '28 Oct 2026' },
    { id: 2, name: 'Priya Verma', role: 'Data Analyst', company: 'Meridian Analytics', status: 'Interview Scheduled', reward: '₹8,000', date: '01 Nov 2026' },
    { id: 3, name: 'Ankit Patel', role: 'Backend Intern', company: 'Brightpath Systems', status: 'Hired', reward: '₹10,000', date: '15 Oct 2026' }
  ])
  const [toast, setToast] = useState('')

  const referralLink = 'https://codearena.platform/ref/aarav-mehta-7c'

  const copyLink = () => {
    navigator.clipboard?.writeText(referralLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const handleRefer = (e) => {
    e.preventDefault()
    if (!name || !email) return
    const newRef = {
      id: Date.now(),
      name,
      role,
      company: '7CodeArena Partner',
      status: 'Applied',
      reward: '₹5,000',
      date: 'Today'
    }
    setReferrals([newRef, ...referrals])
    setName('')
    setEmail('')
    setToast(`Referral invite successfully sent to ${name}!`)
    setTimeout(() => setToast(''), 4000)
  }

  return (
    <>
      <PageHead
        title="Referrals & Rewards"
        sub="Refer talented peers to top tech openings and earn bonuses up to ₹15,000 per hire"
      />

      {toast && <div className="toast" style={{ marginBottom: 12 }}>✔ {toast}</div>}

      {/* Referral Link Share Box */}
      <Card className="hero-referral" style={{
        background: 'linear-gradient(135deg, #1e1b4b, #312e81)',
        color: '#fff',
        borderRadius: 16,
        padding: 24
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <span style={{
              display: 'inline-block',
              background: 'rgba(255,255,255,0.15)',
              padding: '4px 12px',
              borderRadius: 9999,
              fontSize: 12,
              fontWeight: 700,
              marginBottom: 8,
              letterSpacing: '0.05em'
            }}>
              🚀 YOUR UNIQUE REFERRAL LINK
            </span>
            <h2 style={{ fontSize: 22, fontWeight: 700, margin: '4px 0 6px', color: '#fff' }}>Invite Friends & Earn Instant Bounties</h2>
            <p style={{ color: '#cbd5e1', fontSize: 14 }}>
              Friends get fast-tracked resume review, and you receive cash bonuses when they get shortlisted or hired.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input
              type="text"
              readOnly
              value={referralLink}
              style={{
                background: 'rgba(0,0,0,0.3)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: 8,
                padding: '10px 14px',
                fontSize: 13,
                fontFamily: 'monospace',
                width: 280
              }}
            />
            <Btn
              v="primary"
              onClick={copyLink}
              style={{ background: '#4f46e5', borderColor: '#4f46e5', color: '#fff', minHeight: 40 }}
            >
              {copied ? '✔ Copied Link' : 'Copy Link'}
            </Btn>
          </div>
        </div>
      </Card>

      {/* Stats Cards */}
      <div className="grid4" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Total Referred</div>
          <strong style={{ fontSize: 26 }}>{referrals.length} Candidates</strong>
        </Card>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Active in Pipeline</div>
          <strong style={{ fontSize: 26, color: '#2563eb' }}>
            {referrals.filter(r => r.status !== 'Hired').length} Active
          </strong>
        </Card>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Total Rewards Earned</div>
          <strong style={{ fontSize: 26, color: '#16a34a' }}>₹23,000</strong>
        </Card>
        <Card style={{ padding: 18 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Success Rate</div>
          <strong style={{ fontSize: 26, color: '#9333ea' }}>75%</strong>
        </Card>
      </div>

      {/* Direct Refer Form & Tracking Table */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
        {/* Refer Friend Form */}
        <Card title="Refer a Colleague">
          <form onSubmit={handleRefer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label="Friend's Full Name">
              <input
                type="text"
                placeholder="e.g. Sneha Roy"
                value={name}
                onChange={e => setName(e.target.value)}
                required
              />
            </Field>
            <Field label="Friend's Email">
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
                <option>Frontend Engineer</option>
                <option>Backend Intern</option>
                <option>Data Analyst</option>
                <option>QA Automation Intern</option>
                <option>Full Stack Developer</option>
              </select>
            </Field>
            <Btn v="primary" type="submit" style={{ marginTop: 6, background: '#4f46e5', borderColor: '#4f46e5', color: '#fff' }}>
              Send Referral Recommendation
            </Btn>
          </form>
        </Card>

        {/* Referrals Status Table */}
        <Card title="Track Your Referrals">
          <div className="tw" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #e2e8f0' }}>Candidate</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #e2e8f0' }}>Target Role</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #e2e8f0' }}>Status</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #e2e8f0' }}>Bounty</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #e2e8f0' }}>Referred On</th>
                </tr>
              </thead>
              <tbody>
                {referrals.map(r => (
                  <tr key={r.id}>
                    <td style={{ padding: '12px', borderTop: '1px solid #f1f5f9', fontWeight: 600 }}>{r.name}</td>
                    <td style={{ padding: '12px', borderTop: '1px solid #f1f5f9' }}>
                      {r.role} <span className="muted" style={{ display: 'block', fontSize: 12 }}>{r.company}</span>
                    </td>
                    <td style={{ padding: '12px', borderTop: '1px solid #f1f5f9' }}>
                      <Status s={r.status} />
                    </td>
                    <td style={{ padding: '12px', borderTop: '1px solid #f1f5f9', fontWeight: 600, color: '#16a34a' }}>
                      {r.reward}
                    </td>
                    <td style={{ padding: '12px', borderTop: '1px solid #f1f5f9', color: '#64748b', fontSize: 13 }}>
                      {r.date}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  )
}

