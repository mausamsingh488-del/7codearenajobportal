import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const applicationSchema = new Schema({
  // Identifiers (supports both legacy APP-xxxx / numeric jobId and ObjectId refs)
  id: { type: Schema.Types.Mixed, index: true },
  userId: { type: String, index: true, default: null },
  applicant: { type: Schema.Types.Mixed, index: true, default: null },
  job: { type: Schema.Types.Mixed, index: true, default: null },
  jobId: { type: Schema.Types.Mixed, index: true },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  companyOwnerUid: { type: String, index: true, default: null },
  candidateId: { type: Schema.Types.Mixed, index: true },

  // Personal Information (aligned with main platform JobApplication)
  fullName: { type: String, default: '', trim: true },
  candidateName: { type: String, default: '', trim: true },
  email: { type: String, lowercase: true, trim: true, default: '' },
  candidateEmail: { type: String, lowercase: true, trim: true, default: '' },
  phone: { type: String, default: '', trim: true },
  dateOfBirth: { type: Schema.Types.Mixed, default: null },
  currentLocation: { type: String, default: '', trim: true },

  // Identity Information (stored masked; raw digits encrypted in aadhaarEncrypted)
  aadhaarNumber: { type: String, default: '', trim: true },
  aadhaarMasked: { type: String, default: '', trim: true },
  aadhaarEncrypted: { type: String, default: '', select: false },
  hasAadhaar: { type: Boolean, default: false },
  isAppearingStudent: { type: String, default: 'no' },

  // Education
  college: { type: String, default: '', trim: true },
  course: { type: String, default: '', trim: true },
  branch: { type: String, default: '', trim: true },
  graduationYear: { type: Schema.Types.Mixed, default: null },
  cgpa: { type: Schema.Types.Mixed, default: null },

  // Job Snapshot
  role: { type: String, default: '', trim: true },
  company: { type: String, default: '', trim: true },

  // Uploaded Files (supports both string filename + { public_id, url } object shape)
  resume: { type: Schema.Types.Mixed, default: '' },
  resumeUrl: { type: String, default: '' },
  resumeFile: {
    public_id: { type: String, default: '' },
    url: { type: String, default: '' }
  },
  currentPhoto: { type: Schema.Types.Mixed, default: '' },
  currentPhotoUrl: { type: String, default: '' },
  currentPhotoFile: {
    public_id: { type: String, default: '' },
    url: { type: String, default: '' }
  },

  // Professional Links & Cover Letter
  github: { type: String, default: '', trim: true },
  linkedin: { type: String, default: '', trim: true },
  portfolio: { type: String, default: '', trim: true },
  coverLetter: { type: String, default: '', trim: true },
  coverNote: { type: String, default: '', trim: true },
  why: { type: String, default: '' },

  // Battle Arena & Eligibility Verification
  eligibilityCode: { type: String, default: '', trim: true },
  eligibilityCodeUsed: { type: Boolean, default: false },
  eligibilityBypassed: { type: Boolean, default: false },

  // 7CodeArena Community Verification
  instagramUsername: { type: String, default: '', trim: true },
  socialLinkedin: { type: String, default: '', trim: true },
  joinedWhatsappChannel: { type: Boolean, default: false },

  // Application Status & Recruiter Feedback
  status: {
    type: String,
    default: 'Applied',
    index: true
  },
  applied: { type: String, default: 'Today' },
  updated: { type: String, default: 'Today' },
  next: { type: String, default: 'Wait for the employer to review' },
  adminNotes: { type: String, default: '', trim: true },
  rejectionReason: { type: String, default: '', trim: true },
  reported: { type: Boolean, default: false, index: true },
  flaggedReason: { type: String, default: '', trim: true },
  reviewedBy: { type: String, default: '', trim: true },
  interviewDate: { type: Schema.Types.Mixed, default: null },
  appliedAt: { type: Date, default: Date.now, index: true },
  isOrphaned: { type: Boolean, default: false, index: true },
  jobDeleted: { type: Boolean, default: false },
  jobDeletedAt: { type: Schema.Types.Mixed, default: null }
}, buildSchemaOptions('applications'))

applicationSchema.index({ job: 1, status: 1, appliedAt: -1 })
applicationSchema.index({ jobId: 1, status: 1, createdAt: -1 })
applicationSchema.index({ userId: 1, createdAt: -1 })
applicationSchema.index({ companyId: 1, status: 1, createdAt: -1 })
applicationSchema.index({ companyOwnerUid: 1, status: 1, createdAt: -1 })
applicationSchema.index({ email: 1, createdAt: -1 })
applicationSchema.index({ applicant: 1, appliedAt: -1 })

const Application = mongoose.models.Application || mongoose.model('Application', applicationSchema)

export default Application
