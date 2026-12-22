import rateLimit, { ipKeyGenerator } from 'express-rate-limit'

function buildPerIpKey(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  return ipKeyGenerator(forwarded || req.ip || '127.0.0.1')
}

export function createPerIpLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: buildPerIpKey,
    message: {
      success: false,
      error: message
    }
  })
}

export const authLimiter = createPerIpLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT || 100),
  message: 'Too many requests from this IP, please try again after 15 minutes.'
})

export const authWriteLimiter = createPerIpLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_WRITE_RATE_LIMIT || 60),
  message: 'Too many registration or login attempts from this IP. Please try again shortly.'
})

export const ticketLimiter = createPerIpLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.TICKET_RATE_LIMIT || 30),
  message: 'Too many support ticket submissions from this IP. Please try again later.'
})

export const messageLimiter = createPerIpLimiter({
  windowMs: 60 * 1000,
  max: Number(process.env.MESSAGE_RATE_LIMIT || 60),
  message: 'Too many messages sent in a short window. Please wait a moment.'
})

export const aiLimiter = createPerIpLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'AI assistant rate limit exceeded. Please wait a moment and try again.'
})

export const verificationResendLimiter = createPerIpLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.VERIFICATION_RESEND_RATE_LIMIT || 5),
  message: 'Too many verification email requests. Please wait before trying again.'
})

export const passwordResetLimiter = createPerIpLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.PASSWORD_RESET_RATE_LIMIT || 5),
  message: 'Too many password reset requests. Please try again later.'
})

/**
 * In-app per-IP rate limiter for public (logged-out) job discovery & company endpoints.
 */
export function createPublicDiscoveryLimiter({ windowMs = 60 * 1000, max } = {}) {
  const resolvedMax = Number(max ?? process.env.PUBLIC_DISCOVERY_RATE_LIMIT ?? 120)
  return createPerIpLimiter({
    windowMs,
    max: Number.isFinite(resolvedMax) && resolvedMax > 0 ? resolvedMax : 120,
    message: 'Too many discovery requests from this IP. Please slow down and try again shortly.'
  })
}

export const publicDiscoveryLimiter = createPublicDiscoveryLimiter()
