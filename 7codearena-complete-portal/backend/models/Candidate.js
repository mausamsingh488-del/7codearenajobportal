import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const candidateSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, default: '', trim: true },
  email: { type: String, lowercase: true, trim: true, default: '' },
  phone: { type: String, default: '' },
  college: { type: String, default: '' },
  cgpa: { type: Schema.Types.Mixed, default: null },
  ai: { type: Number, default: 0 },
  status: { type: String, default: 'New', index: true },
  skills: { type: Schema.Types.Mixed, default: {} }
}, buildSchemaOptions('candidates'))

const Candidate = mongoose.models.Candidate || mongoose.model('Candidate', candidateSchema)

export default Candidate
