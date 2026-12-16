import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

// Singleton configuration documents: profile, company, savedJobs, jobFilters -> { key, value }
const settingSchema = new Schema({
  key: { type: String, required: true, unique: true, index: true },
  value: { type: Schema.Types.Mixed, default: {} }
}, buildSchemaOptions('settings'))

const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema)

export default Setting
