import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { getAIProvider } from './ai-provider.js'

function routingResponse(intent) {
  const action =
    intent === 'find_nearby_clinics'
      ? { name: intent, arguments: '{}' }
      : { name: 'route_health_message', arguments: JSON.stringify({ intent }) }
  return Response.json({
    choices: [
      {
        message: {
          role: 'assistant',
          tool_calls: [
            { type: 'function', id: 'routing-fixture', function: action },
          ],
        },
      },
    ],
  })
}

test('provider selection keeps credentials and models paired', () => {
  assert.equal(getAIProvider({}), null)
  const keys = {
    GEMINI_API_KEY: 'google-fixture',
    OPENAI_API_KEY: 'openai-fixture',
  }
  assert.equal(getAIProvider(keys).label, 'OpenAI')
  const gemini = getAIProvider({ GEMINI_API_KEY: keys.GEMINI_API_KEY })
  assert.equal(gemini.label, 'Gemini')
  assert.equal(gemini.model, 'gemini-3.8-flash')
  assert.throws(
    () => getAIProvider({ AI_PROVIDER: 'gemini', OPENAI_API_KEY: 'fixture' }),
    /GEMINI_API_KEY/,
  )
  assert.throws(() => getAIProvider({ AI_PROVIDER: 'unknown' }), /AI_PROVIDER/)
})

test('profile, chat, tool consent and clinic retrieval through the HTTP API', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wellnest-test-'))
  process.env.DATABASE_PATH = join(dir, 'demo.sqlite')
  delete process.env.AI_PROVIDER
  delete process.env.GEMINI_API_KEY
  delete process.env.OPENAI_API_KEY
  const { default: app } = await import('./app.js')
  const { db } = await import('./db.js')
  const server = app.listen(0, '127.0.0.1')
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await new Promise((resolve, reject) =>
    server.once('listening', resolve).once('error', reject),
  )
  const origin = 'http://127.0.0.1:' + server.address().port + '/api'
  const localFetch = globalThis.fetch
  async function request(route, method = 'GET', body, expected = 200) {
    const response = await localFetch(origin + route, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = await response.json()
    assert.equal(response.status, expected, JSON.stringify(result))
    return result
  }
  const user = await request(
    '/users',
    'POST',
    { name: 'Test Profile', age: 30 },
    201,
  )
  const path = '/users/' + user.id
  await request(path, 'PATCH', { allergies: 'Pollen' })
  await request(path, 'PATCH', { age: -1 }, 400)
  assert.equal((await request(path + '/preferences')).clinic_search_radius, 2)
  await request(path + '/preferences', 'PATCH', { clinic_search_radius: 5 })
  const chat = await request(path + '/conversations', 'POST', {}, 201)
  const thread = path + '/conversations/' + chat.id
  const send = (content) => request(thread + '/messages', 'POST', { content })
  assert.match((await send('Summarize my profile'))[1].content, /Pollen/)
  await request(
    '/users/1/conversations/' + chat.id + '/messages',
    'GET',
    undefined,
    404,
  )
  const location = {
    latitude: 0,
    longitude: 0,
    consent: true,
    source: 'manual',
  }
  await request(thread + '/clinics', 'POST', location, 400)
  assert.match(
    (await send('Who won the football match?'))[1].content,
    /health questions/,
  )
  assert.match((await send('What is a clinic?'))[1].content, /outpatient care/)
  assert.equal((await send('I have a cough'))[1].extra.kind, 'symptom')
  assert.equal((await send('For several days'))[1].extra.kind, 'offer')
  assert.match((await send('No thanks'))[1].content, /skip the search/)
  await request(thread + '/clinics', 'POST', location, 400)
  assert.equal(
    (await send('Where can I get this checked?'))[1].extra.kind,
    'offer',
  )
  assert.equal((await send('Yes please'))[1].extra.kind, 'offer')
  await request(
    thread + '/clinics',
    'POST',
    { ...location, consent: false },
    400,
  )
  let providerState = 'limited'
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /overpass-api/)
    assert.match(options.body.get('data'), /around:5000,0,0/)
    if (providerState === 'limited') return new Response(null, { status: 429 })
    if (providerState === 'denied')
      return Response.json({ error: 'Queries are permanently banned.' })
    return Response.json({
      elements: [
        {
          type: 'way',
          id: 1,
          center: { lat: 0.02, lon: 0 },
          tags: { name: 'Fixture hospital', phone: '+123' },
        },
        {
          type: 'node',
          id: 2,
          lat: 0.01,
          lon: 0,
          tags: { name: 'Fixture clinic' },
        },
      ],
    })
  })
  await request(thread + '/clinics', 'POST', location, 429)
  providerState = 'denied'
  assert.match(
    (await request(thread + '/clinics', 'POST', location, 503)).error,
    /denied/,
  )
  providerState = 'available'
  const { extra } = await request(thread + '/clinics', 'POST', location)
  assert.deepEqual(
    extra.clinics.map((c) => c.phone),
    [null, '+123'],
  )
  assert.equal((await request(thread + '/messages')).at(-1).extra.radius, 5)
  assert.equal((await send('I have chest pressure'))[1].extra.kind, 'emergency')
  await request(thread + '/clinics', 'POST', location, 400)
  await request(path + '/conversations', 'POST', {}, 201)
  assert.equal((await request(path + '/conversations')).length, 2)
  const reopened = new DatabaseSync(process.env.DATABASE_PATH, {
    readOnly: true,
  })
  assert.equal(
    reopened.prepare('SELECT allergies FROM users WHERE id=?').get(user.id)
      .allergies,
    'Pollen',
  )
  reopened.close()

  process.env.OPENAI_API_KEY = 'local-test-fixture'
  let calls = 0
  globalThis.fetch.mock.mockImplementation(async (url, options) => {
    assert.match(url, /api.openai.com/)
    const payload = JSON.parse(options.body)
    if (payload.tool_choice === 'required')
      return routingResponse('health_chat')
    assert.match(payload.messages[1].content, /Pollen/)
    assert.ok(
      payload.messages.some((m) => m.content === 'Summarize my profile'),
    )
    assert.equal(payload.tools.length, 3)
    calls++
    const message =
      calls === 1
        ? {
            role: 'assistant',
            tool_calls: [
              {
                id: 'fixture',
                type: 'function',
                function: {
                  name: 'get_clinic_search_preferences',
                  arguments: '{}',
                },
              },
            ],
          }
        : { role: 'assistant', content: 'Your preferred radius is 5 km.' }
    if (calls === 2)
      assert.equal(
        JSON.parse(payload.messages.at(-1).content).clinic_search_radius,
        5,
      )
    return Response.json({ choices: [{ message }] })
  })
  assert.match((await send('What is my preferred radius?'))[1].content, /5 km/)
  assert.equal(calls, 2)

  process.env.AI_PROVIDER = 'gemini'
  process.env.GEMINI_API_KEY = 'gemini-test-fixture'
  process.env.GEMINI_MODEL = 'fixture-model'
  assert.deepEqual(await request('/health'), {
    status: 'ok',
    liveAI: true,
    provider: 'Gemini',
  })
  const toolCall = {
    id: 'gemini-call',
    type: 'function',
    function: { name: 'get_user_profile', arguments: '{}' },
    extra_content: { google: { thought_signature: 'opaque-fixture' } },
  }
  let geminiCalls = 0
  globalThis.fetch.mock.mockImplementation(async (url, options) => {
    assert.equal(
      url,
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    )
    assert.equal(options.headers.Authorization, 'Bearer gemini-test-fixture')
    const payload = JSON.parse(options.body)
    assert.equal(payload.model, 'fixture-model')
    if (payload.tool_choice === 'required') {
      assert.ok(
        payload.tools.some((t) => t.function.name === 'find_nearby_clinics'),
      )
      const { latestMessage, dialogue } = JSON.parse(
        payload.messages[1].content,
      )
      const routes = {
        'Write a JavaScript game about hospitals': 'off_topic',
        'It would help to know where a clinician could see me nearby.':
          'find_nearby_clinics',
        'Can you show me those places?': 'find_nearby_clinics',
        'What are my allergies?': 'health_chat',
      }
      if (latestMessage === 'Can you show me those places?')
        assert.equal(dialogue.at(-1).action, 'offer')
      assert.ok(routes[latestMessage])
      return routingResponse(routes[latestMessage])
    }
    assert.match(payload.messages[1].content, /Pollen/)
    assert.equal(payload.tools.length, 3)
    geminiCalls++
    const message =
      geminiCalls === 1
        ? { role: 'assistant', content: null, tool_calls: [toolCall] }
        : {
            role: 'assistant',
            content: 'Your profile lists pollen.',
          }
    if (geminiCalls === 2) {
      assert.deepEqual(payload.messages.at(-2).tool_calls, [toolCall])
      assert.equal(payload.messages.at(-1).tool_call_id, toolCall.id)
    }
    return Response.json({ choices: [{ message }] })
  })
  assert.match((await send('What are my allergies?'))[1].content, /pollen/)
  assert.match(
    (await send('Write a JavaScript game about hospitals'))[1].content,
    /health questions/,
  )
  await request(thread + '/clinics', 'POST', location, 400)
  assert.equal(
    (
      await send('It would help to know where a clinician could see me nearby.')
    )[1].extra.kind,
    'offer',
  )
  assert.equal(
    (await send('Can you show me those places?'))[1].extra.kind,
    'offer',
  )
  assert.equal((await send('I have chest pressure'))[1].extra.kind, 'emergency')
  assert.equal(geminiCalls, 2)

  const beforeFailure = await request(thread + '/messages')
  globalThis.fetch.mock.mockImplementationOnce(async () => {
    throw new DOMException('Fixture timeout', 'TimeoutError')
  })
  const timedOut = await request(
    thread + '/messages',
    'POST',
    { content: 'What are my allergies?' },
    504,
  )
  assert.match(timedOut.error, /Gemini took too long/)
  assert.deepEqual(await request(thread + '/messages'), beforeFailure)
  globalThis.fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 429 }),
  )
  const limited = await request(
    thread + '/messages',
    'POST',
    {
      content: 'What is the difference between outpatient and inpatient care?',
    },
    429,
  )
  assert.match(limited.error, /Gemini is rate-limiting/)
  globalThis.fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 429 }),
  )
  assert.match(
    (await send('What are my allergies?'))[1].content,
    /guided demo reply.*pollen/is,
  )
  assert.match((await send('What are my allergies?'))[1].content, /pollen/)
})

test(
  'a backend restart finishes an accepted chat POST',
  { timeout: 15000 },
  async (t) => {
    const { spawn } = await import('node:child_process')
    const { createInterface } = await import('node:readline')
    const { once } = await import('node:events')
    const http = await import('node:http')
    const dir = mkdtempSync(join(tmpdir(), 'wellnest-restart-'))
    const database = join(dir, 'demo.sqlite')
    const child = spawn(process.execPath, ['index.js'], {
      cwd: new URL('.', import.meta.url),
      env: {
        ...process.env,
        PORT: '0',
        DATABASE_PATH: database,
        AI_PROVIDER: '',
        GEMINI_API_KEY: '',
        OPENAI_API_KEY: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const exited = once(child, 'exit')
    const lines = createInterface({ input: child.stdout })[
      Symbol.asyncIterator
    ]()
    t.after(async () => {
      if (child.exitCode === null && child.signalCode === null)
        child.kill('SIGKILL')
      await exited
      rmSync(dir, { recursive: true, force: true })
    })
    let port
    while (!port) {
      const line = await lines.next()
      if (line.done) break
      port = line.value.match(/Wellnest listening on port (\d+)/)?.[1]
    }
    assert.ok(port, 'backend started')
    const base = 'http://127.0.0.1:' + port + '/api/users/1/conversations'
    const thread = await (await fetch(base, { method: 'POST' })).json()
    const body = JSON.stringify({ content: 'Find nearby clinics' })
    const req = http.request(base + '/' + thread.id + '/messages', {
      method: 'POST',
      headers: {
        Expect: '100-continue',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    })
    const response = once(req, 'response')
    const accepted = once(req, 'continue')
    req.flushHeaders()
    await accepted
    child.kill('SIGTERM')
    assert.match((await lines.next()).value, /finishing active requests/)
    req.end(body)
    const [res] = await response
    assert.equal(res.statusCode, 200)
    let result = ''
    for await (const chunk of res) result += chunk
    assert.equal(JSON.parse(result)[1].extra.kind, 'offer')
    assert.equal((await exited)[0], 0)
    const reopened = new DatabaseSync(database, { readOnly: true })
    try {
      assert.equal(
        reopened
          .prepare('SELECT COUNT(*) AS n FROM messages WHERE conversation_id=?')
          .get(thread.id).n,
        2,
      )
    } finally {
      reopened.close()
    }
  },
)
