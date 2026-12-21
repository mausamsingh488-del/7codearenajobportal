import { useState, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import AuthModal from './AuthModal.jsx'
import { api } from '../utils/api.js'
import RecruiterShell from './recruiter/RecruiterShell.jsx'

export default function Layout({ ctx }) {
  const { currentUser, userProfile, isSuperAdmin, isAdmin, logout } = useAuth()
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [maintenanceBanner, setMaintenanceBanner] = useState('')

  useEffect(() => {
    api.getPlatformStatus()
      .then((res) => {
        if (res?.maintenanceBanner) setMaintenanceBanner(res.maintenanceBanner)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const onOpen = (e) => {
      setAuthMode(e?.detail?.mode || 'login')
      setAuthModalOpen(true)
    }
    window.addEventListener('7ca-open-auth', onOpen)
    return () => window.removeEventListener('7ca-open-auth', onOpen)
  }, [])

  const displayName = currentUser ? (userProfile?.name || currentUser.displayName || currentUser.email) : 'Guest'
  const initials = displayName.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'RC'

  const profileBadge = currentUser ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div className="rc-avatar" style={{ width: 34, height: 34, fontSize: 12 }}>{initials}</div>
      <div className="rc-hide-sm" style={{ lineHeight: 1.2 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#101828' }}>{displayName}</div>
        <div style={{ fontSize: 11, color: '#667085' }}>{userProfile?.companyName || 'Recruiter Command'}</div>
      </div>
      <button type="button" className="rc-btn sm" onClick={logout}>Sign Out</button>
    </div>
  ) : (
    <button type="button" className="rc-btn primary sm" onClick={() => { setAuthMode('login'); setAuthModalOpen(true) }}>
      Recruiter Sign In
    </button>
  )

  const accountStatus = userProfile?.status
  const statusBanner = currentUser && accountStatus && accountStatus !== 'approved' ? (
    <div
      role="alert"
      style={{
        background: accountStatus === 'suspended' || accountStatus === 'rejected' ? '#FEF3F2' : '#FFFAEB',
        borderBottom: `1px solid ${accountStatus === 'suspended' || accountStatus === 'rejected' ? '#FECDCA' : '#FEDF89'}`,
        padding: '10px 20px',
        fontSize: 13,
        color: accountStatus === 'suspended' || accountStatus === 'rejected' ? '#B42318' : '#B54708',
        fontWeight: 600
      }}
    >
      {accountStatus === 'pending' && 'Pending Admin Approval: Your recruiter account is under verification. Publishing live jobs and sensitive actions unlock once approved.'}
      {accountStatus === 'suspended' && 'Account Suspended: Your recruiter workspace is currently suspended. Contact platform support for assistance.'}
      {accountStatus === 'rejected' && 'Verification Rejected: Please update your company profile details and resubmit verification for admin review.'}
    </div>
  ) : null

  return (
    <>
      <RecruiterShell
        basePath=""
        candidates={ctx?.candidates || []}
        jobs={ctx?.jobs || []}
        authSlot={profileBadge}
        isSuperAdmin={isSuperAdmin}
        isAdmin={isAdmin}
        companyStatusBanner={(maintenanceBanner || statusBanner) ? (
          <>
            {statusBanner}
            {maintenanceBanner && (
              <div role="status" style={{ background: '#F0F9FF', borderBottom: '1px solid #B9E6FE', padding: '8px 20px', fontSize: 12.5, color: '#026AA2', fontWeight: 500 }}>
                {maintenanceBanner}
              </div>
            )}
          </>
        ) : null}
      >
        <Outlet context={ctx} />
      </RecruiterShell>
      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} initialMode={authMode} defaultRole="recruiter" />
    </>
  )
}
