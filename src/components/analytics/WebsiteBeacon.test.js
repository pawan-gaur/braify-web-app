import { describe, it, expect } from 'vitest'
import { isTrackedPath, optedOut } from './WebsiteBeacon'

describe('website beacon', () => {
  it('counts marketing pages only — never token or app URLs', () => {
    for (const p of ['/', '/get-started', '/contact-sales', '/features/esign', '/privacy', '/login']) expect(isTrackedPath(p)).toBe(true)
    for (const p of ['/sign/abc.def', '/esign/view/tok', '/reset-password', '/accept-invite', '/s/x1', '/dashboard', '/verify/1'])
      expect(isTrackedPath(p)).toBe(false)
  })
  it('respects Do Not Track and Global Privacy Control', () => {
    expect(optedOut({ globalPrivacyControl: true })).toBe(true)
    expect(optedOut({ doNotTrack: '1' })).toBe(true)
    expect(optedOut({ doNotTrack: 'unspecified' })).toBe(false)
  })
})
