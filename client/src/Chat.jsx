import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Icon, Avatar, ErrorText } from './ui'
import { ClinicOffer, ClinicResults, Radius } from './Clinics'

export default function Chat({ user, provider, onEdit, logout }) {
  const path = '/users/' + user.id,
    base = path + '/conversations'
  const [threads, setThreads] = useState([]),
    [thread, setThread] = useState(null),
    [history, setHistory] = useState([]),
    [radius, setRadius] = useState(2)
  const [draft, setDraft] = useState(''),
    [busy, setBusy] = useState(true),
    [pending, setPending] = useState(''),
    [error, setError] = useState(''),
    [reload, setReload] = useState(0)
  const end = useRef(null)
  useEffect(() => {
    let active = true
    Promise.all([api(base), api(path + '/preferences')])
      .then(([t, p]) => {
        if (active) {
          setThreads(t)
          setRadius(p.clinic_search_radius)
        }
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setBusy(false))
    return () => {
      active = false
    }
  }, [base, path, reload])
  useEffect(() => {
    if (history.length || pending)
      end.current?.scrollIntoView({ block: 'nearest' })
  }, [history, pending])
  async function changeRadius(r) {
    setBusy(true)
    try {
      const p = await api(path + '/preferences', 'PATCH', {
        clinic_search_radius: r,
      })
      setRadius(p.clinic_search_radius)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function open(t) {
    setBusy(true)
    setError('')
    try {
      const msgs = await api(base + '/' + t.id + '/messages')
      setThread(t)
      setHistory(msgs)
      setDraft('')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  function fresh() {
    setThread(null)
    setHistory([])
    setError('')
    setDraft('')
  }
  async function send(input) {
    const text = input.trim()
    if (!text || busy) return
    setBusy(true)
    setPending(text)
    setDraft('')
    setError('')
    try {
      const t = thread || (await api(base, 'POST'))
      if (!thread) {
        setThread(t)
        setThreads((old) => [t, ...old])
      }
      const pair = await api(base + '/' + t.id + '/messages', 'POST', {
        content: text,
      })
      setHistory((old) => [...old, ...pair])
      const updated = {
        ...t,
        title: history.length ? t.title : text.slice(0, 62),
      }
      setThread(updated)
      setThreads((old) => [updated, ...old.filter((c) => c.id !== t.id)])
    } catch (e) {
      setError(e.message)
      setDraft(text)
    } finally {
      setBusy(false)
      setPending('')
    }
  }
  const suggestions = [
    ['book', 'Summarize my health profile'],
    ['leaf', 'How can I improve my sleep routine?'],
    ['pin', 'Find nearby clinics'],
  ]
  return (
    <div className="chat-layout">
      <aside className="sidebar">
        <div className="identity">
          <Avatar user={user} />
          <div>
            <strong>{user.name}</strong>
            <small>Selected profile</small>
          </div>
        </div>
        <button className="primary" disabled={busy} onClick={fresh}>
          <Icon name="plus" />
          New conversation
        </button>
        <h3>Conversations</h3>
        <div className="thread-list">
          {threads.length ? (
            threads.map((t) => (
              <button
                key={t.id}
                className={t.id === thread?.id ? 'active' : ''}
                disabled={busy}
                onClick={() => open(t)}
              >
                <Icon name="chat" size={15} />
                {t.title}
              </button>
            ))
          ) : (
            <small>Your conversations will appear here.</small>
          )}
        </div>
        <div className="sidebar-bottom">
          <Radius value={radius} change={changeRadius} disabled={busy} />
          <button disabled={busy} onClick={() => onEdit({})}>
            <Icon name="edit" />
            Profile settings
          </button>
          <button onClick={logout}>
            <Icon name="logout" />
            Log out
          </button>
        </div>
      </aside>
      <section className="chat">
        <div className="chat-head">
          <div>
            <Icon name="chat" />
            <b>Health assistant</b>
          </div>
          <small>{provider || 'Guided demo'}</small>
        </div>
        <div className="feed" aria-live="polite">
          {!history.length && !pending && (
            <div className="welcome">
              <span className="welcome-icon">
                <Icon name="pulse" size={32} />
              </span>
              <h2>Hello, {user.name.split(' ')[0]}.</h2>
              <p>What would you like to talk about today?</p>
              {!provider && (
                <small>
                  Guided demo with sample responses. Try a topic below.
                </small>
              )}
              <div className="suggestions">
                {suggestions.map(([icon, s]) => (
                  <button key={s} disabled={busy} onClick={() => send(s)}>
                    <Icon name={icon} />
                    {s}
                    <Icon name="arrow" size={15} />
                  </button>
                ))}
              </div>
            </div>
          )}
          {history.map((m, i) => (
            <div key={m.id} className={'msg ' + m.role}>
              <small>
                {m.extra?.kind === 'results'
                  ? 'OpenStreetMap'
                  : m.role === 'user'
                    ? 'You'
                    : 'Wellnest'}
              </small>
              {m.extra?.kind === 'results' ? (
                <ClinicResults extra={m.extra} />
              ) : (
                <div className={'bubble ' + (m.extra?.kind || '')}>
                  {m.content}
                </div>
              )}
              {m.extra?.kind === 'offer' &&
                i === history.length - 1 &&
                !pending && (
                  <ClinicOffer
                    url={base + '/' + thread.id}
                    radius={radius}
                    change={changeRadius}
                    busy={busy}
                    setBusy={setBusy}
                    onResult={(r) => setHistory((old) => [...old, r])}
                  />
                )}
              {m.extra?.kind === 'edit' && (
                <button disabled={busy} onClick={() => onEdit(m.extra.data)}>
                  Review profile changes
                </button>
              )}
            </div>
          ))}
          {pending && (
            <>
              <div className="msg user">
                <small>You</small>
                <div className="bubble">{pending}</div>
              </div>
              <small role="status">Wellnest is responding…</small>
            </>
          )}
          <div ref={end} />
        </div>
        <ErrorText>{error}</ErrorText>
        {error && !thread && (
          <button
            onClick={() => {
              setError('')
              setReload(reload + 1)
            }}
          >
            Reload workspace
          </button>
        )}
        <div className="compose">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              send(draft)
            }}
          >
            <textarea
              rows="2"
              maxLength={6000}
              aria-label="Message"
              placeholder="Ask a health question…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault()
                  send(draft)
                }
              }}
            />
            <button
              aria-label="Send message"
              className="primary"
              disabled={busy || !draft.trim()}
            >
              <Icon name="arrow" />
            </button>
          </form>
          <small>Demo only · Use fictional health information.</small>
        </div>
      </section>
    </div>
  )
}
