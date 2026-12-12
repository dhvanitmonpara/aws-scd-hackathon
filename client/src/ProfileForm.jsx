import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Icon, ErrorText } from './ui'
const groups = [
  [
    'Personal details',
    [
      ['name', 'Full name'],
      ['age', 'Age'],
      ['gender', 'Gender'],
      ['blood_group', 'Blood group'],
      ['height', 'Height (cm)'],
      ['weight', 'Weight (kg)'],
    ],
  ],
  [
    'Health details',
    [
      ['allergies', 'Known allergies'],
      ['medical_conditions', 'Existing conditions'],
      ['medications', 'Current medications'],
      ['emergency_contact', 'Emergency contact'],
    ],
  ],
]
export default function ProfileForm({ user, onClose, onSave }) {
  const ref = useRef(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const p = await api(
        user?.id ? '/users/' + user.id : '/users',
        user?.id ? 'PATCH' : 'POST',
        Object.fromEntries(new FormData(e.target)),
      )
      onSave(p)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      aria-labelledby="form-title"
    >
      <form onSubmit={submit}>
        <div className="modal-head">
          <h2 id="form-title">
            {user?.id ? 'Profile settings' : 'Create a profile'}
          </h2>
          <button
            type="button"
            className="iconbtn"
            disabled={busy}
            aria-label="Close"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        <p>
          Use fictional details for this demo. Full name and age are required.
        </p>
        {groups.map(([title, items]) => (
          <fieldset key={title}>
            <legend>{title}</legend>
            <div className="fields">
              {items.map(([key, label]) => (
                <label key={key}>
                  {label}
                  {['name', 'age'].includes(key) ? ' *' : ''}
                  <input
                    name={key}
                    defaultValue={user?.[key] ?? ''}
                    required={['name', 'age'].includes(key)}
                    type={
                      ['age', 'height', 'weight'].includes(key)
                        ? 'number'
                        : 'text'
                    }
                    min={key === 'age' ? 0 : 0.1}
                    max={key === 'age' ? 125 : 1000}
                    step={key === 'age' ? 1 : 'any'}
                    maxLength={key === 'name' ? 80 : 2000}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <ErrorText>{error}</ErrorText>
        <div className="form-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : user?.id ? 'Save changes' : 'Create profile'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
