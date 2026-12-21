import { Router } from 'express'
import {
  getNotifications,
  toggleNotification,
  readAllNotifications,
  deleteNotification
} from '../controllers/notificationController.js'
import userMiddleware from '../middlewares/userMiddleware.js'

const router = Router()

router.get('/', userMiddleware, getNotifications)
router.post('/read-all', userMiddleware, readAllNotifications)
router.post('/:id(\\d+)/toggle', userMiddleware, toggleNotification)
router.delete('/:id(\\d+)', userMiddleware, deleteNotification)

export default router
