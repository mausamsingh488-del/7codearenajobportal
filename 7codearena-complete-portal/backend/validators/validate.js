import { AppError } from '../utils/errors.js'

/**
 * Zod request validation middleware returning unified 400 error payloads.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body ?? {})
    if (!parsed.success) {
      const details = parsed.error.flatten().fieldErrors
      const firstIssue = parsed.error.issues?.[0]
      const message = firstIssue?.message || 'Validation failed'
      return next(new AppError(message, 400, details, 'VALIDATION_ERROR'))
    }
    req.validatedBody = parsed.data
    return next()
  }
}

export function validateQuery(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.query ?? {})
    if (!parsed.success) {
      const details = parsed.error.flatten().fieldErrors
      const message = parsed.error.issues?.[0]?.message || 'Invalid query parameters'
      return next(new AppError(message, 400, details, 'VALIDATION_ERROR'))
    }
    req.validatedQuery = parsed.data
    return next()
  }
}
