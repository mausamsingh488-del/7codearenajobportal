import mongoose from 'mongoose'
import { hideTransform } from './schemaOptions.js'

const { Schema } = mongoose

const userSchema = new Schema({
  uid: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  name: { type: String, required: true, trim: true },
  role: {
    type: String,
    enum: ['user', 'admin', 'superadmin', 'super_admin'],
    default: 'user',
    required: true,
    index: true
  },
  battleArenaLevel: { type: Number, default: 1 },
  username: { type: String, trim: true, default: null },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'suspended'],
    default: 'approved',
    required: true,
    index: true
  },
  companyName: { type: String, trim: true, default: null },
  emailVerified: { type: Boolean, default: false },
  photoURL: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  collection: 'users',
  bufferCommands: false,
  toJSON: hideTransform,
  toObject: hideTransform
})

userSchema.pre('save', function (next) {
  this.updatedAt = new Date()
  next()
})

const User = mongoose.models.User || mongoose.model('User', userSchema)

export default User
