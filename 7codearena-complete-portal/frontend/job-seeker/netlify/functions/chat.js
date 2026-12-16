const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages'
const MODEL = 'claude-sonnet-4-6'
const MAX_TOKENS = 1000
const MAX_HISTORY_MESSAGES = 10
const MAX_INPUT_CHARS = 1000
const RATE_LIMIT_WINDOW_MS = 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 20

const BASE_SYSTEM_PROMPT =
  'You are the 7CodeArena assistant. Help job seekers with job search, resume/ATS tips, interview prep and skill learning, and help recruiters with job posting and candidate screening. Keep answers short, practical and friendly. Reply in the same language the user writes in (English, Hindi or Hinglish). If you don\'t know something about the platform, say so instead of guessing. Never ask for passwords or sensitive personal data.'

// In-memory sliding window store per IP for warm serverless instances.
const ipRequests = new Map()

function getClientIp(req, context) {
  if (context?.ip) return context.ip
  const nfIp = req.headers.get('x-nf-client-connection-ip')
  if (nfIp) return nfIp.trim()
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return 'unknown'
}

function isRateLimited(ip) {
  const now = Date.now()
  const cutoff = now - RATE_LIMIT_WINDOW_MS
  const timestamps = (ipRequests.get(ip) || []).filter((t) => t > cutoff)

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipRequests.set(ip, timestamps)
    return true
  }

  timestamps.push(now)
  ipRequests.set(ip, timestamps)

  // Keep map bounded if many distinct IPs hit a warm container.
  if (ipRequests.size > 2000) {
    for (const [key, list] of ipRequests.entries()) {
      const fresh = list.filter((t) => t > cutoff)
      if (fresh.length === 0) ipRequests.delete(key)
      else ipRequests.set(key, fresh)
    }
  }

  return false
}

function jsonResponse(payload, status = 200) {
  return Response.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

export default async (req, context) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405)
  }

  const clientIp = getClientIp(req, context)
  if (isRateLimited(clientIp)) {
    return jsonResponse(
      { error: 'Rate limit exceeded. Please wait a minute before sending more messages.' },
      429
    )
  }

  let body
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  const rawMessages = body?.messages
  const mode = body?.mode === 'recruiter' ? 'recruiter' : 'seeker'

  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return jsonResponse({ error: 'At least one message is required.' }, 400)
  }

  const recentRaw = rawMessages.slice(-MAX_HISTORY_MESSAGES)
  const sanitized = []

  for (let i = 0; i < recentRaw.length; i += 1) {
    const item = recentRaw[i]
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue
    if (typeof item.content !== 'string') continue

    const trimmed = item.content.trim()
    if (!trimmed) continue

    const isLatestUser = i === recentRaw.length - 1 && item.role === 'user'
    if (isLatestUser && trimmed.length > MAX_INPUT_CHARS) {
      return jsonResponse(
        { error: `Message is too long. Please keep messages under ${MAX_INPUT_CHARS} characters.` },
        400
      )
    }

    sanitized.push({
      role: item.role,
      content: trimmed.slice(0, MAX_INPUT_CHARS),
    })
  }

  // Anthropic Messages API requires the conversation array to start with a user turn.
  while (sanitized.length > 0 && sanitized[0].role !== 'user') {
    sanitized.shift()
  }

  if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
    return jsonResponse({ error: 'A valid user message is required.' }, 400)
  }

  const apiKey =
    process.env.ANTHROPIC_API_KEY ||
    (typeof Netlify !== 'undefined' && Netlify.env ? Netlify.env.get('ANTHROPIC_API_KEY') : undefined)

  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY is not configured')
    return jsonResponse({ error: 'Assistant service is not configured yet.' }, 503)
  }

  const modeContext =
    mode === 'recruiter'
      ? ' The user is currently in Recruiter mode.'
      : ' The user is currently in Job Seeker mode.'

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25000)

  try {
    const response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: BASE_SYSTEM_PROMPT + modeContext,
        messages: sanitized,
      }),
    })

    if (!response.ok) {
      const status = response.status === 429 ? 429 : 502
      console.error('Anthropic API error:', response.status)
      return jsonResponse(
        {
          error:
            status === 429
              ? 'Assistant is busy right now. Please try again in a moment.'
              : 'Unable to get a response from the assistant right now.',
        },
        status
      )
    }

    const data = await response.json()
    const reply = Array.isArray(data?.content)
      ? data.content
          .filter((block) => block?.type === 'text' && typeof block.text === 'string')
          .map((block) => block.text)
          .join('\n')
          .trim()
      : ''

    if (!reply) {
      return jsonResponse({ error: 'Assistant returned an empty response.' }, 502)
    }

    return jsonResponse({ reply })
  } catch (err) {
    console.error('Chat function error:', err?.name || 'Error')
    return jsonResponse({ error: 'Failed to reach the assistant service.' }, 502)
  } finally {
    clearTimeout(timeout)
  }
}
