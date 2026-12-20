import { useState, useEffect, useCallback } from 'react'
import { Card, Tabs, Btn, PageHead, Badge } from '../components/UI.jsx'
import { api } from '../utils/api.js'
import { ConfirmDialog } from '../components/admin/AdminControls.jsx'
import AdminOverviewTab from '../components/admin/AdminOverviewTab.jsx'
import AdminJobsTab from '../components/admin/AdminJobsTab.jsx'
import AdminRecruitersTab from '../components/admin/AdminRecruitersTab.jsx'
import AdminJobSeekersTab from '../components/admin/AdminJobSeekersTab.jsx'
import AdminApplicationsTab from '../components/admin/AdminApplicationsTab.jsx'
import AdminAnalyticsTab from '../components/admin/AdminAnalyticsTab.jsx'
import AdminGovernanceTab from '../components/admin/AdminGovernanceTab.jsx'

const ADMIN_TABS = [
  'Overview',
  'Jobs',
  'Recruiters',
  'Job Seekers',
  'Applications',
  'Analytics',
  'Activity & Governance'
]

export default function SuperAdmin() {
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
    setLoadingDash(true)
    setDashError('')
    try {
      const res = await api.getAdminDashboard()
      setDashboard(res.data || res)
    } catch (err) {
      setDashError(err.message || 'Sign in as an Admin or Super Admin to view governance data.')
    } finally {
      setLoadingDash(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  return (
    <>
      <PageHead
        title="Job Management Admin Panel"
        sub="Centralized 7CodeArena governance for jobs, recruiters, candidates, applications, analytics & audit logs"
        crumb="Admin Panel"
      >
        <Badge tone="info">Governance</Badge>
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
            canDelete
          />
        )}

        {activeTab === 'Applications' && (
          <AdminApplicationsTab
            onNotify={notify}
            onRequestConfirm={setConfirmDialog}
            onRefreshDashboard={loadDashboard}
          />
        )}

        {activeTab === 'Analytics' && <AdminAnalyticsTab />}

        {activeTab === 'Activity & Governance' && (
          <AdminGovernanceTab
            isSuperAdmin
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
