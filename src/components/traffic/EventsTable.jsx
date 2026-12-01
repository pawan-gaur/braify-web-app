import { Fragment, useState } from 'react'
import { fmtDateTime } from '../../utils/date'
import {
  actionLabel, deviceText, flagEmoji, fmtNum, locationText, osmUrl, typeInfo, whoText,
} from '../../utils/traffic'

const COLS = 8

/** Recent events, newest first. A row click expands the full details. */
export default function EventsTable({ data, loading, page, size, onPage, onIp }) {
  const [open, setOpen] = useState(null)
  const items = data?.items || []
  const total = data?.total || 0
  const pages = Math.max(1, Math.ceil(total / size))

  return (
    <div className="card !p-0 overflow-hidden min-w-0">
      <div className="px-4 pt-4 pb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink dark:text-white">Recent events</h3>
        <span className="text-xs text-ink-4 dark:text-gray-500">{fmtNum(total)} total</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-ink-3 dark:text-gray-400 border-b border-ink-7 dark:border-gray-700">
              <th className="px-4 py-2.5">Time</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Action</th>
              <th className="px-3 py-2.5">IP</th>
              <th className="px-3 py-2.5">Location</th>
              <th className="px-3 py-2.5">Device</th>
              <th className="px-3 py-2.5">Who</th>
              <th className="px-4 py-2.5">Page / document</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr><td colSpan={COLS} className="px-4 py-14 text-center">
                <div className="inline-block w-7 h-7 border-4 border-brand border-t-transparent rounded-full animate-spin" />
              </td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={COLS} className="px-4 py-12 text-center text-ink-4 dark:text-gray-500">No events match these filters.</td></tr>
            ) : items.map(item => {
              const e = item.event || {}
              const t = typeInfo(e.type)
              const isOpen = open === e.id
              const target = e.type === 'ESIGN' ? (e.documentId ? `Doc ${e.documentId}` : null) : (e.path || e.documentId)
              return (
                <Fragment key={e.id}>
                  <tr onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen}
                    className={`border-b border-ink-8 dark:border-gray-700/60 cursor-pointer align-top ${loading ? 'opacity-60' : ''}
                      ${isOpen ? 'bg-ink-8 dark:bg-gray-700/40' : 'hover:bg-ink-8/70 dark:hover:bg-gray-700/30'}`}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-ink-3 dark:text-gray-300">{fmtDateTime(e.at)}</td>
                    <td className="px-3 py-2.5"><span className={`badge ${t.badge} whitespace-nowrap`}>{t.short}</span></td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-2 dark:text-gray-200">{actionLabel(e.action)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-xs">
                      {e.ip ? (
                        <button type="button" className="text-brand dark:text-brand-300 hover:underline" title="Show events from this IP"
                          onClick={ev => { ev.stopPropagation(); onIp?.(e.ip) }}>{e.ip}</button>
                      ) : '—'}
                    </td>
                    <td className="px-3 py-2.5 max-w-[240px]">
                      <span className="flex items-center gap-1.5 min-w-0" title={locationText(e)}>
                        <span aria-hidden="true">{flagEmoji(e.countryCode)}</span>
                        <span className="truncate text-ink-2 dark:text-gray-200">{locationText(e)}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-3 dark:text-gray-300">{deviceText(e)}</td>
                    <td className="px-3 py-2.5 max-w-[220px]">
                      <span className="block truncate text-ink-2 dark:text-gray-200" title={whoText(item)}>{whoText(item)}</span>
                      {item.orgName && whoText(item) !== item.orgName && (
                        <span className="block truncate text-xs text-ink-4 dark:text-gray-500">{item.orgName}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 max-w-[240px]">
                      <span className="block truncate font-mono text-xs text-ink-3 dark:text-gray-400" title={target || ''}>{target || '—'}</span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-ink-7 dark:border-gray-700 bg-ink-8/60 dark:bg-gray-900/40">
                      <td colSpan={COLS} className="px-4 py-3">
                        <EventDetail e={e} orgName={item.orgName} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      {total > size && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-ink-7 dark:border-gray-700 text-sm text-ink-3 dark:text-gray-400">
          <span>Page {page + 1} of {fmtNum(pages)}</span>
          <div className="flex items-center gap-1">
            <button type="button" className="btn btn-outline btn-sm" disabled={page <= 0} onClick={() => onPage(page - 1)}>Prev</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  )
}

function EventDetail({ e, orgName }) {
  const map = osmUrl(e.latitude, e.longitude)
  const utm = [e.utmSource && `source: ${e.utmSource}`, e.utmMedium && `medium: ${e.utmMedium}`, e.utmCampaign && `campaign: ${e.utmCampaign}`]
    .filter(Boolean).join(' · ')
  const rows = [
    ['User agent', e.userAgent],
    ['Location', <span key="loc">{flagEmoji(e.countryCode)} {locationText(e)}{e.countryCode && e.countryCode !== '--' ? ` (${e.countryCode})` : ''}</span>],
    ['Coordinates', map ? <a key="map" href={map} target="_blank" rel="noopener noreferrer" className="text-brand dark:text-brand-300 hover:underline"
      onClick={ev => ev.stopPropagation()}>{e.latitude}, {e.longitude} ↗</a> : null],
    ['Page / path', e.path],
    ['Referrer', e.referrer || (e.type === 'WEBSITE' ? 'Direct / none' : null)],
    ['UTM', utm],
    ['User', [e.email, e.role && `(${e.role})`].filter(Boolean).join(' ') || null],
    ['Organisation', orgName ? `${orgName}${e.orgId ? ` · ${e.orgId}` : ''}` : e.orgId],
    ['User ID', e.userId],
    ['API key', e.apiKeyPrefix && `${e.apiKeyPrefix}…`],
    ['Document ID', e.documentId],
    ['Visitor ID', e.visitorId],
    ['Event ID', e.id],
  ].filter(([, v]) => v != null && v !== '')
  return (
    <dl className="grid grid-cols-1 md:grid-cols-[140px_1fr] gap-x-4 gap-y-1.5 text-xs">
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="font-semibold text-ink-3 dark:text-gray-400">{k}</dt>
          <dd className="text-ink-2 dark:text-gray-200 break-all min-w-0">{v}</dd>
        </Fragment>
      ))}
    </dl>
  )
}
