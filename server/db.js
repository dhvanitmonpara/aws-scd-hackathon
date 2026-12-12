import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

export const db = new DatabaseSync(
  process.env.DATABASE_PATH ||
    fileURLToPath(new URL('./wellnest.sqlite', import.meta.url)),
)
db.exec(`PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER NOT NULL, gender TEXT, blood_group TEXT,
 height REAL, weight REAL, allergies TEXT, medical_conditions TEXT, medications TEXT, emergency_contact TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS user_preferences (
 id INTEGER PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 clinic_search_radius INTEGER DEFAULT 2, location_sharing_enabled INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS conversations (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT DEFAULT 'New conversation',
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages (
 id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 role TEXT CHECK(role IN ('assistant','user')), content TEXT NOT NULL, extra TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS messages_thread ON messages(conversation_id,id);
CREATE INDEX IF NOT EXISTS conversations_owner ON conversations(user_id,updated_at);`)

export function problem(status, message) {
  return Object.assign(new Error(message), { status })
}
export function atomic(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
export function get_user_profile(id) {
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(id)
  if (!user) throw problem(404, 'Profile could not be found.')
  return user
}
export function get_clinic_search_preferences(id) {
  return db.prepare('SELECT * FROM user_preferences WHERE user_id=?').get(id)
}
export const fields = [
  'name',
  'age',
  'gender',
  'blood_group',
  'height',
  'weight',
  'allergies',
  'medical_conditions',
  'medications',
  'emergency_contact',
]
export function saveProfile(id, data) {
  const p = id ? { ...get_user_profile(id), ...data } : data
  const values = fields.map((key) => {
    const v = p[key]
    if ((v == null || v === '') && !['name', 'age'].includes(key)) return null
    if (['age', 'height', 'weight'].includes(key)) {
      const n = Number(v)
      if (
        !['string', 'number'].includes(typeof v) ||
        String(v).trim() === '' ||
        !Number.isFinite(n) ||
        (key === 'age'
          ? !Number.isInteger(n) || n < 0 || n > 125
          : n <= 0 || n > 1000)
      )
        throw problem(400, 'Enter a valid ' + key + '.')
      return n
    }
    if (
      typeof v !== 'string' ||
      v.length > (key === 'name' ? 80 : 2000) ||
      (key === 'name' && !v.trim())
    )
      throw problem(400, 'Check the ' + key.replaceAll('_', ' ') + ' field.')
    return v.trim()
  })
  return atomic(() => {
    if (id)
      db.prepare(
        'UPDATE users SET ' +
          fields.map((k) => k + '=?').join(',') +
          ', updated_at=CURRENT_TIMESTAMP WHERE id=?',
      ).run(...values, id)
    else {
      id = Number(
        db
          .prepare(
            'INSERT INTO users (' +
              fields.join(',') +
              ') VALUES (' +
              fields.map(() => '?').join(',') +
              ')',
          )
          .run(...values).lastInsertRowid,
      )
      db.prepare('INSERT INTO user_preferences(user_id) VALUES (?)').run(id)
    }
    return get_user_profile(id)
  })
}
export function update_user_profile(id, data) {
  return saveProfile(id, data)
}
if (!db.prepare('SELECT id FROM users LIMIT 1').get()) {
  for (const [name, age, gender, blood_group] of [
    ['Alex Morgan', 28, 'Male', 'O+'],
    ['Sarah Chen', 34, 'Female', 'A+'],
    ['Jordan Lee', 42, 'Non-binary', 'B+'],
  ])
    saveProfile(null, { name, age, gender, blood_group })
}
export function addMessage(thread, role, content, extra = null) {
  const { lastInsertRowid } = db
    .prepare(
      'INSERT INTO messages(conversation_id,role,content,extra) VALUES(?,?,?,?)',
    )
    .run(thread, role, content, JSON.stringify(extra))
  return { id: Number(lastInsertRowid), role, content, extra }
}
export function messages(thread) {
  return db
    .prepare('SELECT * FROM messages WHERE conversation_id=? ORDER BY id')
    .all(thread)
    .map((m) => ({ ...m, extra: JSON.parse(m.extra) }))
}
