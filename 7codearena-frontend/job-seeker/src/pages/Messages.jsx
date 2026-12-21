import { useState, useEffect, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Tabs, Field, Btn, Empty } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export default function Messages() {
  const { unread, setUnread, apps = [], jobs = [] } = useOutletContext() || {}
  const [tab, setTab] = useState('Messages')
  const [selectedAppId, setSelectedAppId] = useState('')
  const [messages, setMessages] = useState([])
  const [notifications, setNotifications] = useState([])
  const [resumes, setResumes] = useState([])
  const [selectedResume, setSelectedResume] = useState('')
  const [notifSearch, setNotifSearch] = useState('')
  const [notifFilter, setNotifFilter] = useState('all')
  const [notifPage, setNotifPage] = useState(1)
  const NOTIFS_PER_PAGE = 8
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [error, setError] = useState('')
  const [t, setT] = useState('')
  const [sending, setSending] = useState(false)

  const threads = useMemo(() => {
    return (apps || []).map((a) => {
      const matchedJob = (jobs || []).find((j) => String(j.id) === String(a.jobId))
      return {
        id: String(a.id),
        company: a.company || matchedJob?.company || 'Hiring Team',
        role: a.role || matchedJob?.title || 'Applied Role',
        status: a.status || 'Applied'
      }
    })
  }, [apps, jobs])

  const activeThread = useMemo(() => {
    if (!threads.length) return null
    return threads.find((th) => th.id === String(selectedAppId)) || threads[0]
  }, [threads, selectedAppId])

  useEffect(() => {
    if (!selectedAppId && threads.length > 0) {
      setSelectedAppId(threads[0].id)
    }
  }, [threads, selectedAppId])

  const loadData = async () => {
    if (!api.getAuthToken?.()) {
      setMessages([])
      setNotifications([])
      setResumes([])
      setLoading(false)
      return
    }
    try {
      const [msgsRes, notifsRes, resumesRes] = await Promise.all([
        api.getMessages(null, activeThread?.id || null),
        api.getNotifications({ page: 1, limit: 100 }),
        api.getResumes().catch(() => [])
      ])
      const msgList = Array.isArray(msgsRes) ? msgsRes : (msgsRes?.messages || [])
      const notifList = Array.isArray(notifsRes) ? notifsRes : (notifsRes?.notifications || [])
      const resumeList = Array.isArray(resumesRes) ? resumesRes : []
      setMessages(msgList)
      setNotifications(notifList)
      setResumes(resumeList)
      if (!selectedResume && resumeList.length) {
        const def = resumeList.find((r) => r.isDefault) || resumeList[0]
        if (def?.name) setSelectedResume(def.name)
      }
      if (setUnread) setUnread(notifList.filter((n) => !n.read).length)
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load conversations and alerts.')
      console.warn('Error loading messages/notifications:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      loadData()
    }, 12000)
    return () => clearInterval(interval)
  }, [activeThread?.id])

  const handleSend = async () => {
    if (!t.trim() || sending) return
    if (!api.getAuthToken?.()) {
      setError('Please sign in to send messages.')
      return
    }
    setSending(true)
    setError('')
    const textToSend = t.trim()
    setT('')
    try {
      const newMsg = await api.sendMessage(textToSend, null, 'seeker', undefined, activeThread?.id || null)
      setMessages(prev => [...prev, newMsg])
    } catch (err) {
      setT(textToSend)
      setError(err.message || 'Failed to send message.')
      console.error('Send message error:', err)
    } finally {
      setSending(false)
    }
  }

  const handleAttachResume = () => {
    const resumeObj = resumes.find((r) => r.name === selectedResume) || resumes[0]
    if (!resumeObj) {
      setError('No uploaded resume found in Documents. Upload one first to attach it.')
      return
    }
    const label = `[Attached Resume: ${resumeObj.name}${resumeObj.fileUrl ? ` (${resumeObj.fileUrl})` : ''}]`
    setT((prev) => (prev.trim() ? `${prev.trim()} ${label}` : label))
  }

  const toggleNotif = async (notif) => {
    const prev = notifications
    const nextRead = !notif.read
    setNotifications(curr => curr.map(n => n.id === notif.id ? { ...n, read: nextRead } : n))
    try {
      if (nextRead) await api.markNotificationRead(notif.id)
      else await api.markNotificationUnread(notif.id)
      if (setUnread) setUnread(Math.max(0, unread + (notif.read ? 1 : -1)))
    } catch (err) {
      setNotifications(prev)
      setError(err.message || 'Could not update notification.')
    }
  }

  const markAllRead = async () => {
    const prev = notifications
    setNotifications(curr => curr.map(n => ({ ...n, read: true })))
    try {
      await api.markAllNotificationsRead()
      if (setUnread) setUnread(0)
    } catch (err) {
      setNotifications(prev)
      setError(err.message || 'Could not mark notifications read.')
    }
  }

  const deleteNotif = async (id) => {
    const prev = notifications
    const next = prev.filter(n => n.id !== id)
    setNotifications(next)
    try {
      await api.deleteNotification(id)
      if (setUnread) setUnread(next.filter(n => !n.read).length)
    } catch (err) {
      setNotifications(prev)
      setError(err.message || 'Could not delete notification.')
    }
  }

  const filteredNotifs = notifications.filter((n) => {
    if (notifFilter === 'unread' && n.read) return false
    if (notifFilter === 'read' && !n.read) return false
    const q = notifSearch.trim().toLowerCase()
    if (q && !`${n.title || ''} ${n.type || ''} ${n.time || ''}`.toLowerCase().includes(q)) return false
    return true
  })
  const totalNotifPages = Math.max(1, Math.ceil(filteredNotifs.length / NOTIFS_PER_PAGE))
  const safeNotifPage = Math.min(notifPage, totalNotifPages)
  const pagedNotifs = filteredNotifs.slice((safeNotifPage - 1) * NOTIFS_PER_PAGE, safeNotifPage * NOTIFS_PER_PAGE)

  return (
    <>
      <PageHead title="Messages and notifications" sub="Recruiter conversations and platform alerts" />
      {error && <div className="rc-badge bad" role="alert" style={{ marginBottom: 10 }}>{error}</div>}
      <Card>
        <Tabs items={['Messages', 'Notifications']} value={tab} onChange={setTab} />
        {!api.getAuthToken?.() ? (
          <Empty>Sign in to message recruiters and view your personal notifications.</Empty>
        ) : loading ? (
          <p className="muted">Loading conversations and notifications...</p>
        ) : tab === 'Messages' ? (
          <div className="stack">
            <div className="row between wrap" style={{ gap: 10, alignItems: 'center' }}>
              <p className="muted" style={{ margin: 0 }}>
                {activeThread
                  ? `Conversation with ${activeThread.company} · ${activeThread.role} (${activeThread.status})`
                  : 'General Recruiter Inbox'}
              </p>
              {threads.length > 0 && (
                <select
                  value={activeThread?.id || ''}
                  onChange={(e) => setSelectedAppId(e.target.value)}
                  aria-label="Select application thread"
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
                >
                  {threads.map((th) => (
                    <option key={th.id} value={th.id}>
                      {th.company} — {th.role}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="thread">
              {messages.length === 0 ? (
                <p className="muted">No messages yet. Send a note to the hiring team below.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={'bubble' + (m.sender === 'seeker' ? ' me' : '')}>
                    <div style={{ fontSize: 11, opacity: 0.75, marginBottom: 2 }}>
                      {m.senderName || (m.sender === 'seeker' ? 'You' : 'Recruiter')} · {m.time || 'Recent'}
                    </div>
                    <div>{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <Field label="Reply" wide>
              <textarea
                rows="3"
                value={t}
                placeholder="Type your message to the recruiter..."
                onChange={(e) => setT(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSend()
                  }
                }}
              />
            </Field>
            <div className="row between wrap" style={{ gap: 8 }}>
              <div className="row wrap" style={{ gap: 6, alignItems: 'center' }}>
                {resumes.length > 0 && (
                  <select
                    value={selectedResume}
                    onChange={(e) => setSelectedResume(e.target.value)}
                    aria-label="Select resume to reference"
                    style={{ padding: '6px 9px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12 }}
                  >
                    {resumes.map((r) => (
                      <option key={r.id || r.name} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                )}
                <Btn v="sm" type="button" onClick={handleAttachResume}>
                  Attach Resume Reference
                </Btn>
              </div>
              <Btn v="primary" disabled={sending || !t.trim()} onClick={handleSend}>
                {sending ? 'Sending...' : 'Send'}
              </Btn>
            </div>
          </div>
        ) : (
          <div className="stack" style={{ gap: 12 }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <div className="row wrap" style={{ gap: 8 }}>
                <input
                  type="search"
                  value={notifSearch}
                  onChange={(e) => { setNotifSearch(e.target.value); setNotifPage(1) }}
                  placeholder="Search notifications..."
                  aria-label="Search notifications"
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
                />
                <select
                  value={notifFilter}
                  onChange={(e) => { setNotifFilter(e.target.value); setNotifPage(1) }}
                  aria-label="Filter notifications"
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
                >
                  <option value="all">All</option>
                  <option value="unread">Unread</option>
                  <option value="read">Read</option>
                </select>
              </div>
              {notifications.some(n => !n.read) && (
                <Btn v="sm" type="button" onClick={markAllRead}>Mark all read</Btn>
              )}
            </div>
            {filteredNotifs.length === 0 ? (
              <Empty>No notifications match your current filter.</Empty>
            ) : (
              <>
                {pagedNotifs.map((n) => (
                  <div className="li" key={n.id}>
                    <div className="grow">
                      <b style={{ fontWeight: n.read ? 400 : 700 }}>{n.title}</b>
                      <div className="muted">{n.read ? 'Read' : 'Unread'} · {n.time}</div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      <Btn v="sm" onClick={() => toggleNotif(n)}>
                        {n.read ? 'Mark unread' : 'Mark read'}
                      </Btn>
                      <Btn v="sm danger" onClick={() => deleteNotif(n.id)}>
                        Delete
                      </Btn>
                    </div>
                  </div>
                ))}
                {totalNotifPages > 1 && (
                  <div className="row between items-center" style={{ fontSize: 12 }}>
                    <span className="muted">Page {safeNotifPage} of {totalNotifPages}</span>
                    <div className="row" style={{ gap: 6 }}>
                      <Btn v="sm" disabled={safeNotifPage <= 1} onClick={() => setNotifPage(p => Math.max(1, p - 1))}>Prev</Btn>
                      <Btn v="sm" disabled={safeNotifPage >= totalNotifPages} onClick={() => setNotifPage(p => Math.min(totalNotifPages, p + 1))}>Next</Btn>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Card>
    </>
  )
}
