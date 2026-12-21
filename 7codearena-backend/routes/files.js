import { Router } from 'express'
import userMiddleware from '../middlewares/userMiddleware.js'
import { Application, Company, Job, Resume } from '../models/index.js'
import { wrap } from '../utils/response.js'
import { AppError } from '../utils/errors.js'
import {
  doesJobBelongToRecruiter,
  doesRecordBelongToCompany,
  doesRecordBelongToUser,
  isPrivilegedAdmin
} from '../utils/ownership.js'
import { isRecruiterOrAdminRole } from '../config/roles.js'
import { listCollection, sameId } from '../services/storageService.js'
import { assertSafeCategory, assertSafeFilename } from '../services/storage/localDiskAdapter.js'
import { readStoredFile } from '../services/storage/storageAdapter.js'

const router = Router()

const MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
}

const PUBLIC_LOGO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

function resolveMimeType(filename, fallback = 'application/octet-stream') {
  const lower = String(filename || '').toLowerCase()
  const matched = Object.keys(MIME_BY_EXT).find((ext) => lower.endsWith(ext))
  return matched ? MIME_BY_EXT[matched] : fallback
}

function matchesStoredRef(candidateValue, keyPath, filename) {
  if (!candidateValue) return false
  const val = String(candidateValue).trim()
  if (!val) return false
  return (
    val === keyPath ||
    val === filename ||
    val === `/api/files/${keyPath}` ||
    val === `/uploads/${keyPath}` ||
    val.endsWith(`/${filename}`)
  )
}

function doesApplicationBelongToRecruiterCompany(appRecord, user, jobsList = []) {
  if (!appRecord || !user) return false
  if (doesRecordBelongToCompany(appRecord, user)) return true
  const jobId = appRecord.jobId ?? appRecord.job
  if (jobId !== undefined && jobId !== null) {
    const job = jobsList.find((j) => sameId(j.id ?? j._id, jobId))
    if (job && doesJobBelongToRecruiter(job, user)) return true
  }
  return false
}

async function authorizeFileAccess(category, filename, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  if (isPrivilegedAdmin(user)) return

  const keyPath = `${category}/${filename}`
  const isApprovedRecruiter =
    isRecruiterOrAdminRole(user.role) &&
    user.recruiterStatus !== 'pending' &&
    user.status !== 'suspended'

  if (category === 'resumes' || category === 'applications' || category === 'photos') {
    const [resumes, apps, jobs] = await Promise.all([
      listCollection(Resume, 'resumes', { newest: false }),
      listCollection(Application, 'applications', { newest: false }),
      listCollection(Job, 'jobs', { newest: false })
    ])

    // 1. Check Resume ownership (supports both new storageKey and legacy /uploads/applications/... links)
    const matchedResume = resumes.find(
      (r) =>
        matchesStoredRef(r.storageKey, keyPath, filename) ||
        matchesStoredRef(r.fileUrl, keyPath, filename)
    )
    if (matchedResume && matchedResume.ownerUid && String(matchedResume.ownerUid) === String(user.uid)) {
      return
    }

    // 2. Check Application ownership (candidate owner OR recruiter of the job's company)
    const matchedApps = apps.filter(
      (a) =>
        matchesStoredRef(a.resumeStorageKey, keyPath, filename) ||
        matchesStoredRef(a.photoStorageKey, keyPath, filename) ||
        matchesStoredRef(a.resumeUrl, keyPath, filename) ||
        matchesStoredRef(a.currentPhotoUrl, keyPath, filename) ||
        matchesStoredRef(a.resumeFile?.url, keyPath, filename) ||
        matchesStoredRef(a.currentPhotoFile?.url, keyPath, filename) ||
        matchesStoredRef(a.resume, keyPath, filename) ||
        matchesStoredRef(a.currentPhoto, keyPath, filename)
    )

    for (const appRecord of matchedApps) {
      if (doesRecordBelongToUser(appRecord, user)) {
        return
      }
      if (isApprovedRecruiter && doesApplicationBelongToRecruiterCompany(appRecord, user, jobs)) {
        return
      }
    }

    // 3. Fallback: if a legacy resume has no ownerUid, check if the user has an owned application by the same filename
    if (matchedResume && !matchedResume.ownerUid) {
      const userEmail = String(user.email || user.emailId || '').trim().toLowerCase()
      const linkedApp = apps.find(
        (a) =>
          (matchesStoredRef(a.resume, keyPath, filename) || matchesStoredRef(a.resumeUrl, keyPath, filename)) &&
          (doesRecordBelongToUser(a, user) || (userEmail && String(a.email || '').toLowerCase() === userEmail))
      )
      if (linkedApp) return
    }

    // If only cross-user/cross-company matches or unowned file -> 403 Forbidden
    throw new AppError('Access denied: you do not have permission to access this file.', 403)
  }

  throw new AppError('Access denied.', 403)
}

// Public read-only route strictly for company logos with safe image headers
const handlePublicLogo = wrap(async (req, res) => {
  const filename = assertSafeFilename(req.params.filename)
  const lower = filename.toLowerCase()
  const hasSafeLogoExt = Array.from(PUBLIC_LOGO_EXTS).some((ext) => lower.endsWith(ext))
  if (!hasSafeLogoExt) {
    throw new AppError('Unsupported logo format.', 400)
  }

  const storageKey = `logos/${filename}`
  const companies = await listCollection(Company, 'companies', { newest: false })
  const matched = companies.find(
    (c) => matchesStoredRef(c.logoStorageKey, storageKey, filename) || matchesStoredRef(c.logoUrl, storageKey, filename)
  )
  // If registered in DB as explicitly unverified/draft? Company logos on directory & job cards are public once uploaded
  // while keeping unreferenced raw probes blocked unless file exists for a known company or legacy upload
  if (matched?.status === 'Suspended') {
    throw new AppError('Logo unavailable.', 404)
  }

  const buf = await readStoredFile(storageKey)
  res.setHeader('Content-Type', resolveMimeType(filename, 'image/png'))
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'public, max-age=86400')
  return res.send(buf)
})

const handleProtectedDownload = wrap(async (req, res) => {
  const category = assertSafeCategory(req.params.category)
  const filename = assertSafeFilename(req.params.filename)
  const storageKey = `${category}/${filename}`

  await authorizeFileAccess(category, filename, req.user)

  const buf = await readStoredFile(storageKey)
  res.setHeader('Content-Type', resolveMimeType(filename))
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  return res.send(buf)
})

router.get('/logos/:filename', handlePublicLogo)
router.get('/:category/:filename', userMiddleware, handleProtectedDownload)

export default router
