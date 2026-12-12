import express from 'express'
import { fileURLToPath } from 'node:url'
import {
  db,
  atomic,
  addMessage,
  messages,
  problem,
  get_user_profile,
  saveProfile,
  update_user_profile,
  get_clinic_search_preferences,
} from './db.js'
import { getAIProvider } from './ai-provider.js'
import { respond } from './assistant.js'
import { find_nearby_clinics, radii } from './clinics.js'

const app = express()
app.use(express.json({ limit: '32kb' }))
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
app.get('/api/health', (req, res) => {
  const provider = getAIProvider()
  res.json({ status: 'ok', liveAI: Boolean(provider), provider: provider?.label ?? null })
})
app.get('/api/users', (req, res) =>
  res.json(db.prepare('SELECT * FROM users ORDER BY id').all()),
)
app.post('/api/users', (req, res) =>
  res.status(201).json(saveProfile(null, req.body)),
)
app.param('uid', (req, res, next, id) => {
  req.user = get_user_profile(id)
  next()
})
const path = '/api/users/:uid'
app.patch(path, (req, res) =>
  res.json(update_user_profile(req.user.id, req.body)),
)
app.get(path + '/preferences', (req, res) =>
  res.json(get_clinic_search_preferences(req.user.id)),
)
app.patch(path + '/preferences', (req, res) => {
  const radius = req.body.clinic_search_radius
  if (!radii.includes(radius)) throw problem(400, 'Choose a supported radius.')
  db.prepare(
    'UPDATE user_preferences SET clinic_search_radius=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?',
  ).run(radius, req.user.id)
  res.json(get_clinic_search_preferences(req.user.id))
})
const threads = path + '/conversations'
app.get(threads, (req, res) =>
  res.json(
    db
      .prepare(
        'SELECT * FROM conversations WHERE user_id=? ORDER BY updated_at DESC,id DESC',
      )
      .all(req.user.id),
  ),
)
app.post(threads, (req, res) => {
  const id = db
    .prepare('INSERT INTO conversations(user_id) VALUES(?)')
    .run(req.user.id).lastInsertRowid
  res
    .status(201)
    .json(db.prepare('SELECT * FROM conversations WHERE id=?').get(id))
})
app.param('cid', (req, res, next, id) => {
  req.thread = db
    .prepare('SELECT * FROM conversations WHERE user_id=? AND id=?')
    .get(req.user.id, id)
  if (!req.thread) throw problem(404, 'Conversation could not be found.')
  next()
})
const thread = threads + '/:cid'
const busy = new Set()
function singleTurn(fn) {
  return async (req, res) => {
    const id = req.thread.id
    if (busy.has(id))
      throw problem(409, 'Please wait for the current response.')
    busy.add(id)
    try {
      await fn(req, res)
    } finally {
      busy.delete(id)
    }
  }
}
app.get(thread + '/messages', (req, res) => res.json(messages(req.thread.id)))
app.post(
  thread + '/messages',
  singleTurn(async (req, res) => {
    const text = req.body.content?.trim?.()
    if (!text || text.length > 6000)
      throw problem(400, 'Enter a message of up to 6,000 characters.')
    const id = req.thread.id,
      history = messages(id)
    const answer = await respond(req.user, history, text)
    res.json(
      atomic(() => {
        const pair = [
          addMessage(id, 'user', text),
          addMessage(id, 'assistant', answer.content, answer.extra),
        ]
        db.prepare(
          'UPDATE conversations SET title=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',
        ).run(history.length ? req.thread.title : text.slice(0, 62), id)
        return pair
      }),
    )
  }),
)
app.post(
  thread + '/clinics',
  singleTurn(async (req, res) => {
    const id = req.thread.id,
      last = db
        .prepare(
          'SELECT extra FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 1',
        )
        .get(id)
    if (
      req.body.consent !== true ||
      JSON.parse(last?.extra || 'null')?.kind !== 'offer'
    )
      throw problem(
        400,
        'A current clinic offer and one-time location consent are required.',
      )
    const radius = get_clinic_search_preferences(
      req.user.id,
    ).clinic_search_radius
    const clinics = await find_nearby_clinics(
      req.body.latitude,
      req.body.longitude,
      radius,
    )
    res.json(
      atomic(() => {
        db.prepare(
          'UPDATE user_preferences SET location_sharing_enabled=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?',
        ).run(req.body.source === 'device' ? 1 : 0, req.user.id)
        db.prepare(
          'UPDATE conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=?',
        ).run(id)
        return addMessage(id, 'assistant', 'Nearby healthcare facilities', {
          kind: 'results',
          radius,
          clinics,
        })
      }),
    )
  }),
)
app.use('/api', (req, res) =>
  res.status(404).json({ error: 'Unknown API route.' }),
)
app.use(
  express.static(fileURLToPath(new URL('../client/dist', import.meta.url))),
)
app.use((err, req, res, next) => {
  res
    .status(err.status || 503)
    .json({
      error: err.status
        ? err.message
        : 'The service could not complete the request. Please try again.',
    })
})
export default app
