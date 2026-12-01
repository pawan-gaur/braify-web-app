import { useCallback, useEffect, useState } from 'react'
import {
  getOrgEmailDomain, addOrgEmailDomain, updateOrgEmailDomain, verifyOrgEmailDomain, refreshOrgEmailDomain,
  testOrgEmailDomain, removeOrgEmailDomain,
} from '../../services/api'
import { useToast } from '../../context/ToastContext'
import { fmtDateTime } from '../../utils/date'

const STATUS = {
  NOT_STARTED:       { label: 'Waiting for DNS',    cls: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200' },
  PENDING:           { label: 'Checking DNS',       cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  VERIFIED:          { label: 'Verified',           cls: 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300' },
  FAILED:            { label: 'Failed',             cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  TEMPORARY_FAILURE: { label: 'Problem — rechecking', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
}
const REGIONS = [
  { value: 'us-east-1', label: 'North America (us-east-1)' },
  { value: 'eu-west-1', label: 'Europe (eu-west-1)' },
  { value: 'sa-east-1', label: 'South America (sa-east-1)' },
  { value: 'ap-northeast-1', label: 'Asia Pacific (ap-northeast-1)' },
]

/**
 * Send an organisation's emails from its own domain through the platform's Resend account:
 * add the domain → publish the DNS records → verify. Until verified (or if it stops working)
 * emails go out from the Braify sender.
 */
export default function SendingDomainPanel({ orgId }) {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState('')
  const [form, setForm] = useState({ domain: '', fromEmail: '', fromName: '', replyTo: '', region: 'us-east-1' })
  const [sender, setSender] = useState(null)
  const [testTo, setTestTo] = useState('')

  const load = useCallback(() => {
    if (!orgId) return
    getOrgEmailDomain(orgId).then(setData).catch(err => toast.error(err.message))
  }, [orgId, toast])
  useEffect(() => { load() }, [load])

  const run = async (key, fn, ok) => {
    setBusy(key)
    try {
      const r = await fn()
      if (ok) toast.success(typeof ok === 'function' ? ok(r) : ok)
      load()
      return r
    } catch (err) {
      toast.error(err.message)
      return null
    } finally {
      setBusy('')
    }
  }

  if (!data) return <div className="py-6 text-center"><div className="inline-block w-6 h-6 border-4 border-accent border-t-transparent rounded-full animate-spin" /></div>
  const d = data.domain
  const st = d ? (STATUS[d.status] || STATUS.NOT_STARTED) : null
  const copy = v => navigator.clipboard?.writeText(v).then(() => toast.success('Copied.')).catch(() => {})

  if (!d) {
    const domainHint = form.domain.trim().toLowerCase() || 'mail.yourcompany.com'
    return (
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); run('add', () => addOrgEmailDomain(orgId, form), 'Domain added — now publish the DNS records below.') }}>
        <p className="text-xs text-ink-3">
          Emails currently go out from <b>{data.platformSender || 'the Braify sender'}</b> with your organisation's name.
          Add your own domain to send from an address like <b>noreply@{domainHint}</b>.
          A subdomain (e.g. <i>mail.yourcompany.com</i>) is recommended so your everyday mail's reputation stays separate.
        </p>
        {!data.platformResendAvailable && (
          <p className="text-xs text-amber-700 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-300 rounded-lg p-2.5">
            The platform doesn't send through Resend, so domains can't be added. Ask the Platform Admin.
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="form-label" htmlFor="sd-domain">Domain *</label>
            <input id="sd-domain" className="form-input" required placeholder="mail.yourcompany.com" value={form.domain}
              onChange={e => setForm(f => ({ ...f, domain: e.target.value }))} /></div>
          <div><label className="form-label" htmlFor="sd-from">Send from *</label>
            <input id="sd-from" className="form-input" required placeholder={`noreply@${domainHint}`} value={form.fromEmail}
              onChange={e => setForm(f => ({ ...f, fromEmail: e.target.value }))} /></div>
          <div><label className="form-label" htmlFor="sd-name">Sender name</label>
            <input id="sd-name" className="form-input" maxLength={100} placeholder="Your organisation" value={form.fromName}
              onChange={e => setForm(f => ({ ...f, fromName: e.target.value }))} /></div>
          <div><label className="form-label" htmlFor="sd-reply">Reply-to</label>
            <input id="sd-reply" type="email" className="form-input" placeholder="support@yourcompany.com" value={form.replyTo}
              onChange={e => setForm(f => ({ ...f, replyTo: e.target.value }))} /></div>
          <div><label className="form-label" htmlFor="sd-region">Sending region</label>
            <select id="sd-region" className="form-select" value={form.region} onChange={e => setForm(f => ({ ...f, region: e.target.value }))}>
              {REGIONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select></div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn btn-primary" disabled={busy === 'add' || !data.platformResendAvailable}>
            {busy === 'add' ? 'Adding…' : 'Add domain'}</button>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink dark:text-white">{d.domain}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${st.cls}`}>{st.label}</span>
          </div>
          <p className="text-xs text-ink-3 mt-1">
            {data.inUse
              ? <>Emails go out from <b>{d.fromName ? `${d.fromName} <${d.fromEmail}>` : d.fromEmail}</b>.</>
              : data.ownProviderOverrides
                ? <>Your own email provider (below) is used instead of this domain.</>
                : !d.enabled
                  ? <>Turned off — emails go out from {data.platformSender || 'the Braify sender'}.</>
                  : <>Not verified yet — emails go out from {data.platformSender || 'the Braify sender'} until it is.</>}
          </p>
          {d.lastError && <p className="text-xs text-rose-600 mt-1">{d.lastError}</p>}
          {d.lastCheckedAt && <p className="text-[11px] text-ink-4 mt-0.5">Last checked {fmtDateTime(d.lastCheckedAt)}{d.verifiedAt ? ` · verified ${fmtDateTime(d.verifiedAt)}` : ''}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {d.status !== 'VERIFIED' && (
            <button className="btn btn-primary btn-sm" disabled={!!busy}
              onClick={() => run('verify', () => verifyOrgEmailDomain(orgId), r => r.status === 'VERIFIED' ? 'Verified!' : 'Checking — DNS changes can take a while; we keep checking for 72 hours.')}>
              {busy === 'verify' ? 'Checking…' : 'Verify DNS'}</button>
          )}
          <button className="btn btn-secondary btn-sm" disabled={!!busy} onClick={() => run('refresh', () => refreshOrgEmailDomain(orgId))}>Refresh</button>
          <button className="btn btn-secondary btn-sm text-rose-600" disabled={!!busy}
            onClick={() => window.confirm(`Remove ${d.domain}? Emails will go out from the Braify sender again.`) && run('remove', () => removeOrgEmailDomain(orgId), 'Domain removed.')}>
            Remove</button>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-4 mb-2">DNS records to add at your DNS provider</h3>
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500 bg-gray-50 dark:bg-gray-900/40">
                <th className="px-3 py-2">Purpose</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Name / host</th>
                <th className="px-3 py-2">Value</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {(d.records || []).map((r, i) => (
                <tr key={i} className="border-t border-gray-100 dark:border-gray-700 align-top">
                  <td className="px-3 py-2 font-semibold">{r.record}</td>
                  <td className="px-3 py-2 font-mono">{r.type}</td>
                  <td className="px-3 py-2 font-mono break-all">{r.name}
                    <button type="button" className="ml-1 text-brand hover:underline" onClick={() => copy(r.name)}>copy</button></td>
                  <td className="px-3 py-2 font-mono break-all max-w-[22rem]">{r.value}
                    <button type="button" className="ml-1 text-brand hover:underline" onClick={() => copy(r.value)}>copy</button></td>
                  <td className="px-3 py-2">{r.priority ?? ''}</td>
                  <td className="px-3 py-2">{r.status === 'verified'
                    ? <span className="text-green-600 font-semibold">OK</span>
                    : <span className="text-ink-4">{r.status || '—'}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-ink-4 mt-1">
          Some DNS providers add the domain automatically — if so, enter only the part before your domain in "Name".
          After adding the records, click <b>Verify DNS</b>. We re-check every 15 minutes for 72 hours and notify you when it's verified.
        </p>
      </div>

      <div className="border-t border-gray-100 dark:border-gray-700 pt-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-4">Sender</h3>
          {!sender && <button className="text-xs font-semibold text-brand hover:underline"
            onClick={() => setSender({ fromEmail: d.fromEmail, fromName: d.fromName || '', replyTo: d.replyTo || '', enabled: d.enabled })}>Edit</button>}
        </div>
        {!sender ? (
          <p className="text-sm text-ink-2 dark:text-gray-300">
            {d.fromName ? `${d.fromName} <${d.fromEmail}>` : d.fromEmail}{d.replyTo ? ` · reply-to ${d.replyTo}` : ''}{!d.enabled ? ' · turned off' : ''}
          </p>
        ) : (
          <form className="space-y-3" onSubmit={async e => { e.preventDefault(); if (await run('sender', () => updateOrgEmailDomain(orgId, sender), 'Sender saved.')) setSender(null) }}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div><label className="form-label" htmlFor="sd-efrom">Send from</label>
                <input id="sd-efrom" className="form-input" required value={sender.fromEmail} onChange={e => setSender(s => ({ ...s, fromEmail: e.target.value }))} /></div>
              <div><label className="form-label" htmlFor="sd-ename">Sender name</label>
                <input id="sd-ename" className="form-input" maxLength={100} value={sender.fromName} onChange={e => setSender(s => ({ ...s, fromName: e.target.value }))} /></div>
              <div><label className="form-label" htmlFor="sd-ereply">Reply-to</label>
                <input id="sd-ereply" type="email" className="form-input" value={sender.replyTo} onChange={e => setSender(s => ({ ...s, replyTo: e.target.value }))} /></div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={sender.enabled} onChange={e => setSender(s => ({ ...s, enabled: e.target.checked }))} />
              Send from this domain (untick to use the Braify sender without removing the domain)
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSender(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy === 'sender'}>{busy === 'sender' ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        )}
      </div>

      {d.status === 'VERIFIED' && (
        <div className="border-t border-gray-100 dark:border-gray-700 pt-4 flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[14rem]"><label className="form-label" htmlFor="sd-test">Send a test email</label>
            <input id="sd-test" type="email" className="form-input" placeholder="you@yourcompany.com" value={testTo} onChange={e => setTestTo(e.target.value)} /></div>
          <button className="btn btn-secondary" disabled={!testTo.trim() || !!busy}
            onClick={async () => { const r = await run('test', () => testOrgEmailDomain(orgId, testTo.trim())); if (r) (r.success ? toast.success : toast.error)(r.message) }}>
            {busy === 'test' ? 'Sending…' : 'Send test'}</button>
        </div>
      )}
    </div>
  )
}
