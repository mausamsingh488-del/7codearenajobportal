/**
 * Provider-Agnostic LLM Adapter Interface (Disabled by Default).
 * Seven Code Arena uses deterministic rule-based assistants across candidate and recruiter workflows.
 * External LLM providers remain disabled unless explicitly implemented and enabled via LLM_PROVIDER.
 */

const DISABLED_VALUES = new Set(['', 'disabled', 'none', 'off', 'false', 'rule-based'])
const ADAPTER_REGISTRY = new Map()

export function getLlmProviderName() {
  return String(process.env.LLM_PROVIDER || 'disabled').trim().toLowerCase() || 'disabled'
}

export function isLlmEnabled(providerOverride = null) {
  const name = String(providerOverride ?? getLlmProviderName()).trim().toLowerCase()
  if (DISABLED_VALUES.has(name)) return false
  return ADAPTER_REGISTRY.has(name)
}

export function registerLlmAdapter(name, adapter) {
  ADAPTER_REGISTRY.set(String(name).trim().toLowerCase(), adapter)
}

export function getLlmAdapterStatus(providerOverride = null) {
  const provider = String(providerOverride ?? getLlmProviderName()).trim().toLowerCase() || 'disabled'
  const enabled = isLlmEnabled(provider)
  return {
    provider,
    enabled,
    mode: enabled ? provider : 'rule-based',
    reason: enabled
      ? `External LLM adapter "${provider}" active.`
      : 'External LLM adapter is disabled by default; deterministic rule-based matching is active.'
  }
}

export async function generateWithLlmAdapter(payload = {}, { provider = null } = {}) {
  const status = getLlmAdapterStatus(provider)
  if (!status.enabled) {
    return {
      enabled: false,
      usedFallback: true,
      mode: 'rule-based',
      reason: status.reason,
      text: null
    }
  }
  const adapter = ADAPTER_REGISTRY.get(status.provider)
  return adapter.generate(payload)
}
