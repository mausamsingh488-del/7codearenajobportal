import { Link } from 'react-router-dom'
import { isSeekerNavVisible } from '../config/featureFlags.js'

export default function PortalFooter({ mode = 'seeker', basePath = '/recruiter' }) {
  const year = new Date().getFullYear()
  const links = mode === 'recruiter'
    ? [
        { to: basePath || '/', label: 'Command Center' },
        { to: `${basePath}/jobs`, label: 'Manage Jobs' },
        { to: `${basePath}/applicants`, label: 'Applicants' },
        { to: `${basePath}/company`, label: 'Company Verification' },
        { to: `${basePath}/help`, label: 'Recruiter Support' }
      ]
    : [
        { to: '/', label: 'Dashboard' },
        { to: '/jobs', label: 'Find Jobs' },
        { to: '/applications', label: 'Applications' },
        { to: '/resume-studio', label: 'Resume Studio' },
        { to: '/help', label: 'Help & Trust' }
      ].filter((item) => isSeekerNavVisible(item.to))

  return (
    <footer className="portal-footer no-print" aria-label="7CodeArena Footer">
      <div className="portal-footer-inner">
        <div className="portal-footer-brand">
          <span className="rc-brand-mark" style={{ width: 26, height: 26, fontSize: 12 }}>7C</span>
          <div>
            <strong>7CodeArena Career &amp; Recruitment Suite</strong>
            <span className="portal-footer-copy">
              Verified employers only · Never pay fees for job applications · © {year} 7CodeArena
            </span>
          </div>
        </div>
        <nav className="portal-footer-links" aria-label="Footer Quick Links">
          {links.map((item) => (
            <Link key={item.to} to={item.to}>{item.label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  )
}
