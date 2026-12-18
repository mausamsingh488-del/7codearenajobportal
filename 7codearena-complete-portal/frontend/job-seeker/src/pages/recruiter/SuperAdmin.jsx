import { useState, useEffect, useMemo } from 'react'
import { Card, Stat, Tabs, Table, Badge, Btn, PageHead } from '../../components/UI.jsx'
import { api } from '../../utils/api.js'
import { PERMISSION_GROUPS } from '../../utils/jobConstants.js'

const TABS = ['Pending Companies', 'All Users & Roles', 'Admin Permissions', 'Audit Logs']

export default function SuperAdmin() {
  const [activeTab, setActiveTab] = useState('Pending Companies')
  const [pendingCompanies, setPendingCompanies] = useState([])
  const [users, setUsers] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [dashboard, setDashboard] = useState(null)

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [logSearch, setLogSearch] = useState('')

  const [permissionDrafts, setPermissionDrafts] = useState({})
  const [savingId, setSavingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [actionNotice, setActionNotice] = useState('')

  const notify = (msg) => {
    setActionNotice(msg)
    setTimeout(() => setActionNotice(''), 3500)
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const [pendingRes, usersRes, dashRes, logsRes] = await Promise.allSettled([
        api.getPendingCompanies(),
        api.getAdminUsers({ search, role: roleFilter, status: statusFilter }),
        api.getSuperAdminDashboard ? api.getSuperAdminDashboard().catch(() => api.getAdminDashboard()) : api.getAdminDashboard(),
        api.getSuperAdminAuditLogs ? api.getSuperAdminAuditLogs({ search: logSearch, limit: 40 }).catch(() => api.getAdminAuditLogs({ search: logSearch, limit: 40 })) : api.getAdminAuditLogs({ search: logSearch, limit: 40 })
      ])

      if (pendingRes.status === 'fulfilled' && pendingRes.value?.pendingCompanies) {
        setPendingCompanies(pendingRes.value.pendingCompanies)
      }
      if (usersRes.status === 'fulfilled' && usersRes.value?.users) {
        const list = usersRes.value.users
        setUsers(list)
        const drafts = {}
        list.forEach((u) => {
          drafts[u.uid || u._id] = Array.isArray(u.permissions) ? u.permissions : []
        })
        setPermissionDrafts(drafts)
      }
      if (dashRes.status === 'fulfilled' && dashRes.value?.data) {
        setDashboard(dashRes.value.data)
      }
      if (logsRes.status === 'fulfilled' && Array.isArray(logsRes.value?.data)) {
        setAuditLogs(logsRes.value.data)
      }
    } catch (err) {
      console.error('Failed to load superadmin data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [search, roleFilter, statusFilter, logSearch])

  const handleStatusChange = async (uid, newStatus) => {
    try {
      setSavingId(uid)
      await api.updateUserStatus(uid, newStatus)
      notify(`User status updated to "${newStatus}"`)
      loadData()
    } catch (err) {
      notify(`Error: ${err.message}`)
    } finally {
      setSavingId(null)
    }
  }

  const handleRoleChange = async (uid, newRole) => {
    if (!window.confirm(`Change this user's role to "${newRole}"?`)) return
    try {
      setSavingId(uid)
      await api.updateUserRole(uid, newRole)
      notify(`User role updated to "${newRole}"`)
      loadData()
    } catch (err) {
      notify(`Error: ${err.message}`)
    } finally {
      setSavingId(null)
    }
  }

  const handleDeleteUser = async (uid, userEmail) => {
    if (!window.confirm(`Permanently delete ${userEmail}? This cannot be undone.`)) return
    try {
      setSavingId(uid)
      await api.deleteAdminUser(uid)
      notify(`User ${userEmail} deleted`)
      loadData()
    } catch (err) {
      notify(`Error: ${err.message}`)
    } finally {
      setSavingId(null)
    }
  }

  const togglePermission = (uid, perm) => {
    setPermissionDrafts((prev) => {
      const cur = prev[uid] || []
      const next = cur.includes(perm) ? cur.filter(p => p !== perm) : [...cur, perm]
      return { ...prev, [uid]: next }
    })
  }

  const toggleCategoryPermissions = (uid, perms) => {
    setPermissionDrafts((prev) => {
      const cur = prev[uid] || []
      const hasAll = perms.every(p => cur.includes(p))
      const next = hasAll ? cur.filter(p => !perms.includes(p)) : Array.from(new Set([...cur, ...perms]))
      return { ...prev, [uid]: next }
    })
  }

  const savePermissions = async (uid) => {
    try {
      setSavingId(uid)
      const perms = permissionDrafts[uid] || []
      await api.updateUserPermissions(uid, perms)
      notify('Admin permissions saved.')
      loadData()
    } catch (err) {
      notify(`Error: ${err.message}`)
    } finally {
      setSavingId(null)
    }
  }

  const adminUsers = useMemo(() => users.filter(u => u.role === 'admin'), [users])
  const totalUsersCount = dashboard?.totalUsers ?? users.filter(u => u.role === 'user').length
  const totalAdminsCount = dashboard?.totalAdmins ?? adminUsers.length
  const totalSuperAdminsCount = dashboard?.totalSuperAdmins ?? users.filter(u => u.role === 'superadmin' || u.role === 'super_admin').length

  return (
    <>
      <PageHead title="Super Admin Manager" sub="7CodeArena Platform Governance · Approve companies, manage roles, granular permissions & audit logs">
        <Btn onClick={loadData} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</Btn>
      </PageHead>

      <div className="grid4" style={{ marginBottom: 14 }}>
        <Stat label="Pending Companies" value={pendingCompanies.length} note="Awaiting verification" tone={pendingCompanies.length ? 'warn' : 'ok'} />
        <Stat label="Administrators" value={totalAdminsCount} note="Recruiters & staff admins" tone="ok" />
        <Stat label="Job Seekers" value={totalUsersCount} note="Platform candidates" />
        <Stat label="Super Admins" value={totalSuperAdminsCount} note="Full system governance" tone="ok" />
      </div>

      {actionNotice && <p className="toast" role="status" style={{ marginBottom: 12 }}>{actionNotice}</p>}

      <Card>
        <Tabs items={TABS} value={activeTab} onChange={setActiveTab} />

        {/* TAB 1: PENDING COMPANIES */}
        {activeTab === 'Pending Companies' && (
          <div className="stack" style={{ marginTop: 12 }}>
            {pendingCompanies.length === 0 ? (
              <p className="empty">All caught up! No pending company registrations waiting for approval.</p>
            ) : (
              pendingCompanies.map((company) => {
                const uid = company.uid || company._id
                return (
                  <div key={uid} className="li" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                        <b>{company.companyName || company.name}</b>
                        <Badge tone="warn">Pending Verification</Badge>
                      </div>
                      <div className="muted" style={{ fontSize: 12.5 }}>
                        Contact: <strong>{company.name}</strong> · {company.email}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <Btn v="sm primary" disabled={savingId === uid} onClick={() => handleStatusChange(uid, 'approved')}>
                        Approve Company
                      </Btn>
                      <Btn v="sm danger" disabled={savingId === uid} onClick={() => handleStatusChange(uid, 'rejected')}>
                        Reject
                      </Btn>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

        {/* TAB 2: ALL USERS & ROLES */}
        {activeTab === 'All Users & Roles' && (
          <div className="stack" style={{ marginTop: 12 }}>
            <div className="row wrap" style={{ gap: 10 }}>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, username, email, company..."
                style={{ flex: 1, minWidth: 220 }}
              />
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="">All Roles</option>
                <option value="user">Job Seeker (user)</option>
                <option value="admin">Recruiter / Admin (admin)</option>
                <option value="superadmin">Superadmin</option>
                <option value="super_admin">Super Admin (main)</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            {users.length === 0 ? (
              <p className="empty">No users match your criteria.</p>
            ) : (
              <Table
                cols={['Account', 'Role', 'Status', 'Actions']}
                rows={users.map((u) => {
                  const uid = u.uid || u._id
                  return [
                    <div key={'u-' + uid}>
                      <b>{u.name || u.username}</b>
                      <div className="muted" style={{ fontSize: 12 }}>{u.email}</div>
                      {u.companyName && <div style={{ fontSize: 11.5, color: '#3A0F34', fontWeight: 600 }}>{u.companyName}</div>}
                    </div>,
                    <select
                      key={'r-' + uid}
                      value={u.role}
                      disabled={savingId === uid}
                      onChange={(e) => handleRoleChange(uid, e.target.value)}
                    >
                      <option value="user">user</option>
                      <option value="admin">admin</option>
                      <option value="superadmin">superadmin</option>
                      <option value="super_admin">super_admin</option>
                    </select>,
                    <Badge key={'s-' + uid} tone={u.status === 'approved' ? 'ok' : u.status === 'pending' ? 'warn' : 'bad'}>
                      {u.status || 'approved'}
                    </Badge>,
                    <div key={'act-' + uid} className="row wrap" style={{ gap: 6 }}>
                      {u.status !== 'approved' && (
                        <Btn v="sm" onClick={() => handleStatusChange(uid, 'approved')}>Approve</Btn>
                      )}
                      {u.status !== 'suspended' && (
                        <Btn v="sm" onClick={() => handleStatusChange(uid, 'suspended')}>Suspend</Btn>
                      )}
                      <Btn v="sm danger" onClick={() => handleDeleteUser(uid, u.email)}>Delete</Btn>
                    </div>
                  ]
                })}
              />
            )}
          </div>
        )}

        {/* TAB 3: GRANULAR ADMIN PERMISSIONS (matching SuperAdminManager.jsx) */}
        {activeTab === 'Admin Permissions' && (
          <div className="stack" style={{ marginTop: 12 }}>
            {adminUsers.length === 0 ? (
              <p className="empty">No admin accounts found. Promote a user to &quot;admin&quot; to manage granular permissions.</p>
            ) : (
              adminUsers.map((admin) => {
                const uid = admin.uid || admin._id
                const draft = permissionDrafts[uid] || []
                return (
                  <Card key={uid} style={{ background: '#F8FAFC', border: '1px solid #EAEEF2' }}>
                    <div className="row between wrap" style={{ gap: 8, marginBottom: 10 }}>
                      <div>
                        <h3 style={{ margin: 0 }}>{admin.name || admin.username}</h3>
                        <span className="muted" style={{ fontSize: 12 }}>
                          {admin.email} · {admin.companyName || 'Admin Staff'} · {draft.length} permissions enabled
                        </span>
                      </div>
                      <Btn v="sm primary" disabled={savingId === uid} onClick={() => savePermissions(uid)}>
                        {savingId === uid ? 'Saving...' : 'Save Permissions'}
                      </Btn>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                      {Object.entries(PERMISSION_GROUPS).map(([groupName, perms]) => {
                        const allChecked = perms.every(p => draft.includes(p))
                        return (
                          <div key={groupName} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: 10 }}>
                            <div className="row between" style={{ marginBottom: 6 }}>
                              <strong style={{ fontSize: 12.5 }}>{groupName}</strong>
                              <button
                                type="button"
                                onClick={() => toggleCategoryPermissions(uid, perms)}
                                style={{ border: 0, background: 'none', color: '#3A0F34', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                              >
                                {allChecked ? 'Clear' : 'Select All'}
                              </button>
                            </div>
                            <div className="stack" style={{ gap: 4 }}>
                              {perms.map((perm) => (
                                <label key={perm} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={draft.includes(perm)}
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
              })
            )}
          </div>
        )}

        {/* TAB 4: AUDIT LOGS */}
        {activeTab === 'Audit Logs' && (
          <div className="stack" style={{ marginTop: 12 }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search audit logs by user, email, action, IP..."
                style={{ flex: 1, minWidth: 240 }}
              />
            </div>
            {auditLogs.length === 0 ? (
              <p className="empty">No audit log events recorded yet.</p>
            ) : (
              <Table
                cols={['Action', 'Actor', 'IP Address', 'Details', 'Timestamp']}
                rows={auditLogs.map((log, i) => [
                  <Badge key={'act-' + i} tone={log.success === false ? 'bad' : 'info'}>{log.action}</Badge>,
                  <div>
                    <b>{log.username || 'System'}</b>
                    <div className="muted" style={{ fontSize: 11 }}>{log.emailId || ''}</div>
                  </div>,
                  <code key={'ip-' + i} style={{ fontSize: 11 }}>{log.ip || '—'}</code>,
                  <span style={{ fontSize: 12 }}>{log.reason || (log.metadata ? JSON.stringify(log.metadata).slice(0, 70) : '—')}</span>,
                  <span style={{ fontSize: 11.5 }}>{log.createdAt ? new Date(log.createdAt).toLocaleString('en-IN') : '—'}</span>
                ])}
              />
            )}
          </div>
        )}
      </Card>
    </>
  )
}
