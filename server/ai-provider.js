const providers = {
  openai: {
    label: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    keyVariable: 'OPENAI_API_KEY',
    modelVariable: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini',
  },
  gemini: {
    label: 'Gemini',
    endpoint:
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keyVariable: 'GEMINI_API_KEY',
    modelVariable: 'GEMINI_MODEL',
    defaultModel: 'gemini-3.8-flash',
  },
}

export function getAIProvider(env = process.env) {
  const selected =
    env.AI_PROVIDER?.trim().toLowerCase() ||
    Object.keys(providers).find((id) => env[providers[id].keyVariable]?.trim())
  if (!selected) return null
  if (!Object.hasOwn(providers, selected)) {
    throw new Error('AI_PROVIDER must be openai or gemini.')
  }
  const config = providers[selected]
  const apiKey = env[config.keyVariable]?.trim()
  if (!apiKey)
    throw new Error(
      'Set ' + config.keyVariable + ' to enable ' + config.label + '.',
    )
  return {
    label: config.label,
    endpoint: config.endpoint,
    apiKey,
    model: env[config.modelVariable]?.trim() || config.defaultModel,
  }
}
