import { wrap } from '../utils/response.js'
import { sendPaginatedOrArray } from '../utils/pagination.js'
import { listCampusDrives, createCampusDriveRecord, updateCampusDriveRecord } from '../services/recruiterService.js'

// GET /api/campus-drives
export const getCampusDrives = wrap(async (req, res) => {
  const list = await listCampusDrives(req.user, req.query || {})
  return sendPaginatedOrArray(req, res, list, { itemKey: 'campusDrives' })
})

// POST /api/campus-drives
export const createCampusDrive = wrap(async (req, res) => {
  const created = await createCampusDriveRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json(created)
})

// PATCH/PUT /api/campus-drives/:id
export const updateCampusDrive = wrap(async (req, res) => {
  return res.json(await updateCampusDriveRecord(req.params.id, req.validatedBody || req.body || {}, req.user))
})
