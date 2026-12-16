import { Router } from 'express'
import { getNotifications, toggleNotification } from '../controllers/notificationController.js'

const router = Router()

router.get('/', getNotifications)
router.post('/:id(\\d+)/toggle', toggleNotification)

export default router
