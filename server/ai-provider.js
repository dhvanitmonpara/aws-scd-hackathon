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

function providerError(status, message) {
  return Object.assign(new Error(message), { status })
}

export function createChatRequest(provider) {
  // Share one deadline across intent routing, the reply, and tool follow-ups.
  const signal = AbortSignal.timeout(20000)
  return async (payload) => {
    let response
    try {
      response = await fetch(provider.endpoint, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + provider.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: provider.model,
          ...(provider.label === 'Gemini' && /^gemini-[34]/.test(provider.model)
            ? { reasoning_effort: 'low' }
            : {}),
          ...payload,
        }),
        signal,
      })
      if (response.ok) return (await response.json()).choices?.[0]?.message
    } catch (error) {
      if (signal.aborted || error.name === 'TimeoutError')
        throw providerError(
          504,
          provider.label +
            ' took too long to reply. Please send your message again.',
        )
      throw providerError(
        502,
        'Could not get a response from ' +
          provider.label +
          '. Please try again.',
      )
    }
    if (response.status === 429)
      throw providerError(
        429,
        provider.label +
          ' is rate-limiting chat requests. Please try again shortly.',
      )
    throw providerError(
      503,
      provider.label +
        ' could not complete the chat request (HTTP ' +
        response.status +
        '). Please try again.',
    )
  }
}
