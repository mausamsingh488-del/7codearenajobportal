import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const notificationSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  title: { type: String, required: true },
  read: { type: Boolean, default: false, index: true },
  time: { type: String, default: 'Just now' }
}, buildSchemaOptions('notifications'))

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema)

export default Notification
