import { useState, useEffect, useCallback } from 'react'
import { Table, Badge, Btn, Avatar } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { AdminPagination, RoleBadge, maskAadhaarClient, statusTone } from './AdminControls.jsx'

export default function AdminUsersTab({ isSuperAdmin = false, onNotify, onRequestConfirm, onRefreshDashboard }) {
  const { currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyUid, setBusyUid] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { page, limit: 10 }
      if (search.trim()) params.search = search.trim()
      if (roleFilter) params.role = roleFilter
      if (statusFilter) params.status = statusFilter
      const res = await api.getAdminUsers(params)
      setUsers(res.users || [])
      setTotal(res.total || 0)
      setTotalPages(res.totalPages || 1)
    } catch (err) {
      setError(err.message || 'Failed to load platform users')
    } finally {
      setLoading(false)
    }
  }, [page, search, roleFilter, statusFilter])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleStatusChange = (u, nextStatus, destructive = false) => {
    const uid = u.uid || u._id
    const exec = async () => {
      try {
        setBusyUid(uid)
        await api.updateUserStatus(uid, nextStatus)
        onNotify(`User ${u.name || u.email} status updated to "${nextStatus}".`)
        loadUsers()
        onRefreshDashboard?.()
      } catch (err) {
        onNotify(`Error: ${err.message}`)
      } finally {
        setBusyUid(null)
      }
    }

    if (destructive) {
      onRequestConfirm({
        title: nextStatus === 'suspended' ? 'Suspend User Account' : 'Reject Account',
        message: `Are you sure you want to mark ${u.name || u.email} (${u.role}) as "${nextStatus}"?`,
        tone: 'danger',
        confirmLabel: nextStatus === 'suspended' ? 'Suspend User' : 'Reject',
        onConfirm: exec
      })
    } else {
      exec()
    }
  }

  const handleRoleChange = (u, nextRole) => {
    if (!isSuperAdmin) return
    const uid = u.uid || u._id
    onRequestConfirm({
      title: 'Change User Role',
      message: `Change ${u.name || u.email} role from "${u.role}" to "${nextRole}"?`,
      confirmLabel: 'Update Role',
      onConfirm: async () => {
        try {
          setBusyUid(uid)
          await api.updateUserRole(uid, nextRole)
          onNotify(`Updated ${u.email} role to "${nextRole}".`)
          loadUsers()
          onRefreshDashboard?.()
        } catch (err) {
          onNotify(`Error: ${err.message}`)
        } finally {
          setBusyUid(null)
        }
      }
    })
  }

  const handleDelete = (u) => {
    if (!isSuperAdmin) return
    const uid = u.uid || u._id
    onRequestConfirm({
      title: 'Delete User Permanently',
      message: `Permanently delete ${u.email}? This action cannot be undone.`,
      tone: 'danger',
      confirmLabel: 'Delete Account',
      onConfirm: async () => {
        try {
          setBusyUid(uid)
          await api.deleteAdminUser(uid)
          onNotify(`Deleted user ${u.email}.`)
          loadUsers()
          onRefreshDashboard?.()
        } catch (err) {
          onNotify(`Error: ${err.message}`)
        } finally {
          setBusyUid(null)
        }
      }
    })
  }

  return (
    <div style={{ marginTop: 12 }}>
      {!isSuperAdmin && (
        <p className="toast" style={{ marginBottom: 12, background: '#F8FAFC', borderColor: '#D0D5DD', color: '#344054' }}>
          Viewing with <strong>Admin</strong> permissions: you can approve, suspend, or reactivate accounts. Role reassignment and permanent user deletion require <strong>Super Admin</strong> access.
        </p>
      )}

      <div className="row" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <input
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          placeholder="Search name, email, username, company..."
          style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        />
        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        >
          <option value="">All Roles</option>
          <option value="user">Job Seekers (user)</option>
          <option value="recruiter">Recruiters</option>
          <option value="admin">Admins</option>
          <option value="superadmin">Super Admins</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        >
          <option value="">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {error && <p className="toast" role="alert">{error}</p>}

      {loading ? (
        <p className="muted" style={{ padding: 16 }}>Loading platform users...</p>
      ) : users.length === 0 ? (
        <p className="empty">No users match your search and filter criteria.</p>
      ) : (
        <Table
          cols={['User', 'Role Assignment', 'Status', 'KYC / Metadata', 'Actions']}
          rows={users.map((u) => {
            const uid = u.uid || u._id
            const isSelf = Boolean(currentUser?.uid && String(currentUser.uid) === String(uid))
            const maskedAadhaar = maskAadhaarClient(u.aadhaarMasked || u.aadhaarNumber)
            return [
              <div key={`u-${uid}`} className="row" style={{ gap: 10, alignItems: 'center' }}>
                <Avatar name={u.name || u.email || 'User'} />
                <div>
                  <b>{u.name || u.username || 'User'}</b> {isSelf && <Badge tone="info">You</Badge>}
                  <div className="muted" style={{ fontSize: 11.5 }}>{u.email}</div>
                  {u.companyName && <div className="muted" style={{ fontSize: 11 }}>{u.companyName}</div>}
                </div>
              </div>,
              <div key={`role-${uid}`} className="row" style={{ gap: 6 }}>
                <RoleBadge role={u.role} />
                <select
                  aria-label={`Role for ${u.email}`}
                  value={u.role || 'user'}
                  disabled={!isSuperAdmin || isSelf || busyUid === uid}
                  title={!isSuperAdmin ? 'Super Admin access required to change roles' : isSelf ? 'Cannot demote your own account' : 'Change role'}
                  onChange={(e) => handleRoleChange(u, e.target.value)}
                  style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #D0D5DD', fontSize: 11.5 }}
                >
                  <option value="user">user</option>
                  <option value="recruiter">recruiter</option>
                  <option value="admin">admin</option>
                  <option value="superadmin">superadmin</option>
                </select>
              </div>,
              <Badge key={`st-${uid}`} tone={statusTone(u.status || 'approved')}>{u.status || 'approved'}</Badge>,
              <div key={`meta-${uid}`} style={{ fontSize: 11.5 }}>
                {maskedAadhaar ? <Badge tone="ok">Aadhaar {maskedAadhaar}</Badge> : <span className="muted">No KYC doc</span>}
              </div>,
              <div key={`act-${uid}`} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {u.status !== 'approved' && (
                  <Btn v="sm primary" disabled={busyUid === uid} onClick={() => handleStatusChange(u, 'approved')}>
                    {u.status === 'suspended' ? 'Reactivate' : 'Approve'}
                  </Btn>
                )}
                {u.status === 'pending' && (
                  <Btn v="sm danger" disabled={busyUid === uid} onClick={() => handleStatusChange(u, 'rejected', true)}>
                    Reject
                  </Btn>
                )}
                {u.status === 'approved' && (
                  <Btn v="sm danger" disabled={isSelf || busyUid === uid} onClick={() => handleStatusChange(u, 'suspended', true)}>
                    Suspend
                  </Btn>
                )}
                <Btn
                  v="sm danger"
                  disabled={!isSuperAdmin || isSelf || busyUid === uid}
                  title={!isSuperAdmin ? 'Super Admin only' : isSelf ? 'Cannot delete yourself' : 'Delete user permanently'}
                  onClick={() => handleDelete(u)}
                >
                  Delete
                </Btn>
              </div>
            ]
          })}
        />
      )}

      <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
    </div>
  )
}
