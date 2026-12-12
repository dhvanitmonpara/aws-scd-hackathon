import { useEffect, useState } from 'react'
import { api } from './api'
import { Avatar, Brand, Icon, Notice, ErrorText } from './ui'
import ProfileForm from './ProfileForm'
import Chat from './Chat'
import './App.css'

export default function App() {
  const [users, setUsers] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0)
  const [selected, setSelected] = useState(null),
    [editing, setEditing] = useState(null),
    [provider, setProvider] = useState(null)
  useEffect(() => {
    let active = true
    Promise.all([api('/users'), api('/health')])
      .then(([people, health]) => {
        if (active) {
          setUsers(people)
          setProvider(health.provider)
        }
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [retry])
  const user = users.find((u) => u.id === selected)
  function saved(p) {
    setUsers((old) =>
      old.some((u) => u.id === p.id)
        ? old.map((u) => (u.id === p.id ? p : u))
        : [...old, p],
    )
    setEditing(null)
  }
  return (
    <>
      <header>
        <div className="header-inner">
          <Brand />
          <div className="brand-desc">Personal health assistant</div>
          <span className="demo">
            <i />
            Demo workspace
          </span>
        </div>
      </header>
      <main>
        <nav aria-label="Breadcrumb">
          <Icon name="home" size={15} />
          <span>Workspace</span>
          <Icon name="chevron" size={12} />
          {user ? (
            <>
              <button onClick={() => setSelected(null)}>Profiles</button>
              <Icon name="chevron" size={12} /> Health chat
            </>
          ) : (
            'Profile selection'
          )}
        </nav>
        {user ? (
          <Chat
            key={user.id}
            user={user}
            provider={provider}
            onEdit={(draft) => setEditing({ ...user, ...draft })}
            logout={() => setSelected(null)}
          />
        ) : (
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="eyebrow">
                  <i />
                  PERSONAL HEALTH HUB
                </span>
                <h1>
                  Your health workspace<span>.</span>
                </h1>
                <p>
                  Select a profile to continue your conversations,
                  <br className="wide" /> manage health details, and find nearby
                  care.
                </p>
              </div>
              <img
                className="hero-art"
                src="/care-art.jpg"
                alt="Illustrated medical bag, stethoscope and leafy sprigs"
              />
            </section>
            <section className="profiles">
              <div className="section-head">
                <div>
                  <div className="title-row">
                    <Icon name="users" size={24} />
                    <h2>Health profiles</h2>
                    <span className="count">{users.length}</span>
                  </div>
                  <p>Choose a profile to open its personal workspace.</p>
                </div>
                <button className="primary" onClick={() => setEditing({})}>
                  <Icon name="plus" />
                  Create profile
                </button>
              </div>
              {loading && <p role="status">Loading profiles…</p>}
              <ErrorText>{error}</ErrorText>
              {error && (
                <button
                  onClick={() => {
                    setError('')
                    setLoading(true)
                    setRetry(retry + 1)
                  }}
                >
                  Retry
                </button>
              )}
              <div className="cards">
                {users.map((u) => (
                  <article className="card" key={u.id}>
                    <div className="card-top">
                      <Avatar user={u} />
                      <span className="profile-id">
                        ID · {String(u.id).padStart(3, '0')}
                      </span>
                    </div>
                    <h3>{u.name}</h3>
                    <div className="facts">
                      {u.age} years old
                      {u.gender && (
                        <>
                          {' '}
                          <span>·</span> {u.gender}
                        </>
                      )}
                    </div>
                    <div className="blood">
                      <Icon name="drop" size={14} />
                      {u.blood_group
                        ? 'Blood group ' + u.blood_group
                        : 'Blood group unspecified'}
                    </div>
                    <button
                      className="open-profile"
                      onClick={() => setSelected(u.id)}
                    >
                      Open workspace
                      <Icon name="arrow" size={17} />
                    </button>
                  </article>
                ))}
              </div>
            </section>
            <Notice />
          </>
        )}
      </main>
      <footer>
        <div>
          <Icon name="pulse" size={18} /> Wellnest <span> / </span> Healthcare
          assistant
        </div>
        <span>Hackathon MVP · v1.0</span>
      </footer>
      {editing && (
        <ProfileForm
          user={editing}
          onClose={() => setEditing(null)}
          onSave={saved}
        />
      )}
    </>
  )
}
