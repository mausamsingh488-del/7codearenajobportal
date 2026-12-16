import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const interviewSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  time: { type: String, default: '' },
  date: { type: String, default: '' },
  name: { type: String, default: '', trim: true },
  role: { type: String, default: '', trim: true },
  employer: { type: String, default: '' },
  round: { type: String, default: '' },
  mode: { type: String, default: 'Online' },
  duration: { type: String, default: '45 min' },
  status: { type: String, default: 'Scheduled', index: true },
  details: { type: String, default: '' }
}, buildSchemaOptions('interviews'))

const Interview = mongoose.models.Interview || mongoose.model('Interview', interviewSchema)

export default Interview
