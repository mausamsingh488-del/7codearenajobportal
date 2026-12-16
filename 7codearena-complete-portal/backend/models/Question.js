import mongoose from 'mongoose'
import { buildSchemaOptions } from './schemaOptions.js'

const { Schema } = mongoose

const questionSchema = new Schema({
  id: { type: Schema.Types.Mixed, index: true },
  q: { type: String, required: true, trim: true },
  o: { type: [String], required: true },
  a: { type: Number, required: true }
}, buildSchemaOptions('questions'))

const Question = mongoose.models.Question || mongoose.model('Question', questionSchema)

export default Question
