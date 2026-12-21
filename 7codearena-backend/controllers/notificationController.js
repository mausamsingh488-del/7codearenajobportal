import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import {
  listNotifications,
  toggleNotificationRead,
  setNotificationReadState,
  markAllNotificationsRead,
  deleteNotificationRecord
} from '../services/recruiterService.js'

// GET /api/notifications
export const getNotifications = wrap(async (req, res) => {
  const list = await listNotifications(req.user, req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'notifications' })
})

// POST /api/notifications/:id/toggle
export const toggleNotification = wrap(async (req, res) => {
  return res.json(await toggleNotificationRead(req.params.id, req.user))
})

// PATCH|POST /api/notifications/:id/read
export const markNotificationRead = wrap(async (req, res) => {
  return res.json(await setNotificationReadState(req.params.id, true, req.user))
})

// PATCH|POST /api/notifications/:id/unread
export const markNotificationUnread = wrap(async (req, res) => {
  return res.json(await setNotificationReadState(req.params.id, false, req.user))
})

// POST /api/notifications/read-all
export const readAllNotifications = wrap(async (req, res) => {
  return res.json(await markAllNotificationsRead(req.user))
})

// DELETE /api/notifications/:id
export const deleteNotification = wrap(async (req, res) => {
  await deleteNotificationRecord(req.params.id, req.user)
  return res.json({ success: true, message: 'Notification deleted' })
})
