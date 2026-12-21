import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { AppError } from '../../utils/errors.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const UPLOADS_ROOT = path.resolve(__dirname, '..', '..', 'uploads')

const ALLOWED_CATEGORIES = new Set(['resumes', 'applications', 'logos', 'photos'])

export function assertSafeCategory(category) {
  const clean = String(category || '').trim().toLowerCase()
  if (!ALLOWED_CATEGORIES.has(clean)) {
    throw new AppError('Invalid storage category.', 400)
  }
  return clean
}

export function assertSafeFilename(filename) {
  const raw = String(filename || '')
  if (!raw || raw.includes('..') || raw.includes('/') || raw.includes('\\') || raw.includes('\0')) {
    throw new AppError('Invalid filename: path traversal is not allowed.', 400)
  }
  const base = path.basename(raw)
  if (!base || base === '.' || base === '..' || base !== raw) {
    throw new AppError('Invalid filename.', 400)
  }
  return base
}

export function sanitizeUploadFilename(originalName, prefix = 'file') {
  const baseRaw = path.basename(String(originalName || 'file'))
  const ext = path.extname(baseRaw).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10)
  const stem = path
    .basename(baseRaw, path.extname(baseRaw))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'document'
  const cleanPrefix = String(prefix || 'file').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'file'
  const rand = Math.random().toString(36).slice(2, 8)
  return `${cleanPrefix}-${Date.now()}-${rand}-${stem}${ext}`
}

function resolveLocalDiskPath(storageKey) {
  const parts = String(storageKey || '').split('/').filter(Boolean)
  if (parts.length !== 2) {
    throw new AppError('Invalid storage key.', 400)
  }
  const category = assertSafeCategory(parts[0])
  const filename = assertSafeFilename(parts[1])
  const categoryDir = path.resolve(UPLOADS_ROOT, category)
  const targetPath = path.resolve(categoryDir, filename)
  if (!targetPath.startsWith(categoryDir + path.sep)) {
    throw new AppError('Forbidden storage path.', 403)
  }
  return { category, filename, categoryDir, targetPath }
}

export const localDiskAdapter = {
  providerName: 'local',

  async saveFile({ buffer, originalName, prefix = 'file', category = 'applications' }) {
    const safeCategory = assertSafeCategory(category)
    const safeFilename = sanitizeUploadFilename(originalName, prefix)
    const categoryDir = path.resolve(UPLOADS_ROOT, safeCategory)
    fs.mkdirSync(categoryDir, { recursive: true })
    const targetPath = path.resolve(categoryDir, safeFilename)
    if (!targetPath.startsWith(categoryDir + path.sep)) {
      throw new AppError('Invalid storage target path.', 400)
    }
    await fs.promises.writeFile(targetPath, buffer)
    return {
      storageProvider: 'local',
      storageKey: `${safeCategory}/${safeFilename}`,
      filename: safeFilename
    }
  },

  async readFile(storageKey) {
    const { targetPath } = resolveLocalDiskPath(storageKey)
    if (!fs.existsSync(targetPath)) {
      throw new AppError('Stored file not found.', 404)
    }
    return fs.promises.readFile(targetPath)
  },

  getFileStream(storageKey) {
    const { targetPath } = resolveLocalDiskPath(storageKey)
    if (!fs.existsSync(targetPath)) {
      throw new AppError('Stored file not found.', 404)
    }
    return fs.createReadStream(targetPath)
  },

  async deleteFile(storageKey) {
    if (!storageKey) return false
    const { targetPath } = resolveLocalDiskPath(storageKey)
    if (fs.existsSync(targetPath)) {
      await fs.promises.unlink(targetPath)
      return true
    }
    return false
  }
}
