/**
 * Pure helpers for the Platform-Admin "Traffic & locations" page: event type / action labels,
 * flags and location text, date-range presets and the query params sent to the backend.
 */

export const TRAFFIC_TYPES = [
  { value: 'WEBSITE', label: 'Website visits', short: 'Website', badge: 'badge-brand' },
  { value: 'SIGN_IN', label: 'Sign-ins',       short: 'Sign-ins', badge: 'badge-success' },
  { value: 'ESIGN',   label: 'E-sign signers', short: 'E-sign',  badge: 'badge-violet' },
  { value: 'API',     label: 'API calls',      short: 'API',     badge: 'badge-warning' },
]

export const RANGE_PRESETS = [
  { value: '7d',  label: '7d',        days: 7 },
  { value: '30d', label: '30d',       days: 30 },
  { value: '90d', label: '90d',       days: 90 },
  { value: '12m', label: '12 months', days: 365 },
]
export const DEFAULT_RANGE = '30d'

const ACTIONS = {
  LINK_OPENED: 'Opened link',
  DOCUMENT_VIEWED: 'Viewed',
  DOCUMENT_SUBMITTED: 'Signed & submitted',
}

export const typeInfo = type => TRAFFIC_TYPES.find(t => t.value === type)
  || { value: type, label: humanize(type) || 'Unknown', short: humanize(type) || 'Unknown', badge: 'badge-gray' }

/** "PAGE_VIEW" → "Page view". */
export function humanize(s) {
  if (!s) return ''
  const t = String(s).replace(/[_-]+/g, ' ').trim().toLowerCase().replace(/\b(api|ip|mfa|sso|utm|pdf)\b/g, w => w.toUpperCase())
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export const actionLabel = action => ACTIONS[action] || humanize(action) || '—'

/** Flag emoji from an ISO-2 code; '--' (local/private network) → 🏠, missing/invalid → 🌐. */
export function flagEmoji(code) {
  if (code === '--') return '🏠'
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '🌐'
  return String.fromCodePoint(...code.toUpperCase().split('').map(c => 0x1F1E6 + c.charCodeAt(0) - 65))
}

let regionNames
/** Display name for a country: '--' → "Local / private network", null → "Unknown". */
export function countryName(code, name) {
  if (code === '--') return 'Local / private network'
  if (!code) return 'Unknown'
  if (name) return name
  try {
    regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' })
    return regionNames.of(code.toUpperCase()) || code
  } catch {
    return code
  }
}

/** "Nairobi, Nairobi County, Kenya" from an event (or "Local / private network" / "Unknown"). */
export function locationText(e) {
  if (!e) return 'Unknown'
  if (e.countryCode === '--') return 'Local / private network'
  const country = e.countryCode || e.country ? countryName(e.countryCode, e.country) : null
  const parts = [e.city, e.region !== e.city ? e.region : null, country].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Unknown'
}

/** "Mobile · Chrome · Android", skipping unknown parts. */
export function deviceText(e) {
  if (!e) return '—'
  const parts = [humanize(e.deviceType), e.browser, e.os].filter(Boolean)
  return parts.length ? parts.join(' · ') : '—'
}

/** Who caused the event: email, API key, website visitor, or the org name. */
export function whoText(item) {
  const e = item?.event || {}
  if (e.email) return e.email
  if (e.apiKeyPrefix) return `API key ${e.apiKeyPrefix}…`
  if (e.visitorId) return `Visitor ${String(e.visitorId).slice(0, 8)}`
  if (item?.orgName) return item.orgName
  return '—'
}

export function osmUrl(lat, lon) {
  if (lat == null || lon == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return null
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=10/${lat}/${lon}`
}

/* ── Dates (UTC calendar days, YYYY-MM-DD) ─────────────────────────────── */

export const isoDay = d => d.toISOString().slice(0, 10)
export const todayUtc = () => isoDay(new Date())

export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return isoDay(d)
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * The effective inclusive range for the URL state `{ range, from, to }`.
 * A preset ('7d' …) counts back from today; 'custom' uses from/to (missing ends fall back to the
 * default range); anything else → last 30 days.
 */
export function resolveRange({ range, from, to } = {}, today = todayUtc()) {
  if (range === 'custom' && (DAY_RE.test(from || '') || DAY_RE.test(to || ''))) {
    const end = DAY_RE.test(to || '') ? to : today
    const start = DAY_RE.test(from || '') ? from : addDays(end, -29)
    return start <= end ? { from: start, to: end } : { from: end, to: start }
  }
  const preset = RANGE_PRESETS.find(p => p.value === range) || RANGE_PRESETS.find(p => p.value === DEFAULT_RANGE)
  return { from: addDays(today, -(preset.days - 1)), to: today }
}

/** Backend query params from the URL state; empty filters are left out. */
export function trafficParams(q, today) {
  const { from, to } = resolveRange(q, today)
  const out = { from, to }
  if (q.type) out.type = q.type
  if (q.org) out.orgId = q.org
  if (q.country) out.country = q.country
  if (q.region) out.region = q.region
  if (q.q?.trim()) out.q = q.q.trim()
  return out
}

export const csvFilename = ({ from, to }) => `braify-traffic-${from}-to-${to}.csv`

/** One entry per day of the range (missing days → 0), so gaps show as gaps. */
export function fillDays(byDay = [], from, to) {
  const map = new Map((byDay || []).map(d => [d.key, d]))
  const out = []
  if (!DAY_RE.test(from || '') || !DAY_RE.test(to || '') || from > to) return out
  for (let d = from, i = 0; d <= to && i < 400; d = addDays(d, 1), i++) {
    const v = map.get(d)
    out.push({ key: d, count: v?.count ?? 0, uniqueIps: v?.uniqueIps ?? 0 })
  }
  return out
}

/** "30 Nov" for a YYYY-MM-DD key (UTC, so it never shifts a day). */
export function dayLabel(key, opts = { day: 'numeric', month: 'short' }) {
  if (!DAY_RE.test(key || '')) return key || ''
  return new Date(`${key}T00:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' })
}

/** Width of a proportional bar, 0–100 (at least 2 for a non-zero value so it stays visible). */
export function barPct(count, max) {
  if (!count || !max) return 0
  return Math.max(2, Math.min(100, Math.round((count / max) * 100)))
}

export const fmtNum = n => (n == null ? '—' : Number(n).toLocaleString())

/** Flag + "City, Country" for a top-IP row, whose `country` may be an ISO-2 code or a name. */
export function ipPlace({ country, city } = {}) {
  const isCode = country === '--' || /^[A-Za-z]{2}$/.test(country || '')
  const name = isCode ? countryName(country) : country
  const text = country === '--' ? 'Local / private network' : [city, name].filter(Boolean).join(', ') || 'Unknown'
  return { flag: isCode ? flagEmoji(country) : '🌐', text }
}
