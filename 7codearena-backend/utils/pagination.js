export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 100

export function parsePaginationQuery(query = {}, { defaultLimit = DEFAULT_PAGE_SIZE, maxLimit = MAX_PAGE_SIZE } = {}) {
  const cappedMax = Math.max(1, Math.min(MAX_PAGE_SIZE, Number(maxLimit) || MAX_PAGE_SIZE))
  const rawPage = parseInt(String(query.page ?? '1'), 10)
  const rawLimit = parseInt(String(query.limit ?? String(defaultLimit)), 10)
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(cappedMax, rawLimit) : Math.min(cappedMax, defaultLimit)
  return { page, limit }
}

export function paginateItems(items = [], query = {}, { defaultLimit = DEFAULT_PAGE_SIZE, maxLimit = MAX_PAGE_SIZE } = {}) {
  const list = Array.isArray(items) ? items : []
  const { page, limit } = parsePaginationQuery(query, { defaultLimit, maxLimit })
  const total = list.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const safePage = Math.min(page, totalPages)
  const start = (safePage - 1) * limit
  const paged = list.slice(start, start + limit)

  return {
    items: paged,
    total,
    page: safePage,
    limit,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1
  }
}

/**
 * Emits standard pagination headers (`X-Total-Count`, `X-Page`, `X-Limit`, `X-Total-Pages`).
 * Returns standardized `{ success: true, data, [itemKey], pagination, ... }` when `page` or
 * `paginated=true` / `envelope=true` is requested, while preserving legacy bare-array
 * compatibility (capped at `maxLimit`, default 100) for existing clients that omit pagination flags.
 */
export function sendPaginatedOrArray(req, res, allItems = [], { itemKey = 'items', defaultLimit = DEFAULT_PAGE_SIZE, maxLimit = MAX_PAGE_SIZE } = {}) {
  const cappedMax = Math.max(1, Math.min(MAX_PAGE_SIZE, Number(maxLimit) || MAX_PAGE_SIZE))
  const wantsEnvelope =
    req.query?.page !== undefined ||
    String(req.query?.paginated || '').toLowerCase() === 'true' ||
    String(req.query?.envelope || '').toLowerCase() === 'true'

  const effectiveDefault = wantsEnvelope ? defaultLimit : cappedMax
  const result = paginateItems(allItems, req.query || {}, { defaultLimit: effectiveDefault, maxLimit: cappedMax })

  res.setHeader('X-Total-Count', String(result.total))
  res.setHeader('X-Page', String(result.page))
  res.setHeader('X-Limit', String(result.limit))
  res.setHeader('X-Total-Pages', String(result.totalPages))

  if (wantsEnvelope) {
    return res.json({
      success: true,
      [itemKey]: result.items,
      data: result.items,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
        hasNextPage: result.hasNextPage,
        hasPrevPage: result.hasPrevPage
      }
    })
  }

  return res.json(result.items)
}
