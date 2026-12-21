import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const jobAlertSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  userId: { type: String, index: true, default: 'guest' },
  title: { type: String, required: true, trim: true },
  keyword: { type: String, default: '' },
  location: { type: String, default: '' },
  jobType: { type: String, default: 'All' },
  workMode: { type: String, default: 'All' },
  minSalary: { type: Schema.Types.Mixed, default: 0 },
  frequency: {
    type: String,
    enum: ['instant', 'daily', 'weekly'],
    default: 'daily'
  },
  channels: { type: [String], default: ['Email', 'In-App'] },
  active: { type: Boolean, default: true },
  lastMatchedJobIds: { type: [String], default: [] },
  lastNotifiedAt: { type: String, default: null }
}, buildSchemaOptions('jobAlerts'))

jobAlertSchema.index({ userId: 1, active: 1, createdAt: -1 })

const JobAlert = mongoose.models.JobAlert || mongoose.model('JobAlert', jobAlertSchema)

export default JobAlert
