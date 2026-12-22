import mongoose from 'mongoose'
import { hideTransform } from './schemaOptions.js'

const { Schema } = mongoose

const userSchema = new Schema({
  uid: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  emailId: { type: String, lowercase: true, trim: true, index: true },
  name: { type: String, required: true, trim: true },
  username: { type: String, trim: true, lowercase: true, default: null, index: true },
  role: {
    type: String,
    enum: ['user', 'recruiter', 'admin', 'superadmin', 'super_admin'],
    default: 'user',
    required: true,
    index: true
  },
  permissions: { type: [String], default: [] },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'suspended'],
    default: 'approved',
    required: true,
    index: true
  },
  recruiterStatus: {
    type: String,
    enum: ['none', 'pending', 'approved', 'rejected', 'suspended'],
    default: 'none',
    index: true
  },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
  companyName: { type: String, trim: true, default: null },
  preferences: {
    emailAlerts: { type: Boolean, default: true },
    inAppUpdates: { type: Boolean, default: true },
    interviewReminders: { type: Boolean, default: true },
    publicPortfolioVisible: { type: Boolean, default: true },
    allowRecruiterInvites: { type: Boolean, default: true }
  },
  emailVerified: { type: Boolean, default: false },
  tokenRevokedAt: { type: Date, default: null },
  photoURL: { type: String, default: null },
  avatar: {
    public_id: { type: String, default: 'default_01' },
    url: { type: String, default: '/avatars/boy-01.png' }
  },
  // Main 7CodeArena Battle Arena & Profile fields
  uniqueId: { type: String, default: '' },
  level: { type: Number, default: 1 },
  experience: { type: Number, default: 0 },
  battleArenaLevel: { type: Number, default: 1 },
  league: {
    type: String,
    enum: ['wrecker', 'challenger', 'executor', 'dominator', 'conqueror', 'supreme', 'overlord'],
    default: 'wrecker'
  },
  isPremium: { type: Boolean, default: false },
  skills: { type: [String], default: [] },
  education: { type: String, default: '' },
  work: { type: String, default: '' },
  location: { type: String, default: '' },
  summary: { type: String, default: '' },
  website: { type: String, default: '' },
  github: { type: String, default: '' },
  linkedin: { type: String, default: '' },
  twitter: { type: String, default: '' },
  savedJobs: [{ type: Schema.Types.Mixed, ref: 'Job' }],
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
  if (!this.emailId && this.email) this.emailId = this.email
  if (this.role === 'recruiter' && (!this.recruiterStatus || this.recruiterStatus === 'none')) {
    this.recruiterStatus = this.status || 'pending'
  }
  if (!this.uniqueId) {
    const gen = () => Math.floor(100 + Math.random() * 900)
    this.uniqueId = `${gen()}-${gen()}-${gen()}-${Math.floor(Math.random() * 10)}`
  }
  if (typeof next === 'function') next()
})

userSchema.index({ companyId: 1, role: 1 })
userSchema.index({ createdAt: -1 })

const User = mongoose.models.User || mongoose.model('User', userSchema)

export default User
