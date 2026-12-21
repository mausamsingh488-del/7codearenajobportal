import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const candidateSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, index: true, default: null },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  companyName: { type: String, default: '', trim: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, default: '', trim: true },
  email: { type: String, lowercase: true, trim: true, default: '' },
  phone: { type: String, default: '' },
  college: { type: String, default: '' },
  cgpa: { type: Schema.Types.Mixed, default: null },
  ai: { type: Number, default: 0 },
  status: { type: String, default: 'New', index: true },
  skills: { type: Schema.Types.Mixed, default: {} },
  isDemoSeed: { type: Boolean, default: false, index: true }
}, buildSchemaOptions('candidates'))

candidateSchema.index({ companyId: 1, status: 1, createdAt: -1 })
candidateSchema.index({ ownerUid: 1, status: 1 })
candidateSchema.index({ createdAt: -1 })

const Candidate = mongoose.models.Candidate || mongoose.model('Candidate', candidateSchema)

export default Candidate
