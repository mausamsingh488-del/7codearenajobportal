import React, { useState, useEffect } from 'react'
import { api } from '../../api.js'
import { useAuth } from '../../context/AuthContext.jsx'

export default function SuperAdmin() {
  const { currentUser, role } = useAuth()
  const [activeTab, setActiveTab] = useState('pending') // 'pending' | 'users'
  const [pendingCompanies, setPendingCompanies] = useState([])
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [actionNotice, setActionNotice] = useState('')

  const loadData = async () => {
    setLoading(true)
    try {
      const [pendingRes, usersRes] = await Promise.all([
        api.getPendingCompanies(),
        api.getAdminUsers({ search, role: roleFilter, status: statusFilter })
      ])
      if (pendingRes?.pendingCompanies) setPendingCompanies(pendingRes.pendingCompanies)
      if (usersRes?.users) setUsers(usersRes.users)
    } catch (err) {
      console.error('Failed to load superadmin data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [search, roleFilter, statusFilter])

  const handleStatusChange = async (uid, newStatus) => {
    try {
      await api.updateUserStatus(uid, newStatus)
      setActionNotice(`User status updated to "${newStatus}"`)
      setTimeout(() => setActionNotice(''), 3000)
      loadData()
    } catch (err) {
      alert(`Error updating status: ${err.message}`)
    }
  }

  const handleRoleChange = async (uid, newRole) => {
    if (!window.confirm(`Are you sure you want to change this user's role to ${newRole}?`)) return
    try {
      await api.updateUserRole(uid, newRole)
      setActionNotice(`User role updated to "${newRole}"`)
      setTimeout(() => setActionNotice(''), 3000)
      loadData()
    } catch (err) {
      alert(`Error updating role: ${err.message}`)
    }
  }

  const handleDeleteUser = async (uid, userEmail) => {
    if (!window.confirm(`Are you sure you want to PERMANENTLY delete user ${userEmail}? This cannot be undone.`)) return
    try {
      await api.deleteAdminUser(uid)
      setActionNotice(`User ${userEmail} permanently deleted`)
      setTimeout(() => setActionNotice(''), 3000)
      loadData()
    } catch (err) {
      alert(`Error deleting user: ${err.message}`)
    }
  }

  // Quick stats
  const totalUsers = users.length
  const totalSeekers = users.filter(u => u.role === 'user').length
  const totalAdmins = users.filter(u => u.role === 'admin' && u.status === 'approved').length
  const totalPending = pendingCompanies.length

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-left">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-violet-950 via-zinc-900 to-zinc-950 border border-violet-500/30 p-6 md:p-8 mb-8 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-400 font-bold text-xs uppercase tracking-wider border border-violet-500/30">
                Superadmin Control Center
              </span>
              <span className="text-xs text-zinc-400">Strictly Confidential</span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">Platform Governance & Approvals</h1>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
              Manage all candidate accounts, review and approve company registrations, configure roles, and audit security permissions.
            </p>
          </div>
          <button
            onClick={loadData}
            className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold flex items-center gap-2 self-start md:self-auto border border-zinc-700 transition"
          >
            <span>🔄</span> Refresh Data
          </button>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <div className="bg-zinc-900/80 border border-zinc-800 p-4 rounded-2xl">
            <span className="text-xs text-zinc-400">Pending Companies</span>
            <div className="text-2xl font-black text-amber-400 mt-1">{totalPending}</div>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800 p-4 rounded-2xl">
            <span className="text-xs text-zinc-400">Approved Companies</span>
            <div className="text-2xl font-black text-emerald-400 mt-1">{totalAdmins}</div>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800 p-4 rounded-2xl">
            <span className="text-xs text-zinc-400">Active Job Seekers</span>
            <div className="text-2xl font-black text-violet-400 mt-1">{totalSeekers}</div>
          </div>
          <div className="bg-zinc-900/80 border border-zinc-800 p-4 rounded-2xl">
            <span className="text-xs text-zinc-400">Total Registered</span>
            <div className="text-2xl font-black text-white mt-1">{totalUsers}</div>
          </div>
        </div>
      </div>

      {/* Action Notification */}
      {actionNotice && (
        <div className="mb-6 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center gap-2">
          <span>✔</span>
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-zinc-800 mb-6 gap-2">
        <button
          onClick={() => setActiveTab('pending')}
          className={`py-3 px-5 text-sm font-bold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'pending'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>⏳ Pending Companies</span>
          {pendingCompanies.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs bg-amber-500/20 text-amber-300 font-extrabold border border-amber-500/30">
              {pendingCompanies.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`py-3 px-5 text-sm font-bold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'users'
              ? 'border-violet-500 text-violet-400'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>👥 All Platform Users</span>
          <span className="px-2 py-0.5 rounded-full text-xs bg-violet-500/20 text-violet-300 font-extrabold">
            {users.length}
          </span>
        </button>
      </div>

      {/* TAB 1: PENDING COMPANIES */}
      {activeTab === 'pending' && (
        <div>
          {pendingCompanies.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-zinc-900/40 border border-zinc-800/80">
              <div className="text-3xl mb-2">🎉</div>
              <h3 className="text-lg font-bold text-white">All caught up!</h3>
              <p className="text-zinc-400 text-sm mt-1">There are no company registrations waiting for review.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingCompanies.map((company) => (
                <div
                  key={company.uid}
                  className="p-5 rounded-2xl bg-zinc-900/80 border border-amber-500/30 hover:border-amber-500/50 transition flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold border border-amber-500/30">
                        Pending Verification
                      </span>
                      <span className="text-xs text-zinc-500">UID: {company.uid.slice(0, 10)}...</span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{company.companyName || company.name}</h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      Contact: <strong className="text-zinc-200">{company.name}</strong> • Email:{' '}
                      <strong className="text-zinc-200">{company.email}</strong>
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Registered on: {new Date(company.createdAt || Date.now()).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto">
                    <button
                      onClick={() => handleStatusChange(company.uid, 'approved')}
                      className="flex-1 md:flex-none px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition shadow-lg shadow-emerald-600/20"
                    >
                      ✔ Approve Company
                    </button>
                    <button
                      onClick={() => handleStatusChange(company.uid, 'rejected')}
                      className="flex-1 md:flex-none px-4 py-2 rounded-xl bg-zinc-800 hover:bg-rose-900/60 text-zinc-300 hover:text-rose-200 font-semibold text-xs border border-zinc-700 transition"
                    >
                      ✕ Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ALL USERS */}
      {activeTab === 'users' && (
        <div>
          {/* Filters Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, company..."
              className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:outline-none text-white text-sm"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:outline-none text-white text-sm"
            >
              <option value="">All Roles</option>
              <option value="user">Job Seeker (user)</option>
              <option value="admin">Recruiter (admin)</option>
              <option value="superadmin">Superadmin</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:outline-none text-white text-sm"
            >
              <option value="">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {/* Users Table */}
          <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60">
            <table className="w-full text-left text-sm text-zinc-300">
              <thead className="bg-zinc-900 border-b border-zinc-800 text-xs text-zinc-400 uppercase">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-zinc-850/40 transition">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{u.name}</div>
                      <div className="text-xs text-zinc-400">{u.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          u.role === 'superadmin'
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                            : u.role === 'admin'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.status === 'approved'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : u.status === 'pending'
                            ? 'bg-amber-500/10 text-amber-400'
                            : u.status === 'suspended'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-400">
                      {u.companyName || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Status dropdown */}
                        <select
                          value={u.status}
                          onChange={(e) => handleStatusChange(u.uid, e.target.value)}
                          className="bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 rounded-lg px-2 py-1"
                        >
                          <option value="approved">Approve</option>
                          <option value="pending">Pending</option>
                          <option value="rejected">Reject</option>
                          <option value="suspended">Suspend</option>
                        </select>

                        {/* Role dropdown */}
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.uid, e.target.value)}
                          className="bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 rounded-lg px-2 py-1"
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                          <option value="superadmin">Superadmin</option>
                        </select>

                        {/* Delete button */}
                        <button
                          onClick={() => handleDeleteUser(u.uid, u.email)}
                          title="Delete User"
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-900/60 text-zinc-400 hover:text-rose-300 transition"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
