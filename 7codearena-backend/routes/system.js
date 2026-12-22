import { Router } from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getHealthStatus, getOverview } from '../controllers/systemController.js'
import superAdminMiddleware from '../middlewares/superAdminMiddleware.js'
import { getPlatformSettings } from '../services/adminService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const zipFile = path.resolve(__dirname, '../7codearena-upgraded-fullstack.zip')

const router = Router()

router.get('/health', getHealthStatus)
router.get('/api/health', getHealthStatus)
router.get(['/', '/api', '/api/'], getOverview)
router.get('/api/platform-status', async (_req, res, next) => {
  try {
    const settings = await getPlatformSettings()
    return res.json({
      success: true,
      allowPublicRegistration: settings.allowPublicRegistration !== false,
      defaultJobExpiryDays: settings.defaultJobExpiryDays || 30,
      maintenanceBanner: settings.maintenanceBanner || ''
    })
  } catch (err) {
    return next(err)
  }
})

router.get(['/download', '/api/download'], superAdminMiddleware, (_req, res) => {
  if (String(process.env.ENABLE_ARCHIVE_DOWNLOAD || '').toLowerCase() !== 'true') {
    return res.status(404).json({ success: false, error: 'Archive download is disabled.' })
  }
  if (fs.existsSync(zipFile)) {
    return res.download(zipFile, '7codearena-upgraded-fullstack.zip')
  }
  return res.status(404).json({ success: false, error: 'ZIP file not found' })
})

export default router
