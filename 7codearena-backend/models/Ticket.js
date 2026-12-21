import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const ticketSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, index: true, default: null },
  userEmail: { type: String, lowercase: true, trim: true, default: '' },
  role: { type: String, default: 'user' },
  companyId: { type: Schema.Types.Mixed, default: null },
  category: { type: String, default: 'General' },
  subject: { type: String, required: true, trim: true },
  relatedId: { type: String, default: '' },
  details: { type: String, default: '' },
  desc: { type: String, default: '' },
  date: { type: String, default: '' },
  status: { type: String, default: 'Open', index: true }
}, buildSchemaOptions('tickets'))

ticketSchema.index({ ownerUid: 1, status: 1, createdAt: -1 })
ticketSchema.index({ status: 1, createdAt: -1 })

const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema)

export default Ticket
