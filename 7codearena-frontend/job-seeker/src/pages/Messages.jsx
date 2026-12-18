import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Tabs, Field, Btn } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export default function Messages() {
  const { unread, setUnread } = useOutletContext()
  const [tab, setTab] = useState('Messages')
  const [messages, setMessages] = useState([])
  const [notifications, setNotifications] = useState([])
  const [t, setT] = useState('')
  const [sending, setSending] = useState(false)

  const loadData = async () => {
    try {
      const [msgs, notifs] = await Promise.all([
        api.getMessages(1),
        api.getNotifications()
      ])
      setMessages(msgs || [])
      setNotifications(notifs || [])
      setUnread((notifs || []).filter(n => !n.read).length)
    } catch (err) {
      console.warn('Error loading messages/notifications:', err)
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 4000)
    return () => clearInterval(interval)
  }, [])

  const handleSend = async () => {
    if (!t.trim() || sending) return
    setSending(true)
    const textToSend = t.trim()
    setT('')
    try {
      const newMsg = await api.sendMessage(textToSend, 1)
      setMessages(prev => [...prev, newMsg])
    } catch (err) {
      console.error('Send message error:', err)
    } finally {
      setSending(false)
    }
  }

  const toggleNotif = async (notif) => {
    try {
      await api.toggleNotification(notif.id)
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: !n.read } : n))
      setUnread(Math.max(0, unread + (notif.read ? 1 : -1)))
    } catch (err) {
      console.error('Toggle notification error:', err)
    }
  }

  return (
    <>
      <PageHead title="Messages and notifications" sub="Recruiter conversations and platform alerts" />
      <Card>
        <Tabs items={['Messages', 'Notifications']} value={tab} onChange={setTab} />
        {tab === 'Messages' ? (
          <div className="stack">
            <p className="muted">Conversation with Northwind Labs · Frontend Engineer</p>
            <div className="thread">
              {messages.length === 0 ? (
                <p className="muted">No messages yet. Send a note to the hiring team below.</p>
              ) : (
                messages.map((m) => (
                  <p key={m.id} className={'bubble' + (m.sender === 'seeker' ? ' me' : '')}>
                    {m.text}
                  </p>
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
            <div className="row end">
              <Btn>Attach file</Btn>
              <Btn v="primary" disabled={sending || !t.trim()} onClick={handleSend}>
                {sending ? 'Sending...' : 'Send'}
              </Btn>
            </div>
          </div>
        ) : (
          notifications.map((n) => (
            <div className="li" key={n.id}>
              <div className="grow">
                <b style={{ fontWeight: n.read ? 400 : 700 }}>{n.title}</b>
                <div className="muted">{n.read ? 'Read' : 'Unread'} · {n.time}</div>
              </div>
              <Btn v="sm" onClick={() => toggleNotif(n)}>
                {n.read ? 'Mark unread' : 'Mark read'}
              </Btn>
            </div>
          ))
        )}
      </Card>
    </>
  )
}
