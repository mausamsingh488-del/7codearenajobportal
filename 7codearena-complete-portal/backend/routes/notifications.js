import { Router } from 'express'
import {
  getNotifications,
  toggleNotification,
  readAllNotifications
} from '../controllers/notificationController.js'

const router = Router()

router.get('/', getNotifications)
router.post('/read-all', readAllNotifications)
router.post('/:id(\\d+)/toggle', toggleNotification)

export default router
