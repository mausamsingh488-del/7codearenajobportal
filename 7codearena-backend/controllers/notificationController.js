import { Notification } from '../models/index.js'
import { wrap, clean, cleanAll, NEWEST_FIRST } from '../utils/helpers.js'

// GET /api/notifications
export const getNotifications = wrap(async (req, res) => {
  res.json(cleanAll(await Notification.find().sort(NEWEST_FIRST).lean()))
})

// POST /api/notifications/:id/toggle
export const toggleNotification = wrap(async (req, res) => {
  const notif = await Notification.findOne({ id: parseInt(req.params.id, 10) })
  if (!notif) return res.json({})
  notif.set('read', !notif.get('read'))
  await notif.save()
  res.json(clean(notif))
})
