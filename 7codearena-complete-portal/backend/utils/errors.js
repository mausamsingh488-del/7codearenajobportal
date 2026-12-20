export class AppError extends Error {
  constructor(message, statusCode = 400, details = null, code = null) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.details = details
    this.code = code
    Error.captureStackTrace?.(this, AppError)
  }
}

export const createError = (message, statusCode = 400, details = null) =>
  new AppError(message, statusCode, details)
