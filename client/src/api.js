export async function api(path, method = 'GET', body) {
  let response
  try {
    response = await fetch('/api' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw Error(
      'Unable to reach Wellnest. Check your connection and try again.',
    )
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null)
    throw Error(data?.error || 'The server is unavailable. Please try again.')
  return data
}
