import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const APPLICATIONS_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'applications')

fs.mkdirSync(APPLICATIONS_UPLOAD_DIR, { recursive: true })

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, APPLICATIONS_UPLOAD_DIR)
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '')
    const base = path
      .basename(file.originalname || 'file', path.extname(file.originalname || ''))
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40)
    cb(null, `${file.fieldname}-${Date.now()}-${base}${ext}`)
  }
})

const MAX_PHOTO_SIZE = 2 * 1024 * 1024 // 2 MB max for currentPhoto
const RESUME_EXTS = new Set(['.pdf', '.doc', '.docx', '.txt'])
const PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase()
  if (file.fieldname === 'resume') {
    if (RESUME_EXTS.has(ext) || file.mimetype === 'application/pdf' || file.mimetype.includes('word')) {
      return cb(null, true)
    }
    return cb(new Error('Invalid resume format. Please upload PDF, DOC, or DOCX.'))
  }

  if (file.fieldname === 'currentPhoto') {
    if (PHOTO_EXTS.has(ext) || file.mimetype.startsWith('image/')) {
      return cb(null, true)
    }
    return cb(new Error('Invalid photo format. Please upload JPG, PNG, or WEBP.'))
  }

  return cb(new Error(`Unexpected upload field: ${file.fieldname}`))
}

const multerInstance = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max for resume (photo checked at 2 MB below)
    files: 2
  }
})

// Wrapper that matches multer's `.fields(...)` API while gracefully allowing JSON-only requests
const upload = {
  fields(fieldList) {
    const handler = multerInstance.fields(fieldList)
    return (req, res, next) => {
      if (!req.is('multipart/form-data')) {
        return next()
      }
      handler(req, res, (err) => {
        if (err) {
          return res.status(400).json({ success: false, error: err.message || 'File upload failed' })
        }
        const photo = req.files?.currentPhoto?.[0]
        if (photo && photo.size > MAX_PHOTO_SIZE) {
          fs.unlink(photo.path, () => {})
          return res.status(400).json({ success: false, error: 'Current photo must be 2 MB or less.' })
        }
        next()
      })
    }
  }
}

export default upload
export { upload }
