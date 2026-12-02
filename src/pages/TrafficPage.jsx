/**
 * Traffic & locations (Platform Admin): where Braify is used from — public website visits,
 * sign-ins, e-sign signers and external API calls, by day, country / region / city, device and
 * organisation. Every filter (range, type, country, region, org, search, page) lives in the URL.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getTrafficSummary, getTrafficEvents, exportTrafficCsv, importTrafficHistory, refreshGeoIp } from '../services/api'
import Breadcrumbs from '../components/ui/Breadcrumbs'
import useUrlState from '../hooks/useUrlState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { useToast } from '../context/ToastContext'
import { fmtDateTime } from '../utils/date'
import {
  TRAFFIC_TYPES, RANGE_PRESETS, DEFAULT_RANGE, todayUtc, addDays, resolveRange, trafficParams, csvFilename,
  fillDays, flagEmoji, countryName, humanize, fmtNum, ipPlace,
} from '../utils/traffic'
import TrafficChart from '../components/traffic/TrafficChart'
import BarList from '../components/traffic/BarList'
import Locations from '../components/traffic/Locations'
import EventsTable from '../components/traffic/EventsTable'
import GeoIpStatus from '../components/traffic/GeoIpStatus'

const CRUMBS = [{ label: 'Dashboard', to: '/' }, { label: 'Traffic & locations' }]
const PAGE_SIZE = 50
const TYPE_TABS = [{ value: '', short: 'All' }, ...TRAFFIC_TYPES]
const POLL_MS = 5000

const unknown = k => k ?? 'Unknown'

export default function TrafficPage() {
  useDocumentTitle('Traffic & locations')
  const toast = useToast()
  // The toast object changes whenever a toast is shown — keep it out of the loaders' deps.
  const toastRef = useRef(toast)
  toastRef.current = toast
  const [q, setQ] = useUrlState({ range: DEFAULT_RANGE, from: '', to: '', type: '', country: '', region: '', org: '', q: '', page: 0 })
  const [search, setSearch] = useState(q.q)
  const [summary, setSummary] = useState(null)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [events, setEvents] = useState(null)
  const [eventsLoading, setEventsLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [geoBusy, setGeoBusy] = useState(false)

  const today = useMemo(() => todayUtc(), [])
  const range = resolveRange(q, today)
  const params = useMemo(() => trafficParams(q, today),
    [q.range, q.from, q.to, q.type, q.country, q.region, q.org, q.q, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const paramsKey = JSON.stringify(params)

  // Debounce the search box into the URL (resets to page 1).
  useEffect(() => {
    if (search.trim() === q.q) return
    const t = setTimeout(() => setQ({ q: search.trim(), page: 0 }), 350)
    return () => clearTimeout(t)
  }, [search]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── loading (stale responses are ignored) ─────────────────────────── */
  const summarySeq = useRef(0)
  const loadSummary = useCallback((quiet = false) => {
    const seq = ++summarySeq.current
    if (!quiet) setSummaryLoading(true)
    return getTrafficSummary(params)
      .then(s => { if (seq === summarySeq.current) setSummary(s) })
      .catch(err => { if (seq === summarySeq.current && !quiet) toastRef.current.error(err.message) })
      .finally(() => { if (seq === summarySeq.current) setSummaryLoading(false) })
  }, [paramsKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadSummary() }, [loadSummary])

  const eventsSeq = useRef(0)
  const loadEvents = useCallback(() => {
    const seq = ++eventsSeq.current
    setEventsLoading(true)
    getTrafficEvents({ ...params, page: q.page, size: PAGE_SIZE })
      .then(d => { if (seq === eventsSeq.current) setEvents(d) })
      .catch(err => { if (seq === eventsSeq.current) { toastRef.current.error(err.message); setEvents({ items: [], total: 0 }) } })
      .finally(() => { if (seq === eventsSeq.current) setEventsLoading(false) })
  }, [paramsKey, q.page]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadEvents() }, [loadEvents])

  // While the history import or a GeoIP download runs in the background, poll the summary;
  // when the import finishes, reload the events too.
  const importRunning = !!summary?.importRunning
  const geoDownloading = !!summary?.geoip?.downloading
  const wasImporting = useRef(false)
  useEffect(() => {
    if (wasImporting.current && !importRunning) {
      loadEvents()
      toastRef.current.success('Past activity imported')
    }
    wasImporting.current = importRunning
    if (!importRunning && !geoDownloading) return
    const t = setInterval(() => loadSummary(true), POLL_MS)
    return () => clearInterval(t)
  }, [importRunning, geoDownloading]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── actions ───────────────────────────────────────────────────────── */
  const setFilter = patch => setQ({ ...patch, page: 0 })
  const setSearchNow = v => { setSearch(v); setFilter({ q: v }) }
  const pickCountry = code => setFilter({ country: code, region: '' })
  const pickRegion = r => setFilter({ country: r.code || q.country, region: r.region })
  const pickCity = r => { setFilter({ country: r.code || q.country, region: r.region || '' }); setSearch(r.city); setQ({ q: r.city }) }
  const pickOrg = id => id && setFilter({ org: id })

  const setPreset = value => setFilter({ range: value, from: '', to: '' })
  const setDate = (which, value) => {
    if (!value) return
    let { from, to } = range
    if (which === 'from') from = value; else to = value
    if (from > to) [from, to] = which === 'from' ? [from, from] : [to, to]
    if (from < addDays(to, -364)) {
      if (which === 'from') to = addDays(from, 364); else from = addDays(to, -364)
      toast.info('The range is limited to one year')
    }
    if (to > today) to = today
    setFilter({ range: 'custom', from, to })
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      const blob = await exportTrafficCsv(params)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = csvFilename(params)
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err.message || 'Export failed. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const importHistory = async () => {
    setImporting(true)
    try {
      const res = await importTrafficHistory()
      if (res?.started === false) toast.info(res.message || 'An import is already running')
      else toast.success(res?.message || 'Importing past sign-ins and signer activity in the background')
      setSummary(s => (s ? { ...s, importRunning: true } : s))
      loadSummary(true)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setImporting(false)
    }
  }

  const downloadGeoIp = async () => {
    setGeoBusy(true)
    try {
      const status = await refreshGeoIp()
      setSummary(s => (s ? { ...s, geoip: status } : s))
      if (status?.lastError && !status.loaded) toast.error(status.lastError)
      else if (status?.loaded) {
        toast.success('Location database updated')
        loadSummary(true)
        loadEvents()
      }
    } catch (err) {
      toast.error(err.message)
    } finally {
      setGeoBusy(false)
    }
  }

  /* ── derived ───────────────────────────────────────────────────────── */
  const s = summary
  const t = s?.totals || {}
  const days = useMemo(() => fillDays(s?.byDay, params.from, params.to), [s?.byDay, params.from, params.to])
  const typeCounts = useMemo(() => Object.fromEntries((s?.byType || []).map(r => [r.key, r.count])), [s?.byType])
  const hasFilters = !!(q.type || q.country || q.region || q.org || q.q)
  const noEventsYet = s && !summaryLoading && !t.events && !hasFilters
  const showWebsite = !q.type || q.type === 'WEBSITE'
  const countryLabel = code => countryName(code, s?.byCountry?.find(c => c.code === code)?.name)
  const orgLabel = id => s?.topOrgs?.find(o => o.key === id)?.name || id

  const chips = [
    q.country && { key: 'country', label: <>{flagEmoji(q.country)} {countryLabel(q.country)}</>, clear: () => setFilter({ country: '', region: '' }) },
    q.region && { key: 'region', label: <>Region: {q.region}</>, clear: () => setFilter({ region: '' }) },
    q.org && { key: 'org', label: <>Org: {orgLabel(q.org)}</>, clear: () => setFilter({ org: '' }) },
    q.q && { key: 'q', label: <>Search: “{q.q}”</>, clear: () => setSearchNow('') },
  ].filter(Boolean)

  const kpis = [
    { label: 'Events', value: t.events },
    { label: 'Unique IPs', value: t.uniqueIps },
    { label: 'Unique visitors', sub: 'website', value: t.uniqueVisitors },
    { label: 'Users signed in', value: t.uniqueUsers },
    { label: 'Countries', value: t.countries },
    { label: 'Organisations', value: t.orgs },
  ]

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <Breadcrumbs items={CRUMBS} />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-ink dark:text-white">Traffic &amp; locations</h1>
          <p className="text-sm text-ink-3 dark:text-gray-400 mt-1">
            Where Braify is used from — website visitors, sign-ins, e-sign signers and API calls
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button type="button" onClick={exportCsv} disabled={exporting} className="btn btn-outline">
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button type="button" onClick={importHistory} disabled={importing || importRunning} className="btn btn-primary"
            title="Import past sign-ins and e-sign signer activity">
            {importRunning ? 'Importing past activity…' : 'Import past activity'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card !p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex gap-1 bg-ink-8 dark:bg-gray-900/60 rounded-xl p-1 w-full sm:w-fit" role="group" aria-label="Date range">
            {RANGE_PRESETS.map(p => {
              const active = q.range === p.value
              return (
                <button key={p.value} type="button" onClick={() => setPreset(p.value)} aria-pressed={active}
                  className={`flex-1 sm:flex-none px-2 sm:px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all
                    ${active ? 'bg-gradient-accent text-white shadow-soft' : 'text-ink-3 dark:text-gray-400 hover:text-ink dark:hover:text-gray-200'}`}>
                  {p.label}
                </button>
              )
            })}
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <input type="date" aria-label="From" value={range.from} max={range.to} onChange={e => setDate('from', e.target.value)}
              className="form-input !py-1.5 !px-2 sm:!px-3 !text-sm min-w-0 flex-1 sm:w-auto sm:flex-none" />
            <span className="hidden sm:inline text-ink-4 text-sm shrink-0">to</span>
            <input type="date" aria-label="To" value={range.to} min={range.from} max={today} onChange={e => setDate('to', e.target.value)}
              className="form-input !py-1.5 !px-2 sm:!px-3 !text-sm min-w-0 flex-1 sm:w-auto sm:flex-none" />
          </div>
          <span className="text-xs text-ink-4 dark:text-gray-500 lg:ml-auto">Dates in UTC</span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex flex-wrap gap-1 bg-ink-8 dark:bg-gray-900/60 rounded-xl p-1 max-w-full sm:w-fit" role="tablist" aria-label="Event type">
            {TYPE_TABS.map(tab => {
              const active = q.type === tab.value
              const n = !q.type && s ? (tab.value ? typeCounts[tab.value] ?? 0 : t.events) : null
              return (
                <button key={tab.value || 'all'} type="button" role="tab" aria-selected={active} onClick={() => setFilter({ type: tab.value })}
                  title={tab.label}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all
                    ${active ? 'bg-gradient-accent text-white shadow-soft' : 'text-ink-3 dark:text-gray-400 hover:text-ink dark:hover:text-gray-200'}`}>
                  {tab.short}
                  {n != null && (
                    <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold leading-5 text-center tabular-nums
                      ${active ? 'bg-white/25 text-white' : 'bg-white dark:bg-gray-700 text-ink-3 dark:text-gray-300'}`}>{fmtNum(n)}</span>
                  )}
                </button>
              )
            })}
          </div>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search traffic"
            placeholder="Search IP, email, city, path, API key…"
            className="form-input !py-2 !text-sm lg:flex-1 lg:max-w-md lg:ml-auto" />
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {chips.map(c => (
              <span key={c.key} className="inline-flex items-center gap-1 max-w-full rounded-full bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-200 pl-3 pr-1 py-0.5 text-xs font-semibold">
                <span className="truncate">{c.label}</span>
                <button type="button" onClick={c.clear} aria-label="Remove filter"
                  className="w-5 h-5 shrink-0 rounded-full flex items-center justify-center hover:bg-brand-100 dark:hover:bg-brand-800/50">×</button>
              </span>
            ))}
            <button type="button" className="text-xs font-semibold text-ink-3 dark:text-gray-400 hover:text-ink dark:hover:text-gray-200 underline-offset-2 hover:underline"
              onClick={() => { setSearch(''); setFilter({ country: '', region: '', org: '', q: '' }) }}>
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className={`grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 ${summaryLoading && s ? 'opacity-60' : ''}`}>
        {kpis.map(k => (
          <div key={k.label} className="card !p-4 min-w-0">
            <p className="text-xs font-medium text-ink-3 dark:text-gray-400 leading-snug">
              {k.label}{k.sub && <span className="text-ink-4 dark:text-gray-500"> ({k.sub})</span>}
            </p>
            {s ? (
              <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-ink dark:text-white">{fmtNum(k.value ?? 0)}</p>
            ) : (
              <div className="skeleton mt-2 h-7 w-16 rounded-md" />
            )}
          </div>
        ))}
      </div>

      {noEventsYet ? (
        <div className="card text-center py-12 px-6">
          <div className="text-4xl mb-3" aria-hidden="true">🌍</div>
          <h2 className="text-lg font-semibold text-ink dark:text-white">No traffic recorded in this period yet</h2>
          <p className="text-sm text-ink-3 dark:text-gray-400 mt-2 max-w-lg mx-auto leading-relaxed">
            Website visits, sign-ins, e-sign signer activity and API calls are recorded from this release onwards.
            You can import past sign-ins and signer actions now, so the history isn&apos;t empty.
          </p>
          <button type="button" onClick={importHistory} disabled={importing || importRunning} className="btn btn-primary mt-5">
            {importRunning ? 'Importing past activity…' : 'Import past activity'}
          </button>
        </div>
      ) : (
        <div className={`space-y-5 ${summaryLoading && s ? 'opacity-60 transition-opacity' : ''}`}>
          {/* Activity over time */}
          <section className="card !p-4 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <h2 className="text-sm font-semibold text-ink dark:text-white">Activity over time</h2>
              <span className="text-xs text-ink-4 dark:text-gray-500">{params.from} → {params.to}</span>
            </div>
            {s ? <TrafficChart days={days} /> : <div className="skeleton h-[180px] rounded-xl" />}
          </section>

          {/* Locations */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-ink dark:text-white">Locations</h2>
            <Locations byCountry={s?.byCountry || []} byRegion={s?.byRegion || []} byCity={s?.byCity || []}
              activeCountry={q.country} onCountry={pickCountry} onRegion={pickRegion} onCity={pickCity} />
          </section>

          {/* Breakdowns */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-ink dark:text-white">Devices &amp; sources</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <BarList title="Device type" rows={s?.byDevice} label={r => humanize(r.key) || 'Unknown'} />
              <BarList title="Browser" rows={s?.byBrowser} label={r => unknown(r.key)} />
              <BarList title="Operating system" rows={s?.byOs} label={r => unknown(r.key)} />
            </div>
            {showWebsite && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <BarList title="Top pages (website)" rows={s?.topPages} label={r => <span className="font-mono text-xs">{r.key ?? 'Unknown'}</span>} />
                <BarList title="Top referrers" rows={s?.topReferrers} label={r => r.key ?? 'Direct / none'} />
                <BarList title="Campaigns (utm_source)" rows={s?.topCampaigns} label={r => r.key ?? 'None'} />
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <BarList title="Top organisations" rows={s?.topOrgs} label={r => r.name || r.key || 'No organisation'}
                sub={r => (r.key && r.name ? r.key : null)} onPick={r => pickOrg(r.key)} empty="No organisation activity in this period" />
              <BarList title="Top IPs" rows={s?.topIps} onPick={r => r.key && setSearchNow(r.key)}
                label={r => <span className="font-mono text-xs">{r.key}</span>}
                sub={r => { const p = ipPlace(r); return `${p.flag} ${p.text}${r.last ? ` · last ${fmtDateTime(r.last)}` : ''}` }} />
            </div>
          </section>

          {/* Recent events */}
          <section>
            <EventsTable data={events} loading={eventsLoading} page={q.page} size={PAGE_SIZE}
              onPage={p => setQ({ page: p })} onIp={ip => setSearchNow(ip)} />
          </section>
        </div>
      )}

      <GeoIpStatus geoip={s?.geoip} busy={geoBusy} onRefresh={downloadGeoIp} />
    </div>
  )
}
