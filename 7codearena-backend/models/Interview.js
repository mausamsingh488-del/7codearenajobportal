import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const interviewSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, index: true, default: null },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  company: { type: String, default: '', trim: true },
  candidateId: { type: Schema.Types.Mixed, index: true, default: null },
  candidateUid: { type: String, index: true, default: null },
  candidateEmail: { type: String, lowercase: true, trim: true, default: '' },
  applicationId: { type: Schema.Types.Mixed, index: true, default: null },
  time: { type: String, default: '' },
  date: { type: String, default: '' },
  name: { type: String, default: '', trim: true },
  role: { type: String, default: '', trim: true },
  jobTitle: { type: String, default: '', trim: true },
  employer: { type: String, default: '' },
  round: { type: String, default: '' },
  mode: { type: String, default: 'Online' },
  duration: { type: String, default: '45 min' },
  link: { type: String, default: '' },
  notes: { type: String, default: '' },
  candidateNote: { type: String, default: '' },
  status: { type: String, default: 'Scheduled', index: true },
  details: { type: String, default: '' },
  isOrphaned: { type: Boolean, default: false, index: true },
  jobDeleted: { type: Boolean, default: false }
}, buildSchemaOptions('interviews'))

interviewSchema.index({ ownerUid: 1, status: 1, createdAt: -1 })
interviewSchema.index({ companyId: 1, status: 1, createdAt: -1 })
interviewSchema.index({ candidateUid: 1, status: 1 })
interviewSchema.index({ createdAt: -1 })

const Interview = mongoose.models.Interview || mongoose.model('Interview', interviewSchema)

export default Interview
