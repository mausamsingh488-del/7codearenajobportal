import mongoose from 'mongoose'

// Every collection keeps the exact same document shape as the original db.json
// (numeric `id` fields, "APP-xxxx" / "TK-xxx" string ids). Schemas are flexible
// so no field of the original data is dropped or renamed.
const hide = {
  versionKey: false,
  transform: (_doc, ret) => {
    delete ret._id
    return ret
  }
}

function make(name, collection) {
  const schema = new mongoose.Schema({}, { strict: false, collection, toJSON: hide, toObject: hide })
  return mongoose.models[name] || mongoose.model(name, schema)
}

// User Schema with strict typing for Firebase integration & role authorization
const userSchema = new mongoose.Schema({
  uid: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  name: { type: String, required: true, trim: true },
  role: {
    type: String,
    enum: ['user', 'admin', 'superadmin'],
    default: 'user',
    required: true,
    index: true
  },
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
  toJSON: hide,
  toObject: hide
})

userSchema.pre('save', function(next) {
  this.updatedAt = new Date()
  next()
})

export const User = mongoose.models.User || mongoose.model('User', userSchema)
export const Job = make('Job', 'jobs')
export const Candidate = make('Candidate', 'candidates')
export const Application = make('Application', 'applications')
export const Assessment = make('Assessment', 'assessments')
export const Question = make('Question', 'questions')
export const Submission = make('Submission', 'submissions')
export const Interview = make('Interview', 'interviews')
export const Message = make('Message', 'messages')
export const Notification = make('Notification', 'notifications')
export const Resume = make('Resume', 'resumes')
export const Ticket = make('Ticket', 'tickets')
export const CampusDrive = make('CampusDrive', 'campusDrives')
export const JobAlert = make('JobAlert', 'jobAlerts')
export const CompanyReview = make('CompanyReview', 'companyReviews')
export const JobReport = make('JobReport', 'jobReports')
export const ResumeProfile = make('ResumeProfile', 'resumeProfiles')
// Singleton documents: profile, company and savedJobs -> { key, value }
export const Setting = make('Setting', 'settings')
