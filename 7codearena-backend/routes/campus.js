import { Router } from 'express'
import { getCampusDrives, createCampusDrive, updateCampusDrive } from '../controllers/campusController.js'

const router = Router()

router.get('/', getCampusDrives)
router.post('/', createCampusDrive)
router.patch('/:id(\\d+)', updateCampusDrive)
router.put('/:id(\\d+)', updateCampusDrive)

export default router
