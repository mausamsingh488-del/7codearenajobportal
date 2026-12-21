import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const roundSchema = new Schema({
  name: { type: String, required: true, trim: true },
  status: { type: String, default: 'Upcoming' },
  count: { type: Number, default: 0 }
}, { _id: false })

const campusDriveSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, index: true, default: null },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  companyName: { type: String, default: '' },
  title: { type: String, required: true, trim: true },
  colleges: { type: [String], default: [] },
  targetRoles: { type: [String], default: [] },
  minCgpa: { type: Schema.Types.Mixed, default: '7.0' },
  maxBacklogs: { type: Schema.Types.Mixed, default: '0' },
  driveDate: { type: String, default: '' },
  mode: { type: String, default: 'Online' },
  status: { type: String, default: 'Active', index: true },
  registeredStudents: { type: Number, default: 0 },
  currentRound: { type: String, default: 'Registration' },
  rounds: { type: [roundSchema], default: [] },
  createdAt: { type: Schema.Types.Mixed }
}, buildSchemaOptions('campusDrives'))

const CampusDrive = mongoose.models.CampusDrive || mongoose.model('CampusDrive', campusDriveSchema)

export default CampusDrive
