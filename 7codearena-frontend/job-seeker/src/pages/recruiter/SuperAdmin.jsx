import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Card, Tabs, Btn, PageHead, Badge } from '../../components/UI.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { api } from '../../utils/api.js'
import { ConfirmDialog } from '../../components/admin/AdminControls.jsx'
import AdminOverviewTab from '../../components/admin/AdminOverviewTab.jsx'
import AdminJobsTab from '../../components/admin/AdminJobsTab.jsx'
import AdminRecruitersTab from '../../components/admin/AdminRecruitersTab.jsx'
import AdminJobSeekersTab from '../../components/admin/AdminJobSeekersTab.jsx'
import AdminApplicationsTab from '../../components/admin/AdminApplicationsTab.jsx'
import AdminAnalyticsTab from '../../components/admin/AdminAnalyticsTab.jsx'
import AdminGovernanceTab from '../../components/admin/AdminGovernanceTab.jsx'
import AdminUsersTab from '../../components/admin/AdminUsersTab.jsx'
import AdminSupportTab from '../../components/admin/AdminSupportTab.jsx'
import AdminSettingsTab from '../../components/admin/AdminSettingsTab.jsx'

const ADMIN_TABS = [
  'Overview',
  'Users',
  'Jobs',
  'Recruiters',
  'Job Seekers',
  'Applications',
  'Support & FAQs',
  'Analytics',
  'Platform Settings',
  'Activity & Governance'
]

export default function SuperAdmin() {
  const { currentUser, role, isSuperAdmin } = useAuth()
  const isAuthorized = Boolean(
    currentUser && (isSuperAdmin || ['admin', 'superadmin', 'super_admin'].includes(role))
  )

  const [activeTab, setActiveTab] = useState('Overview')
  const [dashboard, setDashboard] = useState(null)
  const [loadingDash, setLoadingDash] = useState(true)
  const [dashError, setDashError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [confirmDialog, setConfirmDialog] = useState(null)

  const notify = useCallback((message) => {
    setActionNotice(message)
    setTimeout(() => setActionNotice(''), 4000)
  }, [])

  const loadDashboard = useCallback(async () => {
    if (!isAuthorized) {
      setLoadingDash(false)
      return
    }
    setLoadingDash(true)
    setDashError('')
    try {
      const res = await api.getAdminDashboard()
      setDashboard(res.data || res)
    } catch (err) {
      setDashError(err.message || 'Could not load admin dashboard metrics.')
    } finally {
      setLoadingDash(false)
    }
  }, [isAuthorized])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  if (!isAuthorized) {
    return (
      <>
        <PageHead title="Job Management Admin Panel" sub="Restricted to Seven Code Arena Administrators & Super Admins" />
        <Card title="Access Restricted (403)">
          <p className="muted" style={{ marginBottom: 14 }}>
            Please sign in with an authorized <strong>Admin</strong> or <strong>Super Admin</strong> account to manage platform jobs, recruiter verifications, candidates, applications, analytics, and audit logs.
          </p>
          <div className="row" style={{ gap: 10 }}>
            <Link to="/recruiter" className="rc-btn primary">Return to Recruiter Workspace</Link>
            <Link to="/" className="rc-btn">Go to Job Portal Home</Link>
          </div>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHead
        title="Job Management Admin Panel"
        sub="Centralized 7CodeArena governance for jobs, recruiters, candidates, applications, analytics & audit logs"
        crumb="Admin Panel"
      >
        <Badge tone={isSuperAdmin ? 'ok' : 'info'}>
          {isSuperAdmin ? 'Super Admin' : 'Admin'}
        </Badge>
        <Btn onClick={loadDashboard} disabled={loadingDash}>
          {loadingDash ? 'Refreshing...' : 'Refresh Overview'}
        </Btn>
      </PageHead>

      {actionNotice && (
        <p className="toast" role="status" style={{ marginBottom: 12 }}>
          {actionNotice}
        </p>
      )}
      {dashError && (
        <p className="toast" role="alert" style={{ marginBottom: 12 }}>
          {dashError}
        </p>
      )}

      <Card>
        <Tabs items={ADMIN_TABS} value={activeTab} onChange={setActiveTab} />

        {activeTab === 'Overview' && (
          <AdminOverviewTab
            dashboard={dashboard}
            loading={loadingDash}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'Users' && (
          <AdminUsersTab
            isSuperAdmin={isSuperAdmin}
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}

        {activeTab === 'Jobs' && (
          <AdminJobsTab
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}

        {activeTab === 'Recruiters' && (
          <AdminRecruitersTab
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}

        {activeTab === 'Job Seekers' && (
          <AdminJobSeekersTab
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
            canDelete={isSuperAdmin}
          />
        )}

        {activeTab === 'Applications' && (
          <AdminApplicationsTab
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}

        {activeTab === 'Support & FAQs' && (
          <AdminSupportTab
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}

        {activeTab === 'Analytics' && <AdminAnalyticsTab />}

        {activeTab === 'Platform Settings' && (
          <AdminSettingsTab
            isSuperAdmin={isSuperAdmin}
            onNotify={notify}
          />
        )}

        {activeTab === 'Activity & Governance' && (
          <AdminGovernanceTab
            isSuperAdmin={isSuperAdmin}
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}
      </Card>

      <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </>
  )
}
