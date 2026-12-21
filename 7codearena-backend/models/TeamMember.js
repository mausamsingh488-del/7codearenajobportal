import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const teamMemberSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  ownerUid: { type: String, required: true, index: true },
  companyId: { type: Schema.Types.Mixed, index: true, default: null },
  companyName: { type: String, default: '', trim: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  role: {
    type: String,
    enum: ['Admin', 'Recruiter', 'Interviewer', 'Reviewer'],
    default: 'Reviewer'
  },
  access: { type: String, default: 'Applicants & Interviews', trim: true },
  inviteStatus: {
    type: String,
    enum: ['Pending', 'Active', 'Revoked'],
    default: 'Pending',
    index: true
  },
  invitedByUid: { type: String, default: null }
}, buildSchemaOptions('teamMembers'))

teamMemberSchema.index({ ownerUid: 1, createdAt: -1 })
teamMemberSchema.index({ companyId: 1, inviteStatus: 1 })

const TeamMember = mongoose.models.TeamMember || mongoose.model('TeamMember', teamMemberSchema)

export default TeamMember
