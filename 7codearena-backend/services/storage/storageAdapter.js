import path from 'node:path'
import { AppError } from '../../utils/errors.js'
import { localDiskAdapter } from './localDiskAdapter.js'

const CATEGORY_RULES = {
  resume: {
    folder: 'resumes',
    maxBytes: 5 * 1024 * 1024,
    extensions: new Set(['.pdf', '.doc', '.docx', '.txt']),
    mimePrefixes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml', 'text/plain'],
    label: 'Resume (PDF, DOC, DOCX, TXT up to 5 MB)'
  },
  applicationResume: {
    folder: 'applications',
    maxBytes: 5 * 1024 * 1024,
    extensions: new Set(['.pdf', '.doc', '.docx', '.txt']),
    mimePrefixes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml', 'text/plain'],
    label: 'Application Resume (PDF, DOC, DOCX, TXT up to 5 MB)'
  },
  photo: {
    folder: 'applications',
    maxBytes: 2 * 1024 * 1024,
    extensions: new Set(['.jpg', '.jpeg', '.png', '.webp']),
    mimePrefixes: ['image/jpeg', 'image/png', 'image/webp'],
    label: 'Photo (JPG, PNG, WEBP up to 2 MB)'
  },
  logo: {
    folder: 'logos',
    maxBytes: 2 * 1024 * 1024,
    extensions: new Set(['.jpg', '.jpeg', '.png', '.webp']),
    mimePrefixes: ['image/jpeg', 'image/png', 'image/webp'],
    label: 'Company Logo (JPG, PNG, WEBP up to 2 MB)'
  }
}

const ADAPTER_REGISTRY = {
  local: localDiskAdapter
}

export function getStorageProviderName() {
  return String(process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase() || 'local'
}

export function registerStorageAdapter(name, adapter) {
  ADAPTER_REGISTRY[String(name).toLowerCase()] = adapter
}

export function getActiveStorageAdapter(providerOverride = null) {
  const provider = String(providerOverride || getStorageProviderName()).toLowerCase()
  const adapter = ADAPTER_REGISTRY[provider]
  if (!adapter) {
    throw new AppError(
      `Storage provider "${provider}" is not registered. Add its adapter module and register it, or set STORAGE_PROVIDER=local.`,
      501
    )
  }
  return adapter
}

export function validateUploadForKind(file, kind = 'resume') {
  const rule = CATEGORY_RULES[kind]
  if (!rule) {
    throw new AppError(`Unsupported upload kind: ${kind}`, 400)
  }
  if (!file || (!file.buffer && !file.path)) {
    throw new AppError('Uploaded file buffer is missing.', 400)
  }

  const ext = path.extname(String(file.originalname || '')).toLowerCase()
  const mime = String(file.mimetype || '').toLowerCase()
  const size = Number(file.size ?? file.buffer?.length ?? 0)

  const extAllowed = rule.extensions.has(ext)
  const mimeAllowed = rule.mimePrefixes.some((p) => mime.startsWith(p))
  if (!extAllowed && !mimeAllowed) {
    throw new AppError(`Invalid file format. Expected ${rule.label}.`, 400)
  }
  if (size <= 0) {
    throw new AppError('Uploaded file cannot be empty.', 400)
  }
  if (size > rule.maxBytes) {
    const limitMb = (rule.maxBytes / (1024 * 1024)).toFixed(0)
    throw new AppError(`File exceeds maximum allowed size (${limitMb} MB).`, 400)
  }
  return rule
}

/**
 * Saves an uploaded file via the configured storage adapter and returns opaque metadata (never raw disk paths).
 */
export async function saveUploadedFile(file, { kind = 'resume', prefix = kind, provider = null } = {}) {
  const rule = validateUploadForKind(file, kind)
  const adapter = getActiveStorageAdapter(provider)
  const stored = await adapter.saveFile({
    buffer: file.buffer,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size || file.buffer?.length || 0,
    category: rule.folder,
    prefix
  })

  return {
    storageProvider: stored.storageProvider,
    storageKey: stored.storageKey,
    filename: stored.filename,
    originalName: path.basename(String(file.originalname || stored.filename)),
    mimeType: file.mimetype || 'application/octet-stream',
    size: Number(file.size ?? file.buffer?.length ?? 0),
    fileUrl: `/api/files/${stored.storageKey}`
  }
}

export function getStoredFileStream(storageKey, { provider = null } = {}) {
  const adapter = getActiveStorageAdapter(provider)
  return adapter.getFileStream(storageKey)
}

export async function readStoredFile(storageKey, { provider = null } = {}) {
  const adapter = getActiveStorageAdapter(provider)
  return adapter.readFile(storageKey)
}

export async function deleteStoredFile(storageKey, { provider = null } = {}) {
  if (!storageKey) return false
  const adapter = getActiveStorageAdapter(provider)
  return adapter.deleteFile(storageKey)
}
