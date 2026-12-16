import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const messageSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  sender: { type: String, default: 'recruiter' },
  senderName: { type: String, default: '' },
  recipientName: { type: String, default: '' },
  candidateId: { type: Schema.Types.Mixed, index: true },
  text: { type: String, required: true },
  time: { type: String, default: '' },
  date: { type: String, default: '' },
  read: { type: Boolean, default: false }
}, buildSchemaOptions('messages'))

const Message = mongoose.models.Message || mongoose.model('Message', messageSchema)

export default Message
