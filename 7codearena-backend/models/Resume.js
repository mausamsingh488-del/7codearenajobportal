import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const resumeSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  name: { type: String, required: true, trim: true },
  size: { type: String, default: '' },
  uploaded: { type: String, default: '' },
  isDefault: { type: Boolean, default: false }
}, buildSchemaOptions('resumes'))

const Resume = mongoose.models.Resume || mongoose.model('Resume', resumeSchema)

export default Resume
