import rateLimit, { ipKeyGenerator } from 'express-rate-limit'

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again after 15 minutes.'
  }
})

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'AI assistant rate limit exceeded. Please wait a moment and try again.'
  }
})

/**
 * In-app per-IP rate limiter for public (logged-out) job discovery & company endpoints.
 */
export function createPublicDiscoveryLimiter({ windowMs = 60 * 1000, max } = {}) {
  const resolvedMax = Number(max ?? process.env.PUBLIC_DISCOVERY_RATE_LIMIT ?? 120)
  return rateLimit({
    windowMs,
    max: Number.isFinite(resolvedMax) && resolvedMax > 0 ? resolvedMax : 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
      return ipKeyGenerator(forwarded || req.ip || '127.0.0.1')
    },
    message: {
      success: false,
      error: 'Too many discovery requests from this IP. Please slow down and try again shortly.'
    }
  })
}

export const publicDiscoveryLimiter = createPublicDiscoveryLimiter()
