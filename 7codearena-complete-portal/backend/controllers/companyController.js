import { Setting } from '../models/index.js'
import { wrap, getSetting, setSetting, stripId } from '../utils/helpers.js'

// GET /api/company
export const getCompany = wrap(async (req, res) => {
  res.json(await getSetting(Setting, 'company', {}))
})

// PUT /api/company
export const updateCompany = wrap(async (req, res) => {
  const current = await getSetting(Setting, 'company', {})
  res.json(await setSetting(Setting, 'company', { ...current, ...stripId(req.body) }))
})
