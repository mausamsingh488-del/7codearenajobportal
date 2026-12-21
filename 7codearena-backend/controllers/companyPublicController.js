import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import { getPublicCompanyDetail, listPublicCompanies } from '../services/companyPublicService.js'

// GET /api/companies
export const getPublicCompanies = wrap(async (req, res) => {
  const list = await listPublicCompanies(req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'companies' })
})

// GET /api/companies/:slug
export const getPublicCompanyBySlug = wrap(async (req, res) => {
  const detail = await getPublicCompanyDetail(req.params.slug)
  return res.json({ success: true, ...detail })
})
