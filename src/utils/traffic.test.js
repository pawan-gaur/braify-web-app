import { describe, it, expect } from 'vitest'
import {
  flagEmoji, countryName, locationText, deviceText, whoText, actionLabel, typeInfo, osmUrl,
  resolveRange, trafficParams, csvFilename, fillDays, barPct, addDays, humanize, ipPlace,
} from './traffic'

describe('traffic helpers', () => {
  it('builds flag emoji from ISO-2 codes', () => {
    expect(flagEmoji('KE')).toBe('🇰🇪')
    expect(flagEmoji('in')).toBe('🇮🇳')
    expect(flagEmoji('--')).toBe('🏠')
    expect(flagEmoji(null)).toBe('🌐')
    expect(flagEmoji('XYZ')).toBe('🌐')
  })

  it('names countries, local networks and unknowns', () => {
    expect(countryName('--', null)).toBe('Local / private network')
    expect(countryName(null, null)).toBe('Unknown')
    expect(countryName('RW', 'Rwanda')).toBe('Rwanda')
    expect(countryName('KE')).toBe('Kenya')
  })

  it('formats locations and devices', () => {
    expect(locationText({ city: 'Nairobi', region: 'Nairobi County', countryCode: 'KE', country: 'Kenya' }))
      .toBe('Nairobi, Nairobi County, Kenya')
    expect(locationText({ city: 'Kigali', region: 'Kigali', countryCode: 'RW', country: 'Rwanda' })).toBe('Kigali, Rwanda')
    expect(locationText({ countryCode: '--' })).toBe('Local / private network')
    expect(locationText({})).toBe('Unknown')
    expect(deviceText({ deviceType: 'MOBILE', browser: 'Chrome', os: 'Android' })).toBe('Mobile · Chrome · Android')
    expect(deviceText({})).toBe('—')
  })

  it('labels types, actions and who', () => {
    expect(actionLabel('DOCUMENT_SUBMITTED')).toBe('Signed & submitted')
    expect(actionLabel('PAGE_VIEW')).toBe('Page view')
    expect(actionLabel(null)).toBe('—')
    expect(typeInfo('ESIGN').label).toBe('E-sign signers')
    expect(typeInfo('OTHER').badge).toBe('badge-gray')
    expect(humanize('LOGIN_SUCCESS')).toBe('Login success')
    expect(humanize('API_REQUEST')).toBe('API request')
    expect(humanize('MFA_VERIFIED')).toBe('MFA verified')
    expect(whoText({ event: { email: 'a@b.co' } })).toBe('a@b.co')
    expect(whoText({ event: { apiKeyPrefix: 'brfy_ab12' } })).toBe('API key brfy_ab12…')
    expect(whoText({ event: { visitorId: '1234567890abcdef' } })).toBe('Visitor 12345678')
    expect(whoText({ event: {}, orgName: 'Acme' })).toBe('Acme')
  })

  it('links coordinates to OpenStreetMap', () => {
    expect(osmUrl(-1.28, 36.82)).toBe('https://www.openstreetmap.org/?mlat=-1.28&mlon=36.82#map=10/-1.28/36.82')
    expect(osmUrl(null, 36.8)).toBeNull()
  })

  it('resolves date ranges', () => {
    const today = '2026-12-01'
    expect(resolveRange({ range: '7d' }, today)).toEqual({ from: '2026-11-25', to: today })
    expect(resolveRange({}, today)).toEqual({ from: '2026-11-02', to: today })
    expect(resolveRange({ range: '12m' }, today)).toEqual({ from: '2025-12-02', to: today })
    expect(resolveRange({ range: 'custom', from: '2026-10-01', to: '2026-10-31' }, today)).toEqual({ from: '2026-10-01', to: '2026-10-31' })
    expect(resolveRange({ range: 'custom', from: '2026-11-10', to: '2026-11-01' }, today)).toEqual({ from: '2026-11-01', to: '2026-11-10' })
    expect(resolveRange({ range: 'custom', from: '2026-11-20' }, today)).toEqual({ from: '2026-11-20', to: today })
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
  })

  it('builds backend params without empty filters', () => {
    const q = { range: '7d', from: '', to: '', type: 'ESIGN', country: 'KE', region: '', org: 'o1', q: '  10.0.0.1 ' }
    expect(trafficParams(q, '2026-12-01')).toEqual({
      from: '2026-11-25', to: '2026-12-01', type: 'ESIGN', country: 'KE', orgId: 'o1', q: '10.0.0.1',
    })
    expect(trafficParams({ range: '30d', q: '' }, '2026-12-01')).toEqual({ from: '2026-11-02', to: '2026-12-01' })
    expect(csvFilename({ from: '2026-11-02', to: '2026-12-01' })).toBe('braify-traffic-2026-11-02-to-2026-12-01.csv')
  })

  it('fills missing days and sizes bars', () => {
    const days = fillDays([{ key: '2026-11-29', count: 4, uniqueIps: 2 }], '2026-11-28', '2026-11-30')
    expect(days).toEqual([
      { key: '2026-11-28', count: 0, uniqueIps: 0 },
      { key: '2026-11-29', count: 4, uniqueIps: 2 },
      { key: '2026-11-30', count: 0, uniqueIps: 0 },
    ])
    expect(fillDays([], '2026-12-01', '2026-11-01')).toEqual([])
    expect(barPct(5, 10)).toBe(50)
    expect(barPct(1, 1000)).toBe(2)
    expect(barPct(0, 10)).toBe(0)
  })

  it('describes top-IP locations', () => {
    expect(ipPlace({ country: 'KE', city: 'Nairobi' })).toEqual({ flag: '🇰🇪', text: 'Nairobi, Kenya' })
    expect(ipPlace({ country: '--' })).toEqual({ flag: '🏠', text: 'Local / private network' })
    expect(ipPlace({})).toEqual({ flag: '🌐', text: 'Unknown' })
    expect(ipPlace({ country: 'Rwanda', city: 'Kigali' }).text).toBe('Kigali, Rwanda')
  })
})
