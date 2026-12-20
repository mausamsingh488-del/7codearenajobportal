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

export default ENV
