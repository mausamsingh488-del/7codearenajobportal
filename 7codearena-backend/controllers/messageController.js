import { Message, Notification, Setting } from '../models/index.js'
import { wrap, clean, cleanAll, getSetting, OLDEST_FIRST } from '../utils/helpers.js'

// GET /api/messages?candidateId=
export const getMessages = wrap(async (req, res) => {
  const candidateId = req.query.candidateId ? parseInt(req.query.candidateId, 10) : 1
  const filter = candidateId ? { candidateId } : {}
  res.json(cleanAll(await Message.find(filter).sort(OLDEST_FIRST).lean()))
})

// POST /api/messages
export const createMessage = wrap(async (req, res) => {
  const body = req.body || {}
  const profile = await getSetting(Setting, 'profile', {})
  const count = await Message.countDocuments()
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const isRecruiter = body.sender === 'recruiter'

  const created = await Message.create({
    id: count + 1,
    sender: body.sender || 'seeker',
    senderName: isRecruiter ? (body.senderName || 'Recruiter HR') : (profile?.name || 'Aarav Mehta'),
    recipientName: isRecruiter ? 'Aarav Mehta' : 'Recruiter HR',
    candidateId: body.candidateId ? parseInt(body.candidateId, 10) : 1,
    text: body.text || '',
    time: timeStr,
    date: 'Today',
    read: isRecruiter ? false : true
  })

  if (isRecruiter) {
    await Notification.create({
      id: Date.now(),
      title: `New message from ${created.get('senderName')}: "${String(body.text || '').slice(0, 40)}..."`,
      read: false,
      time: 'Just now'
    })
  }
  res.status(201).json(clean(created))
})
