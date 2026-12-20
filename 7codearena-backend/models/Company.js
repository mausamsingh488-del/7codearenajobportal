import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const companySchema = new Schema({
  ownerUid: { type: String, index: true, default: null },
  ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  name: { type: String, required: true, trim: true },
  website: { type: String, default: '', trim: true },
  industry: { type: String, default: '', trim: true },
  size: { type: String, default: '', trim: true },
  about: { type: String, default: '', trim: true },
  hrEmail: { type: String, default: '', lowercase: true, trim: true },
  office: { type: String, default: '', trim: true },
  verified: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['Pending', 'Verification pending', 'Verified', 'Rejected'],
    default: 'Verification pending',
    index: true
  }
}, buildSchemaOptions('companies'))

const Company = mongoose.models.Company || mongoose.model('Company', companySchema)

export default Company
