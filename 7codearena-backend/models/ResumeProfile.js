import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const educationSchema = new Schema({
  college: { type: String, default: '' },
  degree: { type: String, default: '' },
  branch: { type: String, default: '' },
  gradYear: { type: String, default: '' },
  cgpa: { type: String, default: '' },
  currentSemester: { type: String, default: '' },
  qualificationLevel: { type: String, default: '' }
}, { _id: false })

const experienceItemSchema = new Schema({
  company: { type: String, default: '' },
  title: { type: String, default: '' },
  type: { type: String, default: 'Internship' },
  startDate: { type: String, default: '' },
  endDate: { type: String, default: '' },
  responsibilities: { type: String, default: '' }
}, { _id: false })

const projectItemSchema = new Schema({
  name: { type: String, default: '' },
  tech: { type: String, default: '' },
  github: { type: String, default: '' },
  demo: { type: String, default: '' },
  description: { type: String, default: '' }
}, { _id: false })

const linksSchema = new Schema({
  github: { type: String, default: '' },
  linkedin: { type: String, default: '' },
  portfolio: { type: String, default: '' },
  codingProfile: { type: String, default: '' },
  visibility: { type: String, default: 'Public' }
}, { _id: false })

const resumeProfileSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  userId: { type: String, index: true, default: 'default' },
  title: { type: String, required: true, trim: true },
  targetRole: { type: String, default: '' },
  template: { type: String, default: 'modern' },
  fullName: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  location: { type: String, default: '' },
  summary: { type: String, default: '' },
  skills: { type: [String], default: [] },
  education: { type: educationSchema, default: () => ({}) },
  experience: { type: [experienceItemSchema], default: [] },
  projects: { type: [projectItemSchema], default: [] },
  links: { type: linksSchema, default: () => ({}) },
  isDefault: { type: Boolean, default: false },
  updatedAt: { type: Schema.Types.Mixed }
}, buildSchemaOptions('resumeProfiles'))

resumeProfileSchema.index({ userId: 1, isDefault: -1, updatedAt: -1 })

const ResumeProfile = mongoose.models.ResumeProfile || mongoose.model('ResumeProfile', resumeProfileSchema)

export default ResumeProfile
