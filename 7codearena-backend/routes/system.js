import { Router } from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getOverview } from '../controllers/systemController.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const zipFile = path.resolve(__dirname, '../7codearena-upgraded-fullstack.zip')

const router = Router()

router.get(['/', '/api', '/api/', '/api/health'], getOverview)

router.get(['/download', '/api/download'], (req, res) => {
  if (fs.existsSync(zipFile)) {
    res.download(zipFile, '7codearena-upgraded-fullstack.zip')
  } else {
    res.status(404).send('ZIP file not found')
  }
})

export default router
