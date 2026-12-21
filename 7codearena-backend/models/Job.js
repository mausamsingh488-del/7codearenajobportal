import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const jobSchema = new Schema({
  // Legacy numeric ID preserved for existing portal links; Mongo _id also supported
  id: { type: Schema.Types.Mixed, index: true },
  createdBy: { type: Schema.Types.Mixed, index: true, default: null },
  ownerUid: { type: String, index: true, default: null },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },

  // Basic Information (aligned with main platform Job model)
  title: { type: String, required: true, trim: true },
  company: { type: String, required: true, trim: true },
  companyLogo: { type: String, default: '' },
  companyWebsite: { type: String, default: '' },
  companyDescription: { type: String, default: '' },

  // Job Details
  description: { type: String, default: '' },
  desc: { type: String, default: '' },
  responsibilities: { type: [String], default: [] },
  requirements: { type: [String], default: [] },
  skills: { type: [String], default: [] },
  perks: { type: [String], default: [] },

  // Internship & Working Schedule
  internshipDuration: { type: Number, default: 0, min: 0 },
  internshipDurationUnit: { type: String, enum: ['Weeks', 'Months'], default: 'Months' },
  workingHoursPerDay: { type: Number, default: 8, min: 1, max: 24 },
  workingDaysPerWeek: { type: Number, default: 5, min: 1, max: 7 },
  duration: { type: String, default: '' },
  startDate: { type: String, default: '' },

  // Classification
  dept: { type: String, default: '' },
  category: { type: String, default: 'Software Development' },
  location: { type: String, default: 'Remote' },
  loc: { type: String, default: '' },
  state: { type: String, default: '' },
  country: { type: String, default: 'India' },
  employmentType: { type: String, default: 'Full-Time' },
  type: { type: String, default: 'Full-time' },
  workMode: { type: String, default: 'Remote' },
  mode: { type: String, default: 'Remote' },
  experienceLevel: { type: String, default: 'Fresher' },
  exp: { type: String, default: '' },
  expLevel: { type: String, default: '' },
  tags: { type: [String], default: [] },
  openings: { type: Number, default: 1, min: 1 },

  // Compensation
  pay: { type: String, default: '' },
  salaryMin: { type: Number, default: 0 },
  salaryMax: { type: Number, default: 0 },
  salaryPeriod: { type: String, default: 'Yearly' },
  salaryCurrency: { type: String, default: 'INR' },
  stipendAmount: { type: Number, default: 0 },

  // Eligibility Constraints (main platform aligned)
  minimumCGPA: { type: Number, default: 0, min: 0, max: 10 },
  eligibleCourses: { type: [String], default: [] },
  eligibleBranches: { type: [String], default: [] },
  eligibleBatches: { type: [Number], default: [] },
  minimumAge: { type: Number, default: 18 },
  maximumAge: { type: Number, default: 100 },
  minimumBattleArenaLevel: { type: Number, default: 0 },
  elig: { type: String, default: '' },
  education: { type: String, default: '' },
  cgpa: { type: Schema.Types.Mixed, default: '' },
  backlogs: { type: Schema.Types.Mixed, default: '' },

  // Application Logistics
  applicationDeadline: { type: Schema.Types.Mixed, default: null },
  deadline: { type: String, default: '' },
  applyLink: { type: String, default: '' },
  externalApplication: { type: Boolean, default: false },
  posted: { type: String, default: '' },
  postedHours: { type: Number, default: 0 },

  // Status & Portal Flags
  featured: { type: Boolean, default: false },
  verified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true, index: true },
  status: {
    type: String,
    enum: ['Draft', 'Pending', 'Active', 'Paused', 'Expired', 'Closed', 'Rejected', 'DRAFT', 'PENDING', 'ACTIVE', 'PAUSED', 'EXPIRED', 'CLOSED', 'REJECTED', 'Open'],
    default: 'Active',
    index: true
  },
  approvalStatus: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected'],
    default: 'Approved',
    index: true
  },
  rejectionReason: { type: String, default: '' },
  moderatedBy: { type: String, default: '' },
  moderatedAt: { type: Schema.Types.Mixed, default: null },

  // Expiry & Renewal Lifecycle (stored consistently in UTC)
  expiryDurationDays: { type: Number, enum: [15, 30, 45, 60], default: 30 },
  expiryDate: { type: Date, default: null, index: true },
  expiredAt: { type: Date, default: null },
  pausedAt: { type: Date, default: null },
  closedAt: { type: Date, default: null },
  renewalCount: { type: Number, default: 0 },
  renewalHistory: {
    type: [
      {
        renewedAt: { type: Date, default: Date.now },
        renewedBy: { type: String, default: '' },
        previousExpiryDate: { type: Date, default: null },
        newExpiryDate: { type: Date, default: null },
        durationDays: { type: Number, default: 30 },
        previousStatus: { type: String, default: '' },
        nextStatus: { type: String, default: '' },
        notes: { type: String, default: '' }
      }
    ],
    default: []
  },
  expiryRemindersSent: {
    threeDayReminderAt: { type: Date, default: null },
    expiryDayReminderAt: { type: Date, default: null }
  },
  match: { type: Number, default: 0 },
  why: { type: String, default: '' },
  companyType: { type: String, default: '' },
  industry: { type: String, default: '' },
  directEmployer: { type: Boolean, default: true },
  easyApply: { type: Boolean, default: false },
  immediate: { type: Boolean, default: false },
  walkin: { type: Boolean, default: false },
  relocation: { type: Boolean, default: false },
  visa: { type: Boolean, default: false },
  paid: { type: Boolean, default: true },
  ppo: { type: Boolean, default: false },
  certificate: { type: Boolean, default: false },
  fastResponse: { type: Boolean, default: false },
  earlyApplicant: { type: Boolean, default: false },

  // Metrics
  totalViews: { type: Number, default: 0 },
  totalApplications: { type: Number, default: 0 },
  apps: { type: Number, default: 0 },
  views: { type: Number, default: 0 },
  publishedAt: { type: Date, default: Date.now }
}, buildSchemaOptions('jobs'))

jobSchema.index({ category: 1, workMode: 1, isActive: 1 })
jobSchema.index({ status: 1, approvalStatus: 1, isActive: 1, expiryDate: 1 })
jobSchema.index({ status: 1, expiryDate: 1 })
jobSchema.index({ isActive: 1, expiryDate: 1 })
jobSchema.index({ mode: 1, type: 1, expLevel: 1 })
jobSchema.index({ employmentType: 1, experienceLevel: 1, location: 1 })
jobSchema.index({ loc: 1, category: 1 })
jobSchema.index({ company: 1, companyId: 1 })
jobSchema.index({ skills: 1 })
jobSchema.index({ salaryMin: 1, salaryMax: 1, postedHours: 1 })
jobSchema.index({ createdBy: 1, status: 1, createdAt: -1 })
jobSchema.index({ companyId: 1, status: 1, createdAt: -1 })
jobSchema.index({ createdAt: -1 })

const Job = mongoose.models.Job || mongoose.model('Job', jobSchema)

export default Job
