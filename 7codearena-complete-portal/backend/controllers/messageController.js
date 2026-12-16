import { Message } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, OLDEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/messages?candidateId=
export const getMessages = wrap(async (req, res) => {
  let list = []
  if (isConnected) {
    try {
      list = cleanAll(await Message.find().sort(OLDEST_FIRST).lean())
    } catch {
      list = getLocalCollection('messages')
    }
  } else {
    list = getLocalCollection('messages')
  }

  const { candidateId } = req.query
  if (candidateId) {
    list = list.filter(m => !m.candidateId || m.candidateId === parseInt(candidateId, 10))
  }
  res.json(list)
})

// POST /api/messages
export const createMessage = wrap(async (req, res) => {
  const body = req.body || {}
  const list = getLocalCollection('messages')
  const newMsg = {
    id: list.length + 1,
    candidateId: parseInt(body.candidateId || 1, 10),
    sender: body.sender || 'seeker',
    senderName: body.senderName || (body.sender === 'recruiter' ? 'Talent Team' : 'Aarav Mehta'),
    text: body.text || '',
    time: 'Just now'
  }

  if (isConnected) {
    try {
      const created = await Message.create(newMsg)
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('messages', [...list, newMsg])
  res.status(201).json(newMsg)
})
