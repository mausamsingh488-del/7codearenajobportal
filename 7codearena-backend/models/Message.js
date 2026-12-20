import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const messageSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  // Guild chat scope (optional) vs direct recruiter-candidate thread scope
  guildId: { type: String, default: null, index: true },
  threadId: { type: String, default: null, index: true },
  senderId: { type: Schema.Types.Mixed, default: null },
  sender: { type: String, default: 'recruiter' },
  senderName: { type: String, default: '' },
  recipientName: { type: String, default: '' },
  candidateId: { type: Schema.Types.Mixed, index: true },
  text: { type: String, required: true },
  type: { type: String, enum: ['text', 'sticker', 'system'], default: 'text' },
  time: { type: String, default: '' },
  date: { type: String, default: '' },
  read: { type: Boolean, default: false }
}, buildSchemaOptions('messages'))

messageSchema.index({ candidateId: 1, id: 1 })

const Message = mongoose.models.Message || mongoose.model('Message', messageSchema)

export default Message
