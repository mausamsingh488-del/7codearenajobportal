import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const jobReportSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  userId: { type: String, index: true, default: 'guest' },
  jobId: { type: Schema.Types.Mixed, required: true, index: true },
  jobTitle: { type: String, default: '' },
  company: { type: String, default: '' },
  reason: { type: String, required: true },
  details: { type: String, default: '' },
  status: { type: String, default: 'Under Review', index: true },
  createdAt: { type: Schema.Types.Mixed }
}, buildSchemaOptions('jobReports'))

jobReportSchema.index({ jobId: 1, status: 1 })
jobReportSchema.index({ status: 1, createdAt: -1 })

const JobReport = mongoose.models.JobReport || mongoose.model('JobReport', jobReportSchema)

export default JobReport
