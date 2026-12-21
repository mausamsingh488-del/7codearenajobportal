import path from 'node:path'
import multer from 'multer'
import { validateUploadForKind } from '../services/storage/storageAdapter.js'

const RESUME_EXTS = new Set(['.pdf', '.doc', '.docx', '.txt'])
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

function resolveFieldKind(fieldname, reqPath = '') {
  if (fieldname === 'currentPhoto' || fieldname === 'photo') return 'photo'
  if (fieldname === 'logo') return 'logo'
  if (fieldname === 'resume') {
    return String(reqPath).includes('/application') ? 'applicationResume' : 'resume'
  }
  return null
}

function fileFilter(req, file, cb) {
  const kind = resolveFieldKind(file.fieldname, req.originalUrl || req.baseUrl || '')
  if (!kind) {
    return cb(new Error(`Unexpected upload field: ${file.fieldname}`))
  }
  const ext = path.extname(file.originalname || '').toLowerCase()
  const mime = String(file.mimetype || '').toLowerCase()

  if (kind === 'resume' || kind === 'applicationResume') {
    if (RESUME_EXTS.has(ext) || mime === 'application/pdf' || mime.includes('word') || mime === 'text/plain') {
      return cb(null, true)
    }
    return cb(new Error('Invalid resume format. Please upload PDF, DOC, DOCX, or TXT.'))
  }

  if (IMAGE_EXTS.has(ext) || ['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return cb(null, true)
  }
  return cb(new Error('Invalid image format. Please upload JPG, PNG, or WEBP.'))
}

const multerInstance = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max for resume; 2 MB checked per category below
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
        try {
          const filesObj = req.files || {}
          for (const [fieldname, fileArr] of Object.entries(filesObj)) {
            const kind = resolveFieldKind(fieldname, req.originalUrl || req.baseUrl || '')
            for (const f of fileArr || []) {
              if (kind) validateUploadForKind(f, kind)
            }
          }
          next()
        } catch (valErr) {
          return res.status(valErr.statusCode || 400).json({ success: false, error: valErr.message })
        }
      })
    }
  }
}

export default upload
export { upload }
