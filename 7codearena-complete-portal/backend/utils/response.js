export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next)

export function sendSuccess(res, payload = {}, statusCode = 200) {
  if (Array.isArray(payload)) {
    return res.status(statusCode).json(payload)
  }
  if (payload && typeof payload === 'object') {
    return res.status(statusCode).json({
      success: payload.success !== undefined ? payload.success : true,
      ...payload
    })
  }
  return res.status(statusCode).json({ success: true, data: payload })
}

export function sendCreated(res, payload = {}) {
  return sendSuccess(res, payload, 201)
}

export function sendError(res, error, fallbackMessage = 'Request failed') {
  const statusCode = error?.statusCode || error?.status || 500
  const message = error?.message || fallbackMessage
  const body = {
    success: false,
    error: message,
    message
  }
  if (error?.details) body.details = error.details
  if (error?.code) body.code = error.code
  return res.status(statusCode).json(body)
}
