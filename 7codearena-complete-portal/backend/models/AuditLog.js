import mongoose from 'mongoose'
import { hideTransform } from './schemaOptions.js'

const { Schema } = mongoose

const auditLogSchema = new Schema(
  {
    user: {
      type: Schema.Types.Mixed,
      ref: 'User',
      index: true
    },
    action: {
      type: String,
      required: true,
      index: true
    },
    emailId: {
      type: String,
      index: true
    },
    username: String,
    ip: {
      type: String,
      index: true
    },
    userAgent: String,
    success: {
      type: Boolean,
      default: true,
      index: true
    },
    reason: String,
    metadata: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  {
    collection: 'auditlogs',
    timestamps: true,
    bufferCommands: false,
    toJSON: hideTransform,
    toObject: hideTransform
  }
)

auditLogSchema.index({ user: 1, createdAt: -1 })
auditLogSchema.index({ ip: 1, success: 1, createdAt: -1 })
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 })

const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema)

export default AuditLog
