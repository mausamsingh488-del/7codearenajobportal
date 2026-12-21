import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const assessmentSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, index: true, default: null },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  companyName: { type: String, default: '' },
  title: { type: String, required: true, trim: true },
  type: { type: String, default: 'Coding (IDE)' },
  employer: { type: String, default: '' },
  job: { type: String, default: '' },
  mins: { type: Number, default: 30 },
  totalMarks: { type: Number, default: 100 },
  cutoff: { type: Number, default: 40 },
  deadline: { type: String, default: '' },
  attempts: { type: String, default: '1 of 1' },
  status: { type: String, default: 'Assigned', index: true }
}, buildSchemaOptions('assessments'))

assessmentSchema.index({ ownerUid: 1, status: 1, createdAt: -1 })

const Assessment = mongoose.models.Assessment || mongoose.model('Assessment', assessmentSchema)

export default Assessment
