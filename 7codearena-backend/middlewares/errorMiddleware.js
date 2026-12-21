/**
 * Strips sensitive PII and secrets (tokens, 12-digit numbers/Aadhaar, emails) before logging.
 */
export function redactSensitiveText(input) {
  return String(input || '')
    .replace(/Bearer\s+[A-Za-z0-9._:-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/mock-token:[^\s"']+/gi, '[REDACTED_TOKEN]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{12}\b/g, '[REDACTED_AADHAAR]')
}

export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: 'Route not found',
    message: 'Route not found',
    code: 'NOT_FOUND',
    path: req.path,
    method: req.method
  })
}

export function globalErrorHandler(err, req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'Malformed JSON payload',
      message: 'Malformed JSON payload',
      code: 'MALFORMED_JSON'
    })
  }

  if (err?.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((item) => item.message)
    const msg = messages.join(', ') || 'Validation failed'
    return res.status(400).json({
      success: false,
      error: msg,
      message: msg,
      code: 'VALIDATION_ERROR'
    })
  }

  if (err?.name === 'CastError') {
    const msg = `Invalid ${err.path || 'identifier'} format`
    return res.status(400).json({
      success: false,
      error: msg,
      message: msg,
      code: 'INVALID_IDENTIFIER'
    })
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Duplicate record already exists',
      message: 'Duplicate record already exists',
      code: 'DUPLICATE_RECORD'
    })
  }

  const statusCode = err?.statusCode || err?.status || 500
  const message = err?.message || 'Internal server error'

  if (statusCode >= 500) {
    console.error(`[Server Error] ${req.method} ${req.path}:`, redactSensitiveText(err?.stack || message))
  }

  return res.status(statusCode).json({
    success: false,
    error: message,
    message,
    ...(err?.details ? { details: err.details } : {}),
    ...(err?.code ? { code: err.code } : {})
  })
}
