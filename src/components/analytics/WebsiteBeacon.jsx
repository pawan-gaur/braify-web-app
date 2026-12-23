import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { API_BASE } from '../../services/api'

/**
 * Public-website page views for the Platform Admin "Traffic & locations" report. Sends one tiny
 * beacon per page (path, referrer, UTM tags and a random visitor id kept in localStorage — no
 * cookies). Only marketing pages are counted: signing links, password resets and other token URLs
 * never are, and query strings are stripped. Visitors with Do Not Track / Global Privacy Control on
 * are not counted. Mounted only for signed-out visitors (App.jsx).
 */
const TRACKED = [/^\/$/, /^\/get-started$/, /^\/contact-sales$/, /^\/features\/[\w-]+$/, /^\/trust$/, /^\/security$/,
  /^\/privacy$/, /^\/terms$/, /^\/refunds$/, /^\/shipping$/, /^\/login$/]

export function isTrackedPath(path) {
  return TRACKED.some(re => re.test(path))
}

export function optedOut(nav = typeof navigator !== 'undefined' ? navigator : {}) {
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1' || (typeof window !== 'undefined' && window.doNotTrack === '1')
}

function visitorId() {
  try {
    let id = window.localStorage.getItem('braify-vid')
    if (!id) {
      id = (window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`)
      window.localStorage.setItem('braify-vid', id)
    }
    return id
  } catch {
    return null
  }
}

export default function WebsiteBeacon() {
  const { pathname, search } = useLocation()

  useEffect(() => {
    if (!isTrackedPath(pathname) || optedOut()) return
    const params = new URLSearchParams(search)
    const body = JSON.stringify({
      path: pathname,
      referrer: document.referrer || null,
      visitorId: visitorId(),
      utmSource: params.get('utm_source') || params.get('ref'),
      utmMedium: params.get('utm_medium'),
      utmCampaign: params.get('utm_campaign'),
    })
    const url = `${API_BASE}/public/analytics/visit`
    try {
      const blob = new Blob([body], { type: 'application/json' })
      if (navigator.sendBeacon && navigator.sendBeacon(url, blob)) return
    } catch { /* fall back to fetch */ }
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  }, [pathname, search])

  return null
}
