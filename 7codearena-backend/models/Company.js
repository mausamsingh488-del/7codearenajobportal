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
  },
  registrationNumber: { type: String, default: '', trim: true },
  gstin: { type: String, default: '', trim: true },
  linkedin: { type: String, default: '', trim: true },
  verificationDocName: { type: String, default: '', trim: true },
  verificationNotes: { type: String, default: '', trim: true },
  verificationSubmittedAt: { type: Schema.Types.Mixed, default: null },
  subscription: {
    plan: { type: String, enum: ['Starter', 'Growth', 'Enterprise'], default: 'Starter' },
    status: { type: String, enum: ['Active', 'Trial', 'Cancelled'], default: 'Active' },
    updatedAt: { type: Schema.Types.Mixed, default: null },
    updatedByUid: { type: String, default: null }
  },
  settings: {
    workspaceName: { type: String, default: '' },
    autoShortlistThreshold: { type: Number, default: 75, min: 0, max: 100 },
    defaultExpiryDays: { type: Number, enum: [15, 30, 45, 60], default: 30 },
    notifyOnApply: { type: Boolean, default: true },
    notifyOnExpiry: { type: Boolean, default: true },
    timezone: { type: String, default: 'Asia/Kolkata' }
  }
}, buildSchemaOptions('companies'))

companySchema.index({ ownerUid: 1, status: 1 })
companySchema.index({ verified: 1, status: 1, createdAt: -1 })
companySchema.index({ createdAt: -1 })

const Company = mongoose.models.Company || mongoose.model('Company', companySchema)

export default Company
