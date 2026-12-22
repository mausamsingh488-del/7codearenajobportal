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
      return raw
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => Boolean(origin) && origin !== '*')
    }
    return [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:5175',
      'https://7codearena-job-portal.netlify.app'
    ]
  },
  get TRUST_PROXY() {
    const raw = String(process.env.TRUST_PROXY ?? '').trim().toLowerCase()
    if (raw === 'true') return 1
    if (raw === 'false') return false
    if (raw && Number.isFinite(Number(raw))) return Number(raw)
    return this.NODE_ENV === 'production' ? 1 : false
  }
}

export function getSessionCookieOptions(isProd = ENV.NODE_ENV === 'production') {
  return {
    httpOnly: true,
    secure: Boolean(isProd),
    sameSite: isProd ? 'none' : 'lax',
    path: '/'
  }
}

/**
 * Inspects all recommended and required production environment variables without exposing secret values.
 */
export function validateProductionEnvReport(env = process.env) {
  const missingRequired = []
  const warnings = []

  if (String(env.ALLOW_MOCK_AUTH || '').trim().toLowerCase() === 'true') {
    missingRequired.push('ALLOW_MOCK_AUTH must be false in production')
  }
  if (String(env.ALLOW_DEMO_DATA || '').trim().toLowerCase() === 'true') {
    missingRequired.push('ALLOW_DEMO_DATA must be false in production')
  }
  if (!String(env.PII_ENCRYPTION_KEY || '').trim()) {
    missingRequired.push('PII_ENCRYPTION_KEY')
  }
  if (!String(env.MONGODB_URI || '').trim()) {
    warnings.push('MONGODB_URI is unset')
  }
  const hasFirebase =
    Boolean(String(env.FIREBASE_PROJECT_ID || '').trim()) &&
    Boolean(String(env.FIREBASE_CLIENT_EMAIL || '').trim()) &&
    Boolean(String(env.FIREBASE_PRIVATE_KEY || '').trim())
  if (!hasFirebase && !String(env.JWT_SECRET_KEY || '').trim()) {
    warnings.push('Neither Firebase Admin credentials nor JWT_SECRET_KEY is set')
  }
  const rawCors = String(env.CLIENT_URL || env.FRONTEND_URL || '').trim()
  if (!rawCors) {
    warnings.push('CLIENT_URL / FRONTEND_URL is unset')
  } else if (rawCors.split(',').some((o) => o.trim() === '*')) {
    missingRequired.push('CORS wildcard (*) is forbidden when credentials are enabled')
  }

  return {
    ready: missingRequired.length === 0 && warnings.length === 0,
    missingRequired,
    warnings
  }
}

/**
 * Validates critical security configuration before server startup.
 * Refuses to boot in production when mock auth/demo data is enabled or PII encryption key is missing.
 */
export function validateStartupConfig(env = process.env, { strict = false } = {}) {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toLowerCase()
  if (nodeEnv !== 'production') {
    return { ok: true, mode: nodeEnv }
  }

  const errors = []
  if (String(env.ALLOW_MOCK_AUTH || '').trim().toLowerCase() === 'true') {
    errors.push('ALLOW_MOCK_AUTH=true is forbidden in production. Set ALLOW_MOCK_AUTH=false.')
  }
  if (String(env.ALLOW_DEMO_DATA || '').trim().toLowerCase() === 'true') {
    errors.push('ALLOW_DEMO_DATA=true is forbidden in production. Set ALLOW_DEMO_DATA=false.')
  }
  if (!String(env.PII_ENCRYPTION_KEY || '').trim()) {
    errors.push('PII_ENCRYPTION_KEY is required in production to encrypt Aadhaar/PII data.')
  }

  if (strict) {
    const report = validateProductionEnvReport(env)
    errors.push(...report.warnings)
  }

  if (errors.length > 0) {
    throw new Error(`[Startup Security Check Failed] ${errors.join(' ')}`)
  }
  return { ok: true, mode: nodeEnv }
}

export default ENV
