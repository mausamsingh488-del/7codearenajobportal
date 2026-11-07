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
// Singleton documents: profile, company and savedJobs -> { key, value }
export const Setting = make('Setting', 'settings')
