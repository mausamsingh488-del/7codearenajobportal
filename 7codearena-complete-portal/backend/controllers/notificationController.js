import { wrap } from '../utils/response.js'
import {
  listNotifications,
  toggleNotificationRead,
  markAllNotificationsRead
} from '../services/recruiterService.js'

// GET /api/notifications
export const getNotifications = wrap(async (_req, res) => {
  return res.json(await listNotifications())
})

// POST /api/notifications/:id/toggle
export const toggleNotification = wrap(async (req, res) => {
  return res.json(await toggleNotificationRead(req.params.id))
})

// POST /api/notifications/read-all
export const readAllNotifications = wrap(async (_req, res) => {
  return res.json(await markAllNotificationsRead())
})
