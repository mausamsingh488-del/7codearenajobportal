import { wrap } from '../utils/response.js'
import { listCampusDrives, createCampusDriveRecord, updateCampusDriveRecord } from '../services/recruiterService.js'

// GET /api/campus-drives
export const getCampusDrives = wrap(async (_req, res) => {
  return res.json(await listCampusDrives())
})

// POST /api/campus-drives
export const createCampusDrive = wrap(async (req, res) => {
  const created = await createCampusDriveRecord(req.validatedBody || req.body || {})
  return res.status(201).json(created)
})

// PATCH/PUT /api/campus-drives/:id
export const updateCampusDrive = wrap(async (req, res) => {
  return res.json(await updateCampusDriveRecord(req.params.id, req.body || {}))
})
