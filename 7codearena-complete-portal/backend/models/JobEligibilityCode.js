import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const jobEligibilityCodeSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  job: { type: Schema.Types.Mixed, required: true, index: true },
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  issuedTo: { type: Schema.Types.Mixed, default: null },
  expiresAt: { type: Schema.Types.Mixed, default: null },
  notes: { type: String, default: null },
  isActive: { type: Boolean, default: true },
  isUsed: { type: Boolean, default: false },
  usedBy: { type: Schema.Types.Mixed, default: null },
  usedAt: { type: Schema.Types.Mixed, default: null },
  status: {
    type: String,
    enum: ['ACTIVE', 'USED', 'REVOKED'],
    default: 'ACTIVE',
    index: true
  }
}, buildSchemaOptions('jobEligibilityCodes'))

const JobEligibilityCode =
  mongoose.models.JobEligibilityCode || mongoose.model('JobEligibilityCode', jobEligibilityCodeSchema)

export default JobEligibilityCode
