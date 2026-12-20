import { wrap } from '../utils/response.js'
import { runHiringAssistantPrompt } from '../services/aiAssistantService.js'

// POST /api/ai/hiring-assistant
export const askHiringAssistant = wrap(async (req, res) => {
  const { prompt } = req.validatedBody || req.body || {}
  return res.json(await runHiringAssistantPrompt(prompt))
})
