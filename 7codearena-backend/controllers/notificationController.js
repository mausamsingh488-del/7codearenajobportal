import { Notification } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection } from '../utils/helpers.js'

// GET /api/notifications
export const getNotifications = wrap(async (req, res) => {
  if (isConnected) {
    try {
      return res.json(cleanAll(await Notification.find().sort(NEWEST_FIRST).lean()))
    } catch {}
  }
  res.json(getLocalCollection('notifications'))
})

// POST /api/notifications/:id/toggle
export const toggleNotification = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)

  if (isConnected) {
    try {
      const notif = await Notification.findOne({ id })
      if (notif) {
        notif.set('read', !notif.get('read'))
        await notif.save()
        return res.json(clean(notif))
      }
    } catch {}
  }

  const list = getLocalCollection('notifications')
  const notif = list.find(n => n.id === id)
  if (!notif) return res.status(404).json({ error: 'Notification not found' })
  notif.read = !notif.read
  saveLocalCollection('notifications', list)
  res.json(notif)
})
