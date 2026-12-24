import { Link, useLocation } from 'react-router-dom'
import { BrandLockup } from '../components/BrandMark.jsx'

export default function NotFound() {
  const location = useLocation()

  return (
    <div
      className="rc-card rc-animate-in"
      role="main"
      style={{ maxWidth: 580, margin: '40px auto', textAlign: 'center', padding: 32 }}
    >
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
        <BrandLockup size={36} subtitle="Career Platform" center />
      </div>
      <div className="rc-badge warn" style={{ marginBottom: 10, alignSelf: 'center' }}>404 · Page Not Found</div>
      <h1 style={{ margin: '0 0 8px', fontSize: 22, color: '#101828' }}>We could not find that page</h1>
      <p className="muted" style={{ margin: '0 0 18px', fontSize: 13.5, lineHeight: 1.55 }}>
        No route matched <code>{location.pathname}</code>. The page may have moved or the URL may contain a typo.
      </p>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Link to="/" className="rc-btn primary">Go to Dashboard</Link>
        <Link to="/jobs" className="rc-btn">Browse Jobs</Link>
        <Link to="/companies" className="rc-btn">Companies</Link>
      </div>
    </div>
  )
}
