import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const resumeSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, index: true, default: null },
  name: { type: String, required: true, trim: true },
  size: { type: String, default: '' },
  fileUrl: { type: String, default: null },
  storageProvider: { type: String, default: null },
  storageKey: { type: String, default: null },
  mimeType: { type: String, default: 'application/pdf' },
  uploaded: { type: String, default: '' },
  status: { type: String, default: 'Verified' },
  isDefault: { type: Boolean, default: false }
}, buildSchemaOptions('resumes'))

resumeSchema.index({ ownerUid: 1, isDefault: -1, createdAt: -1 })

const Resume = mongoose.models.Resume || mongoose.model('Resume', resumeSchema)

export default Resume
