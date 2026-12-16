import { Outlet } from 'react-router-dom'
import RecruiterShell from './recruiter/RecruiterShell.jsx'

export default function Layout({ ctx }) {
  const profileBadge = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="rc-avatar" style={{ width: 34, height: 34, fontSize: 12 }}>TT</div>
      <div className="rc-hide-sm" style={{ lineHeight: 1.2 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#101828' }}>Talent Team</div>
        <div style={{ fontSize: 11, color: '#667085' }}>Recruiter Command</div>
      </div>
    </div>
  )

  return (
    <RecruiterShell
      basePath=""
      candidates={ctx?.candidates || []}
      jobs={ctx?.jobs || []}
      authSlot={profileBadge}
    >
      <Outlet context={ctx} />
    </RecruiterShell>
  )
}
