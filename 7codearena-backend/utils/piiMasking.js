import crypto from 'node:crypto'

const ALGO = 'aes-256-gcm'

function getEncryptionKey() {
  const secret = process.env.PII_ENCRYPTION_KEY || process.env.JWT_SECRET_KEY || '7codearena-pii-dev-only-key'
  return crypto.createHash('sha256').update(String(secret)).digest()
}

/**
 * Masks any Aadhaar-like number into "XXXX-XXXX-1234" format.
 * Preserves only the last 4 digits; returns empty string when absent.
 */
export function maskAadhaarNumber(rawValue) {
  if (rawValue === null || rawValue === undefined) return ''
  const str = String(rawValue).trim()
  if (!str) return ''

  const digits = str.replace(/\D/g, '')
  if (digits.length >= 4) {
    const last4 = digits.slice(-4)
    return `XXXX-XXXX-${last4}`
  }

  // Already masked non-digit placeholder (e.g. XXXXXXXX1234 without digits? Handle safely)
  if (str.length <= 4) return 'XXXX-XXXX-XXXX'
  return `XXXX-XXXX-${str.slice(-4)}`
}

/**
 * Encrypts sensitive PII (like raw Aadhaar digits) using AES-256-GCM.
 * Never store plaintext Aadhaar when PII_ENCRYPTION_KEY is configured.
 */
export function encryptPiiValue(plainText) {
  const value = String(plainText || '').trim()
  if (!value) return ''
  const key = getEncryptionKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGO, key, iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

/**
 * Sanitizes an Application record before returning it from any API endpoint.
 * Ordinary API responses never expose raw 12-digit Aadhaar numbers or encrypted blobs.
 */
export function sanitizeApplicationPii(app) {
  if (!app || typeof app !== 'object') return app
  const copy = { ...app }
  const rawOrMasked = copy.aadhaarMasked || copy.aadhaarNumber || ''
  const masked = maskAadhaarNumber(rawOrMasked)
  const hasAadhaar = Boolean(masked || copy.hasAadhaar || copy.aadhaarEncrypted)

  delete copy.aadhaarEncrypted
  if (hasAadhaar) {
    copy.aadhaarNumber = masked
    copy.aadhaarMasked = masked
    copy.hasAadhaar = true
  } else {
    copy.aadhaarNumber = ''
    copy.aadhaarMasked = ''
    copy.hasAadhaar = false
  }
  return copy
}

export function sanitizeApplicationsList(apps = []) {
  return (Array.isArray(apps) ? apps : []).map(sanitizeApplicationPii)
}

/**
 * Sanitizes any User / Job Seeker / Recruiter profile object returned in admin APIs
 * so raw 12-digit Aadhaar numbers or encrypted blobs are never exposed.
 */
export function sanitizeUserPii(user) {
  if (!user || typeof user !== 'object') return user
  const copy = { ...user }
  const raw = copy.aadhaarMasked || copy.aadhaarNumber || ''
  const masked = maskAadhaarNumber(raw)
  const hasAadhaar = Boolean(masked || copy.hasAadhaar || copy.aadhaarEncrypted)

  delete copy.aadhaarEncrypted
  if (hasAadhaar) {
    copy.aadhaarNumber = masked
    copy.aadhaarMasked = masked
    copy.hasAadhaar = true
  } else if (copy.aadhaarNumber !== undefined || copy.aadhaarMasked !== undefined) {
    copy.aadhaarNumber = ''
    copy.aadhaarMasked = ''
    copy.hasAadhaar = false
  }

  if (copy.candidateProfile && typeof copy.candidateProfile === 'object') {
    copy.candidateProfile = sanitizeApplicationPii(copy.candidateProfile)
  }
  return copy
}
