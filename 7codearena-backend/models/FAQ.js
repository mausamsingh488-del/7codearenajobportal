import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const faqSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  category: { type: String, default: 'General', trim: true, index: true },
  question: { type: String, required: true, trim: true },
  answer: { type: String, required: true, trim: true },
  audience: {
    type: String,
    enum: ['all', 'seeker', 'recruiter'],
    default: 'all',
    index: true
  },
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true, index: true }
}, buildSchemaOptions('faqs'))

faqSchema.index({ audience: 1, isActive: 1, order: 1 })

const FAQ = mongoose.models.FAQ || mongoose.model('FAQ', faqSchema)

export default FAQ
