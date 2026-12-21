import { Router } from 'express'
import {
  getNotifications,
  toggleNotification,
  markNotificationRead,
  markNotificationUnread,
  readAllNotifications,
  deleteNotification
} from '../controllers/notificationController.js'
import userMiddleware from '../middlewares/userMiddleware.js'

const router = Router()

router.get('/', userMiddleware, getNotifications)
router.post('/read-all', userMiddleware, readAllNotifications)
router.post('/:id/toggle', userMiddleware, toggleNotification)
router.patch('/:id/read', userMiddleware, markNotificationRead)
router.post('/:id/read', userMiddleware, markNotificationRead)
router.patch('/:id/unread', userMiddleware, markNotificationUnread)
router.post('/:id/unread', userMiddleware, markNotificationUnread)
router.delete('/:id', userMiddleware, deleteNotification)

export default router
