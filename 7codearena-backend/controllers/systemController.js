import { isConnected } from '../config/db.js'
import { getEmailProviderName } from '../services/email/emailService.js'
import { getStorageProviderName } from '../services/storage/storageAdapter.js'
import { getLlmAdapterStatus } from '../services/ai/llmAdapter.js'

const PORT = process.env.PORT || 5000

export const getHealthStatus = (_req, res) => {
  const llm = getLlmAdapterStatus()
  return res.json({
    ok: true,
    status: 'online',
    service: '7CodeArena Unified API Server',
    uptime: Number(process.uptime().toFixed(2)),
    dbConnected: Boolean(isConnected),
    providers: {
      email: getEmailProviderName(),
      storage: getStorageProviderName(),
      llm: llm.mode
    },
    timestamp: new Date().toISOString()
  })
}

export const getOverview = (_req, res) => {
  res.json({
    status: 'online',
    service: '7CodeArena Unified API Server',
    port: Number(PORT),
    dbConnected: Boolean(isConnected),
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/health',
      apiHealth: '/api/health',
      jobs: '/api/jobs',
      companies: '/api/companies',
      candidates: '/api/candidates',
      applications: '/api/applications',
      assessments: '/api/assessments',
      interviews: '/api/interviews',
      messages: '/api/messages',
      profile: '/api/profile',
      recruiterStats: '/api/stats/recruiter',
      jobseekerStats: '/api/stats/jobseeker'
    }
  })
}
