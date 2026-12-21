import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const notificationSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  recipientUid: { type: String, index: true, default: null },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  targetRole: { type: String, default: null, index: true },
  type: { type: String, default: 'general' },
  jobId: { type: Schema.Types.Mixed, default: null },
  dedupKey: { type: String, default: null },
  title: { type: String, required: true },
  read: { type: Boolean, default: false, index: true },
  time: { type: String, default: 'Just now' }
}, buildSchemaOptions('notifications'))

notificationSchema.index({ recipientUid: 1, read: 1, createdAt: -1 })
notificationSchema.index({ companyId: 1, createdAt: -1 })
notificationSchema.index({ dedupKey: 1 }, { sparse: true })

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema)

export default Notification
