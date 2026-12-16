import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const ticketSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  category: { type: String, default: 'General' },
  subject: { type: String, required: true, trim: true },
  relatedId: { type: String, default: '' },
  details: { type: String, default: '' },
  status: { type: String, default: 'Open', index: true }
}, buildSchemaOptions('tickets'))

const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema)

export default Ticket
