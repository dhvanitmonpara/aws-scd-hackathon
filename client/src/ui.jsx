const paths = {
  heart:
    'M20.5 4.8a5 5 0 0 0-7 0L12 6.3l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-9.2a5 5 0 0 0 0-7z',
  pulse: 'M2 12h5l2.6-6 4.2 13 2.7-7H22',
  home: 'm3 10 9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7',
  users:
    'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 3a4 4 0 0 1 0 8 M18 15a4 4 0 0 1 3 4v2',
  plus: 'M12 5v14 M5 12h14',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  chevron: 'm9 5 7 7-7 7',
  shield:
    'M12 2 3.5 5v6c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5z M8.5 12l2.3 2.3 4.7-5',
  flask: 'M9 3h6m-5 0v7L4 19q-1 2 1 2h14q2 0 1-2l-6-9V3 M7 15h10',
  drop: 'M12 2S5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-13-7-13z',
  chat: 'M21 11a9 9 0 0 1-13 8l-5 2 1-5a9 9 0 1 1 17-5z',
  pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  edit: 'm4 16 11-11 4 4L8 20l-5 1z M13 7l4 4',
  logout: 'M9 3H4v18h5 M9 12h12m-5-5 5 5-5 5',
  close: 'm5 5 14 14M19 5 5 19',
  book: 'M4 4h16v17H4z M8 4v17 M11 8h6 M11 12h4',
  leaf: 'M4 19C2 9 9 3 21 3c0 11-5 18-15 16 M3 22 16 9',
  menu: 'M3 5h18 M3 12h18 M3 19h18',
}
export function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <span className="brandmark">
        <Icon name="heart" size={27} />
        <i />
      </span>
      Wellnest
    </div>
  )
}
export function Avatar({ user }) {
  return (
    <span className={'avatar tone' + ((user.id - 1) % 3)}>
      {user.name
        .trim()
        .split(/\s+/)
        .map((n) => n[0])
        .filter((_, i, a) => i === 0 || i === a.length - 1)
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Notice() {
  return (
    <aside className="notice">
      <span className="notice-icon">
        <Icon name="shield" size={24} />
      </span>
      <div>
        <strong>A note on this demo</strong>
        <p>
          Use fictional profiles only. Wellnest offers general health
          information and cannot replace professional medical care.
        </p>
      </div>
    </aside>
  )
}
export function ErrorText({ children }) {
  return children ? (
    <p className="error" role="alert">
      {children}
    </p>
  ) : null
}
