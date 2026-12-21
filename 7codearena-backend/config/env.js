const corsRaw = process.env.CLIENT_URL || process.env.FRONTEND_URL || ''

export const ENV = {
  get NODE_ENV() {
    return process.env.NODE_ENV || 'development'
  },
  get PORT() {
    return Number(process.env.PORT) || 5000
  },
  get MONGODB_URI() {
    return process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/7codearena'
  },
  get JWT_SECRET_KEY() {
    return process.env.JWT_SECRET_KEY || ''
  },
  get SUPERADMIN_EMAIL() {
    return (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase()
  },
  get ALLOW_MOCK_AUTH() {
    return process.env.ALLOW_MOCK_AUTH !== 'false' && (process.env.NODE_ENV || 'development') !== 'production'
  },
  get ALLOW_DEMO_DATA() {
    return (
      String(process.env.ALLOW_DEMO_DATA || '').trim().toLowerCase() === 'true' &&
      String(process.env.NODE_ENV || 'development').trim().toLowerCase() !== 'production'
    )
  },
  get PII_ENCRYPTION_KEY() {
    return (process.env.PII_ENCRYPTION_KEY || '').trim()
  },
  get CORS_ORIGINS() {
    const raw = process.env.CLIENT_URL || process.env.FRONTEND_URL || ''
    if (raw) {
      return raw.split(',').map((origin) => origin.trim()).filter(Boolean)
    }
    return [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:5175',
      'https://7codearena-job-portal.netlify.app'
    ]
  }
}

/**
 * Validates critical security configuration before server startup.
 * Refuses to boot in production when mock auth is enabled or PII encryption key is missing.
 */
export function validateStartupConfig(env = process.env) {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toLowerCase()
  if (nodeEnv !== 'production') {
    return { ok: true, mode: nodeEnv }
  }

  const errors = []
  if (String(env.ALLOW_MOCK_AUTH || '').trim().toLowerCase() === 'true') {
    errors.push('ALLOW_MOCK_AUTH=true is forbidden in production. Set ALLOW_MOCK_AUTH=false.')
  }
  if (!String(env.PII_ENCRYPTION_KEY || '').trim()) {
    errors.push('PII_ENCRYPTION_KEY is required in production to encrypt Aadhaar/PII data.')
  }

  if (errors.length > 0) {
    throw new Error(`[Startup Security Check Failed] ${errors.join(' ')}`)
  }
  return { ok: true, mode: nodeEnv }
}

export default ENV
