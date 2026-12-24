import { useState, useEffect, useCallback } from 'react'
import { Card, Table, Badge, Btn, Field, Toggle } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { AdminPagination, statusTone } from './AdminControls.jsx'

export default function AdminSettingsTab({ isSuperAdmin = false, onNotify }) {
  const [settings, setSettings] = useState({
    requireJobApproval: false,
    requireRecruiterApproval: true,
    defaultJobExpiryDays: 30,
    maxActiveJobsPerRecruiter: 25,
    allowPublicRegistration: true,
    maintenanceBanner: ''
  })
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [savingSettings, setSavingSettings] = useState(false)

  const [subs, setSubs] = useState([])
  const [subPage, setSubPage] = useState(1)
  const [subTotal, setSubTotal] = useState(0)
  const [subTotalPages, setSubTotalPages] = useState(1)
  const [subSearch, setSubSearch] = useState('')
  const [loadingSubs, setLoadingSubs] = useState(true)
  const [updatingUid, setUpdatingUid] = useState(null)

  useEffect(() => {
    setLoadingSettings(true)
    api.getAdminSettings()
      .then((res) => {
        if (res?.settings) setSettings((prev) => ({ ...prev, ...res.settings }))
      })
      .catch((err) => onNotify(`Settings error: ${err.message}`))
      .finally(() => setLoadingSettings(false))
  }, [onNotify])

  const loadSubscriptions = useCallback(async () => {
    setLoadingSubs(true)
    try {
      const res = await api.getAdminSubscriptions({ page: subPage, limit: 8, search: subSearch })
      setSubs(res.subscriptions || [])
      setSubTotal(res.total || 0)
      setSubTotalPages(res.totalPages || 1)
    } catch (err) {
      onNotify(`Subscriptions error: ${err.message}`)
    } finally {
      setLoadingSubs(false)
    }
  }, [subPage, subSearch, onNotify])

  useEffect(() => {
    loadSubscriptions()
  }, [loadSubscriptions])

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    if (!isSuperAdmin) return
    setSavingSettings(true)
    try {
      const res = await api.updateAdminSettings(settings)
      if (res?.settings) setSettings((prev) => ({ ...prev, ...res.settings }))
      onNotify('Platform governance settings updated.')
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    } finally {
      setSavingSettings(false)
    }
  }

  const handlePlanChange = async (sub, nextPlan) => {
    try {
      setUpdatingUid(sub.uid)
      await api.updateCompanySubscription({ ownerUid: sub.uid, plan: nextPlan })
      onNotify(`${sub.companyName || sub.email} plan updated to "${nextPlan}".`)
      loadSubscriptions()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    } finally {
      setUpdatingUid(null)
    }
  }

  return (
    <div className="stack" style={{ marginTop: 12, gap: 18 }}>
      <Card title="Global Platform Governance Settings">
        {!isSuperAdmin && (
          <p className="toast" style={{ marginBottom: 12, background: '#F8FAFC', borderColor: '#D0D5DD', color: '#344054' }}>
            Read-only view: Only a <strong>Super Admin</strong> can modify global platform settings.
          </p>
        )}

        {loadingSettings ? (
          <p className="muted">Loading platform settings...</p>
        ) : (
          <form onSubmit={handleSaveSettings} className="form">
            <Field label="Default Job Expiry Window (Days)">
              <select
                value={settings.defaultJobExpiryDays}
                disabled={!isSuperAdmin}
                onChange={(e) => setSettings({ ...settings, defaultJobExpiryDays: Number(e.target.value) })}
              >
                <option value={15}>15 Days</option>
                <option value={30}>30 Days (Default)</option>
                <option value={45}>45 Days</option>
                <option value={60}>60 Days</option>
              </select>
            </Field>
            <Field label="Max Active Jobs per Recruiter">
              <input
                type="number"
                min={1}
                max={500}
                value={settings.maxActiveJobsPerRecruiter}
                disabled={!isSuperAdmin}
                onChange={(e) => setSettings({ ...settings, maxActiveJobsPerRecruiter: Number(e.target.value) || 25 })}
              />
            </Field>
            <Field label="Platform Announcement / Maintenance Banner" wide>
              <input
                value={settings.maintenanceBanner || ''}
                disabled={!isSuperAdmin}
                onChange={(e) => setSettings({ ...settings, maintenanceBanner: e.target.value })}
                placeholder="Optional notice banner shown to users (leave empty to hide)"
              />
            </Field>

            <div className="wide stack" style={{ gap: 8 }}>
              <Toggle
                label="Require admin approval before newly posted jobs go Active"
                on={Boolean(settings.requireJobApproval)}
                onChange={(v) => isSuperAdmin && setSettings({ ...settings, requireJobApproval: v })}
              />
              <Toggle
                label="Require Super Admin / Admin approval for new Recruiter accounts"
                on={Boolean(settings.requireRecruiterApproval)}
                onChange={(v) => isSuperAdmin && setSettings({ ...settings, requireRecruiterApproval: v })}
              />
              <Toggle
                label="Allow new public account registrations"
                on={Boolean(settings.allowPublicRegistration)}
                onChange={(v) => isSuperAdmin && setSettings({ ...settings, allowPublicRegistration: v })}
              />
            </div>

            <div className="wide row end">
              <Btn type="submit" v="primary" disabled={!isSuperAdmin || savingSettings}>
                {savingSettings ? 'Saving...' : isSuperAdmin ? 'Save Platform Settings' : 'Super Admin Only'}
              </Btn>
            </div>
          </form>
        )}
      </Card>

      <Card title={`Company Subscriptions Management (${subTotal})`}>
        <div className="row between" style={{ gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <input
            type="search"
            value={subSearch}
            onChange={(e) => { setSubSearch(e.target.value); setSubPage(1) }}
            placeholder="Search company, recruiter email, plan..."
            style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          />
          <Badge tone="info">Admin Plan Controls · Payment Gateway Pending</Badge>
        </div>

        {loadingSubs ? (
          <p className="muted">Loading company subscriptions...</p>
        ) : subs.length === 0 ? (
          <p className="empty">No recruiter workspaces found.</p>
        ) : (
          <Table
            cols={['Company / Recruiter', 'Account Status', 'Current Plan', 'Assign Plan']}
            rows={subs.map((sub) => [
              <div key={`sc-${sub.uid}`}>
                <b>{sub.companyName || sub.name}</b>
                <div className="muted" style={{ fontSize: 11.5 }}>{sub.email}</div>
              </div>,
              <Badge key={`sa-${sub.uid}`} tone={statusTone(sub.accountStatus || 'approved')}>{sub.accountStatus || 'approved'}</Badge>,
              <Badge key={`sp-${sub.uid}`} tone={sub.plan === 'Enterprise' ? 'ok' : sub.plan === 'Growth' ? 'info' : 'n'}>
                {sub.plan}
              </Badge>,
              <select
                key={`ss-${sub.uid}`}
                aria-label={`Subscription plan for ${sub.email}`}
                value={sub.plan}
                disabled={updatingUid === sub.uid}
                onChange={(e) => handlePlanChange(sub, e.target.value)}
                style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #D0D5DD', fontSize: 12 }}
              >
                <option value="Starter">Starter</option>
                <option value="Growth">Growth</option>
                <option value="Enterprise">Enterprise</option>
              </select>
            ])}
          />
        )}
        <AdminPagination page={subPage} totalPages={subTotalPages} total={subTotal} onPageChange={setSubPage} />
      </Card>
    </div>
  )
}
