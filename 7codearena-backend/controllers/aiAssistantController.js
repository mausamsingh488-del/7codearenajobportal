import { wrap } from '../utils/response.js'
import { computeSeekerRuleBasedAts, runHiringAssistantPrompt } from '../services/aiAssistantService.js'
import { getLlmAdapterStatus } from '../services/ai/llmAdapter.js'

// GET /api/ai/status
export const getAiEngineStatus = wrap(async (_req, res) => {
  return res.json({ success: true, engine: 'rule-based', llm: getLlmAdapterStatus() })
})

// GET /api/ai/seeker-ats
export const getSeekerAtsSummary = wrap(async (req, res) => {
  const result = await computeSeekerRuleBasedAts(req.user)
  return res.json({ success: true, ...result })
})

// POST /api/ai/hiring-assistant
export const askHiringAssistant = wrap(async (req, res) => {
  const { prompt } = req.validatedBody || req.body || {}
  return res.json(await runHiringAssistantPrompt(prompt))
})
