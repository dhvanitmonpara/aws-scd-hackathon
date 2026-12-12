import { useState } from 'react'
import { Icon, ErrorText } from './ui'
import { api } from './api'
export function Radius({ value, change, disabled }) {
  return (
    <label className="radius">
      Search radius
      <select
        value={value}
        onChange={(e) => change(Number(e.target.value))}
        disabled={disabled}
      >
        {[1, 2, 5, 10, 20].map((r) => (
          <option key={r} value={r}>
            {r} km
          </option>
        ))}
      </select>
    </label>
  )
}
export function ClinicOffer({ url, radius, change, busy, setBusy, onResult }) {
  const [manual, setManual] = useState(false),
    [error, setError] = useState(''),
    [status, setStatus] = useState('')
  async function search(coords) {
    setError('')
    setBusy(true)
    try {
      const source = coords ? 'manual' : 'device'
      if (!coords) {
        setStatus('Waiting for device location…')
        if (!navigator.geolocation) {
          setManual(true)
          throw Error('Location is unavailable. Enter coordinates to search.')
        }
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(
            resolve,
            () => {
              setManual(true)
              reject(
                Error(
                  'Location unavailable. Enter coordinates below or try device location again.',
                ),
              )
            },
            { maximumAge: 0, timeout: 12000 },
          ),
        )
        coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }
      }
      setStatus('Searching nearby facilities…')
      onResult(
        await api(url + '/clinics', 'POST', {
          ...coords,
          source,
          consent: true,
        }),
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
      setStatus('')
    }
  }
  return (
    <section className="offer">
      <strong>
        <Icon name="pin" /> Find nearby care
      </strong>
      <p>
        Share a location once with OpenStreetMap to find clinics, doctors, and
        hospitals.
      </p>
      <Radius value={radius} change={change} disabled={busy} />
      <div className="actions">
        <button disabled={busy} onClick={() => search()}>
          <Icon name="pin" size={15} />
          Use device location
        </button>
        <button disabled={busy} onClick={() => setManual(!manual)}>
          Enter coordinates
        </button>
      </div>
      {manual && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.target)
            search({
              latitude: Number(f.get('lat')),
              longitude: Number(f.get('lon')),
            })
          }}
        >
          <div className="fields">
            {[
              ['lat', 'Latitude', 90],
              ['lon', 'Longitude', 180],
            ].map(([name, label, max]) => (
              <label key={name}>
                {label}
                <input
                  type="number"
                  step="any"
                  min={-max}
                  max={max}
                  required
                  name={name}
                />
              </label>
            ))}
          </div>
          <button className="primary" disabled={busy}>
            Search this location
          </button>
        </form>
      )}
      <small role="status">
        {status || 'Location requested only when you search.'}
      </small>
      <ErrorText>{error}</ErrorText>
    </section>
  )
}
export function ClinicResults({ extra }) {
  return (
    <section className="results">
      <strong>Nearby healthcare facilities</strong>
      <p>
        {extra.clinics.length} facilities within {extra.radius} km · Nearest
        first
      </p>
      {extra.clinics.map((c) => (
        <article key={c.id}>
          <b>{c.name}</b>
          <span>{c.distance.toFixed(2)} km</span>
          {c.address && <p>{c.address}</p>}
          <small>
            {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
          </small>
          <div className="actions">
            <a
              href={
                'https://www.openstreetmap.org/directions?to=' +
                c.latitude +
                '%2C' +
                c.longitude
              }
              target="_blank"
              rel="noreferrer"
            >
              Directions ↗
            </a>
            {c.phone && (
              <a href={'tel:' + c.phone.split(';')[0].replace(/[^+\d]/g, '')}>
                {c.phone}
              </a>
            )}
            {c.website && (
              <a href={c.website} target="_blank" rel="noreferrer">
                Website ↗
              </a>
            )}
          </div>
        </article>
      ))}
      <small>
        Listings from ©{' '}
        <a href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>
        . Opening hours, accuracy and suitability are unverified.
      </small>
    </section>
  )
}
