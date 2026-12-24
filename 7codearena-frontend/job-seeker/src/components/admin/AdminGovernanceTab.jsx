import { useState, useEffect, useCallback } from 'react'
import { Card, Table, Badge, Btn } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { PERMISSION_GROUPS } from '../../utils/jobConstants.js'
import { AdminPagination, RoleBadge } from './AdminControls.jsx'

export default function AdminGovernanceTab({ isSuperAdmin, onNotify, onRequestConfirm, onRefreshDashboard }) {
  const [logs, setLogs] = useState([])
  const [logPage, setLogPage] = useState(1)
  const [logPages, setLogPages] = useState(1)
  const [logTotal, setLogTotal] = useState(0)
  const [logSearch, setLogSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [loadingLogs, setLoadingLogs] = useState(true)

  const [users, setUsers] = useState([])
  const [permissionDrafts, setPermissionDrafts] = useState({})
  const [savingUid, setSavingUid] = useState(null)

  const loadGovernanceData = useCallback(async () => {
    setLoadingLogs(true)
    try {
      const [logsRes, usersRes] = await Promise.allSettled([
        api.getAdminAuditLogs({ page: logPage, limit: 12, action: actionFilter, search: logSearch }),
        api.getAdminUsers({ limit: 100 })
      ])

      if (logsRes.status === 'fulfilled') {
        setLogs(logsRes.value.data || [])
        const pagination = logsRes.value.pagination || {}
        setLogPages(pagination.pages || 1)
        setLogTotal(pagination.total || (logsRes.value.data || []).length)
      }

      if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value.users)) {
        const list = usersRes.value.users
        setUsers(list)
        const drafts = {}
        list.forEach((u) => {
          drafts[u.uid || u._id] = Array.isArray(u.permissions) ? u.permissions : []
        })
        setPermissionDrafts(drafts)
      }
    } catch (err) {
      onNotify(`Error loading audit logs: ${err.message}`)
    } finally {
      setLoadingLogs(false)
    }
  }, [logPage, actionFilter, logSearch, onNotify])

  useEffect(() => {
    loadGovernanceData()
  }, [loadGovernanceData])

  const handleRoleChange = (user, nextRole) => {
    const uid = user.uid || user._id
    onRequestConfirm({
      title: 'Change Account Role',
      message: `Change ${user.name} (${user.email}) role from "${user.role}" to "${nextRole}"?`,
      confirmLabel: 'Update Role',
      onConfirm: async () => {
        try {
          setSavingUid(uid)
          await api.updateUserRole(uid, nextRole)
          onNotify(`Updated role to "${nextRole}".`)
          loadGovernanceData()
          onRefreshDashboard?.()
        } catch (err) {
          onNotify(`Error: ${err.message}`)
        } finally {
          setSavingUid(null)
        }
      }
    })
  }

  const togglePermission = (uid, perm) => {
    setPermissionDrafts((prev) => {
      const current = prev[uid] || []
      const next = current.includes(perm) ? current.filter((p) => p !== perm) : [...current, perm]
      return { ...prev, [uid]: next }
    })
  }

  const toggleCategory = (uid, perms) => {
    setPermissionDrafts((prev) => {
      const current = prev[uid] || []
      const hasAll = perms.every((p) => current.includes(p))
      const next = hasAll ? current.filter((p) => !perms.includes(p)) : Array.from(new Set([...current, ...perms]))
      return { ...prev, [uid]: next }
    })
  }

  const savePermissions = async (uid) => {
    try {
      setSavingUid(uid)
      await api.updateUserPermissions(uid, permissionDrafts[uid] || [])
      onNotify('Granular permissions updated.')
      loadGovernanceData()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    } finally {
      setSavingUid(null)
    }
  }

  const privilegedUsers = users.filter((u) => ['admin', 'recruiter'].includes(u.role))

  return (
    <div className="stack" style={{ marginTop: 12, gap: 16 }}>
      <Card title="Admin Activity & Security Audit Logs">
        <div className="row" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <input
            type="search"
            value={logSearch}
            onChange={(e) => { setLogSearch(e.target.value); setLogPage(1) }}
            placeholder="Search actor, email, action, IP..."
            style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          />
          <select
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setLogPage(1) }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          >
            <option value="all">All Actions</option>
            <option value="JOB_MODERATED">JOB_MODERATED</option>
            <option value="JOB_EXPIRY_SWEEP">JOB_EXPIRY_SWEEP</option>
            <option value="USER_STATUS_CHANGED">USER_STATUS_CHANGED</option>
            <option value="USER_ROLE_CHANGED">USER_ROLE_CHANGED</option>
            <option value="ADMIN_PERMISSIONS_UPDATED">ADMIN_PERMISSIONS_UPDATED</option>
            <option value="APPLICATION_MODERATED">APPLICATION_MODERATED</option>
            <option value="STATUS_TRANSITION_OVERRIDE">STATUS_TRANSITION_OVERRIDE</option>
            <option value="JOB_REPORT_MODERATED">JOB_REPORT_MODERATED</option>
            <option value="TICKET_UPDATED">TICKET_UPDATED</option>
            <option value="FAQ_CREATED">FAQ_CREATED</option>
            <option value="FAQ_UPDATED">FAQ_UPDATED</option>
            <option value="FAQ_DELETED">FAQ_DELETED</option>
            <option value="PLATFORM_SETTINGS_UPDATED">PLATFORM_SETTINGS_UPDATED</option>
            <option value="SUBSCRIPTION_UPDATED">SUBSCRIPTION_UPDATED</option>
            <option value="USER_DELETED">USER_DELETED</option>
          </select>
        </div>

        {loadingLogs ? (
          <p className="muted" style={{ padding: 12 }}>Loading activity logs...</p>
        ) : logs.length === 0 ? (
          <p className="empty">No admin activity logs recorded for this filter.</p>
        ) : (
          <Table
            cols={['Action', 'Performed By', 'IP', 'Details', 'Timestamp']}
            rows={logs.map((log, index) => [
              <Badge key={`act-${index}`} tone={log.success === false ? 'bad' : 'info'}>{log.action}</Badge>,
              <div key={`usr-${index}`}>
                <b>{log.username || 'System'}</b>
                <div className="muted" style={{ fontSize: 11 }}>{log.emailId || ''}</div>
              </div>,
              <code key={`ip-${index}`} style={{ fontSize: 11 }}>{log.ip || '—'}</code>,
              <span key={`det-${index}`} style={{ fontSize: 12 }}>
                {log.reason || (log.metadata ? JSON.stringify(log.metadata).slice(0, 80) : '—')}
              </span>,
              <span key={`ts-${index}`} style={{ fontSize: 11.5 }}>
                {log.createdAt ? new Date(log.createdAt).toLocaleString('en-IN') : '—'}
              </span>
            ])}
          />
        )}

        <AdminPagination page={logPage} totalPages={logPages} total={logTotal} onPageChange={setLogPage} />
      </Card>

      {!isSuperAdmin && (
        <Card title="Super Admin Role & Permission Governance">
          <p className="muted" style={{ margin: 0 }}>
            Restricted control: Role assignment and scoped permission matrix edits require a <strong>Super Admin</strong> account.
          </p>
        </Card>
      )}

      {isSuperAdmin && (
        <Card title="Super Admin RBAC: Roles & Granular Permissions">
          <div className="stack" style={{ gap: 14 }}>
            <Table
              cols={['User', 'Current Role', 'Assign Role']}
              rows={users.slice(0, 20).map((u) => {
                const uid = u.uid || u._id
                return [
                  <div key={`ru-${uid}`}>
                    <b>{u.name}</b>
                    <div className="muted" style={{ fontSize: 11.5 }}>{u.email}</div>
                  </div>,
                  <RoleBadge key={`rr-${uid}`} role={u.role} />,
                  <select
                    key={`rs-${uid}`}
                    value={u.role}
                    disabled={savingUid === uid}
                    onChange={(e) => handleRoleChange(u, e.target.value)}
                    style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #D0D5DD', fontSize: 12 }}
                  >
                    <option value="user">user (Job Seeker)</option>
                    <option value="recruiter">recruiter</option>
                    <option value="admin">admin</option>
                    <option value="super_admin">super_admin</option>
                  </select>
                ]
              })}
            />

            {privilegedUsers.length > 0 && (
              <div className="stack" style={{ gap: 12, marginTop: 8 }}>
                <strong style={{ fontSize: 13.5 }}>Scoped Permission Matrix (Admins & Recruiters)</strong>
                {privilegedUsers.map((adminUser) => {
                  const uid = adminUser.uid || adminUser._id
                  const selected = permissionDrafts[uid] || []
                  return (
                    <Card key={uid} title={`${adminUser.name} (${adminUser.email}) · ${selected.length} permissions`}>
                      <div className="row end" style={{ marginBottom: 10 }}>
                        <Btn v="sm primary" disabled={savingUid === uid} onClick={() => savePermissions(uid)}>
                          Save Permissions
                        </Btn>
                      </div>
                      <div className="grid3" style={{ gap: 10 }}>
                        {Object.entries(PERMISSION_GROUPS).map(([groupName, perms]) => {
                          const allChecked = perms.every((p) => selected.includes(p))
                          return (
                            <div key={groupName} style={{ border: '1px solid #EAEEF2', borderRadius: 10, padding: 10, background: '#FAFBFD' }}>
                              <div className="row between" style={{ marginBottom: 6 }}>
                                <strong style={{ fontSize: 12 }}>{groupName}</strong>
                                <button
                                  type="button"
                                  className="rc-btn sm"
                                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                                  onClick={() => toggleCategory(uid, perms)}
                                >
                                  {allChecked ? 'Clear' : 'All'}
                                </button>
                              </div>
                              <div className="stack" style={{ gap: 4 }}>
                                {perms.map((perm) => (
                                  <label key={perm} className="row" style={{ gap: 6, fontSize: 11.5, cursor: 'pointer' }}>
                                    <input
                                      type="checkbox"
                                      checked={selected.includes(perm)}
                                      onChange={() => togglePermission(uid, perm)}
                                    />
                                    <span>{perm}</span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
