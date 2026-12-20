export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: 'Route not found',
    path: req.path,
    method: req.method
  })
}

export function globalErrorHandler(err, req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'Malformed JSON payload',
      message: 'Malformed JSON payload'
    })
  }

  if (err?.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((item) => item.message)
    return res.status(400).json({
      success: false,
      error: messages.join(', ') || 'Validation failed',
      message: messages.join(', ') || 'Validation failed'
    })
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: `Invalid ${err.path || 'identifier'} format`,
      message: `Invalid ${err.path || 'identifier'} format`
    })
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Duplicate record already exists',
      message: 'Duplicate record already exists'
    })
  }

  const statusCode = err?.statusCode || err?.status || 500
  const message = err?.message || 'Internal server error'

  if (statusCode >= 500) {
    console.error(`Server error on route ${req.method} ${req.path}:`, err)
  }

  return res.status(statusCode).json({
    success: false,
    error: message,
    message,
    ...(err?.details ? { details: err.details } : {}),
    ...(err?.code ? { code: err.code } : {})
  })
}
