import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const submissionSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  candidateId: { type: Schema.Types.Mixed, index: true },
  candidateName: { type: String, default: '' },
  testTitle: { type: String, required: true, trim: true },
  score: { type: Number, default: 0 },
  maxScore: { type: Number, default: 100 },
  flags: { type: String, default: 'Clean' },
  submittedAt: { type: String, default: '' },
  status: { type: String, default: 'Evaluated', index: true }
}, buildSchemaOptions('submissions'))

submissionSchema.index({ candidateId: 1, submittedAt: -1 })

const Submission = mongoose.models.Submission || mongoose.model('Submission', submissionSchema)

export default Submission
