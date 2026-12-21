import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const companyReviewSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  userId: { type: String, index: true, default: 'guest' },
  company: { type: String, required: true, trim: true, index: true },
  role: { type: String, required: true, trim: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  reviewerName: { type: String, default: '7CodeArena Candidate' },
  pros: { type: String, required: true },
  cons: { type: String, required: true },
  interviewDifficulty: {
    type: String,
    enum: ['Easy', 'Moderate', 'Hard'],
    default: 'Moderate'
  },
  interviewExperience: { type: String, required: true },
  offerStatus: { type: String, default: 'Interviewed' },
  createdAt: { type: Schema.Types.Mixed }
}, buildSchemaOptions('companyReviews'))

companyReviewSchema.index({ company: 1, createdAt: -1 })

const CompanyReview = mongoose.models.CompanyReview || mongoose.model('CompanyReview', companyReviewSchema)

export default CompanyReview
