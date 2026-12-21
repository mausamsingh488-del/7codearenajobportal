import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const referralSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  referrerUid: { type: String, required: true, index: true },
  candidateName: { type: String, required: true, trim: true },
  candidateEmail: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, required: true, trim: true },
  jobId: { type: Schema.Types.Mixed, default: null, index: true },
  company: { type: String, default: '7CodeArena Partner', trim: true },
  status: {
    type: String,
    enum: ['Invited', 'Applied', 'Shortlisted', 'Hired', 'Expired'],
    default: 'Invited',
    index: true
  },
  reward: { type: String, default: '₹5,000' },
  date: { type: String, default: '' }
}, buildSchemaOptions('referrals'))

referralSchema.index({ referrerUid: 1, createdAt: -1 })

const Referral = mongoose.models.Referral || mongoose.model('Referral', referralSchema)

export default Referral
