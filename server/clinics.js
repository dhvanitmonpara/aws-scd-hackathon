import { problem } from './db.js'
export const radii = [1, 2, 5, 10, 20]
function distance(lat, lon, y, x) {
  const rad = Math.PI / 180
  const a =
    Math.sin(((y - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(y * rad) *
      Math.sin(((x - lon) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)))
}
export async function find_nearby_clinics(latitude, longitude, radius) {
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !radii.includes(radius)
  )
    throw problem(400, 'Check the coordinates and search radius.')
  const area =
    '(around:' + radius * 1000 + ',' + latitude + ',' + longitude + ')'
  const query =
    '[out:json][timeout:20];(nwr["amenity"~"^(clinic|doctors|hospital)$"]' +
    area +
    ';nwr["healthcare"~"^(clinic|doctor|hospital)$"]' +
    area +
    ';);out center;'
  try {
    const endpoint =
      process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter'
    const res = await fetch(endpoint, {
      method: 'POST',
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(25000),
    })
    if (res.status === 429)
      throw problem(429, 'OpenStreetMap is busy. Please try again shortly.')
    if (res.status === 403)
      throw problem(
        503,
        'The clinic data provider denied access. Contact the demo operator.',
      )
    if (!res.ok) throw Error()
    const data = await res.json()
    if (/banned|access denied/i.test(data.error || '')) {
      throw problem(
        503,
        'The clinic data provider has denied this server access. The demo operator must configure an authorized Overpass endpoint.',
      )
    }
    if (data.remark || !Array.isArray(data.elements)) throw Error()
    return data.elements
      .flatMap((e) => {
        const t = e.tags || {},
          lat = e.lat ?? e.center?.lat,
          lon = e.lon ?? e.center?.lon
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return []
        const km = distance(latitude, longitude, lat, lon)
        if (km > radius) return []
        const website = t.website || t['contact:website'] || ''
        return [
          {
            id: e.type + '/' + e.id,
            name: t.name || 'Unnamed healthcare facility',
            latitude: lat,
            longitude: lon,
            distance: km,
            address:
              t['addr:full'] ||
              [
                t['addr:housenumber'],
                t['addr:street'],
                t['addr:city'],
                t['addr:postcode'],
              ]
                .filter(Boolean)
                .join(' '),
            phone:
              t.phone ||
              t['contact:phone'] ||
              t.mobile ||
              t['contact:mobile'] ||
              null,
            website: /^https?:\/\//i.test(website) ? website : null,
          },
        ]
      })
      .sort((a, b) => a.distance - b.distance)
  } catch (e) {
    throw e.status
      ? e
      : problem(
          503,
          'Clinic search is temporarily unavailable. Please try again.',
        )
  }
}
