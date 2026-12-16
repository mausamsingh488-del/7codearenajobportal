import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const assessmentSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  title: { type: String, required: true, trim: true },
  employer: { type: String, default: '' },
  job: { type: String, default: '' },
  mins: { type: Number, default: 30 },
  deadline: { type: String, default: '' },
  attempts: { type: String, default: '1 of 1' },
  status: { type: String, default: 'Assigned', index: true }
}, buildSchemaOptions('assessments'))

const Assessment = mongoose.models.Assessment || mongoose.model('Assessment', assessmentSchema)

export default Assessment
