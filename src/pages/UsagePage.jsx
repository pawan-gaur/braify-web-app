import { useState, useEffect } from 'react'
import { useAuth, ROLES } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getQuotaConfig, getUsageHistory, getAllOrgUsage } from '../services/api'
import useDocumentTitle from '../hooks/useDocumentTitle'
import Breadcrumbs from '../components/ui/Breadcrumbs'
import QuotaProgressBar from '../components/ui/QuotaProgressBar'
import PlanBadge from '../components/ui/PlanBadge'
import { Link } from 'react-router-dom'
import { planLabel } from '../utils/plans'

const CRUMBS = [
  { label: 'Dashboard', to: '/' },
  { label: 'Usage & Quotas' },
]

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

function fmtMonth(year, month) {
  return `${MONTH_LABELS[month - 1]} ${year}`
}

/** Renders a "used / limit" cell; shows ∞ when unlimited (-1). */
function usageCell(cur, lim, unit = '') {
  const c = (cur ?? 0).toLocaleString()
  if (lim === -1 || lim == null) return <span>{c}{unit} <span className="text-ink-5">/ ∞</span></span>
  const over = lim > 0 && cur / lim >= 0.8
  return (
    <span className={over ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
      {c}{unit} <span className="text-ink-5">/ {lim.toLocaleString()}{unit}</span>
    </span>
  )
}

/** Micro bar-chart row for usage history */
function UsageHistoryChart({ history, field, label, color = '#2F5BF0', unit = '' }) {
  if (!history?.length) return null
  const max = Math.max(...history.map(h => h[field] || 0), 1)

  return (
    <div>
      <p className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2">{label}</p>
      <div className="flex items-end gap-1.5 h-20">
        {history.map((h, i) => {
          const val = h[field] || 0
          const pct = Math.round((val / max) * 100)
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
              <div
                className="w-full rounded-t-sm transition-all duration-300 relative"
                style={{ height: `${Math.max(pct, 4)}%`, background: color, opacity: 0.8 }}
                title={`${fmtMonth(h.year, h.month)}: ${val.toLocaleString()}${unit}`}
              >
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1
                                pointer-events-none opacity-0 group-hover:opacity-100
                                bg-gray-900 text-white text-[10px] font-semibold px-2 py-1 rounded-lg
                                whitespace-nowrap z-10 transition-opacity">
                  {val.toLocaleString()}{unit}
                </div>
              </div>
              <span className="text-[9px] text-gray-400 hidden sm:block truncate w-full text-center">
                {MONTH_LABELS[(h.month - 1) % 12]}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function UsagePage() {
  useDocumentTitle('Usage & Quotas')
  const { user } = useAuth()
  const toast    = useToast()

  const isPlatformAdmin = user?.role === ROLES.PLATFORM_ADMIN
  const orgId = user?.organizationId

  const [config,   setConfig]   = useState(null)
  const [history,  setHistory]  = useState([])
  const [orgUsage, setOrgUsage] = useState([])   // PLATFORM_ADMIN: per-org rows
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    if (isPlatformAdmin) {
      getAllOrgUsage()
        .then(setOrgUsage)
        .catch(err => toast.error(err.message || 'Could not load usage data.'))
        .finally(() => setLoading(false))
      return
    }
    if (!orgId) { setLoading(false); return }
    Promise.all([getQuotaConfig(orgId), getUsageHistory(orgId)])
      .then(([cfg, hist]) => {
        setConfig(cfg)
        setHistory([...hist].reverse().slice(0, 6))
      })
      .catch(err => toast.error(err.message || 'Could not load usage data.'))
      .finally(() => setLoading(false))
  }, [isPlatformAdmin, orgId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] gap-3 text-ink-4">
        <div className="w-8 h-8 border-4 border-accent-500 border-t-transparent rounded-full animate-spin"/>
        Loading usage data…
      </div>
    )
  }

  const now = new Date()
  const currentLabel = `${MONTH_LABELS[now.getMonth()]} ${now.getFullYear()}`

  /* ════════════════════════════════════════════════════════════
     PLATFORM_ADMIN — org-wide usage table
     ════════════════════════════════════════════════════════════ */
  if (isPlatformAdmin) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-8">
        <Breadcrumbs items={CRUMBS} />
        <div className="mt-4 mb-8">
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-ink dark:text-white">Usage &amp; Quotas</h1>
          <p className="text-sm text-ink-3 mt-1">
            Current-month consumption across all organisations — {currentLabel}.
          </p>
        </div>

        <div className="card p-0 overflow-hidden">
          {orgUsage.length === 0 ? (
            <div className="text-center text-ink-4 py-12 text-sm">No organisations to show.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-ink-7 dark:border-gray-700 bg-ink-8 dark:bg-gray-800/40">
                    <th className="text-left  py-3 px-4 text-ink-3 font-semibold">Organisation</th>
                    <th className="text-left  py-3 px-3 text-ink-3 font-semibold">Plan</th>
                    <th className="text-right py-3 px-3 text-ink-3 font-semibold">Users</th>
                    <th className="text-right py-3 px-3 text-ink-3 font-semibold">Documents</th>
                    <th className="text-right py-3 px-3 text-ink-3 font-semibold">Storage</th>
                    <th className="text-right py-3 px-3 text-ink-3 font-semibold">API calls</th>
                    <th className="text-right py-3 px-4 text-ink-3 font-semibold"
                        title="Every email sent this month: bulk recipients and CC copies, e-sign emails to each signatory and CC, single and API sends, invites and system mail">Emails</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-7/60 dark:divide-gray-800">
                  {orgUsage.map(o => (
                    <tr key={o.organizationId} className="hover:bg-ink-8/60 dark:hover:bg-gray-700/30">
                      <td className="py-3 px-4">
                        <span className="font-semibold text-ink dark:text-gray-200">{o.organizationName}</span>
                        {!o.active && <span className="ml-2 badge badge-gray text-[10px]">Inactive</span>}
                      </td>
                      <td className="py-3 px-3"><PlanBadge plan={o.plan} size="sm" /></td>
                      <td className="py-3 px-3 text-right text-ink-2 dark:text-gray-300">{usageCell(o.users, o.maxUsers)}</td>
                      <td className="py-3 px-3 text-right text-ink-2 dark:text-gray-300">{usageCell(o.docsThisMonth, o.maxDocsPerMonth)}</td>
                      <td className="py-3 px-3 text-right text-ink-2 dark:text-gray-300">{usageCell(o.storageMb, o.maxStorageMb, ' MB')}</td>
                      <td className="py-3 px-3 text-right text-ink-2 dark:text-gray-300">{usageCell(o.apiCallsThisMonth, o.maxApiCallsPerMonth)}</td>
                      <td className="py-3 px-4 text-right text-ink-2 dark:text-gray-300 font-medium">{(o.emailsThisMonth ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="text-[11px] text-ink-4 mt-3">
          Documents = PDFs generated + e-sign sends. Emails = bulk emails sent this month. “/ ∞” means unlimited.
        </p>
      </div>
    )
  }

  /* ════════════════════════════════════════════════════════════
     ORG_ADMIN — own organisation quotas + history
     ════════════════════════════════════════════════════════════ */
  // Legacy configs / the legacy Pro plan share one documents pool; the new plans have separate PDF and e-sign allowances.
  const sharedPool   = config?.maxEsignPerMonth == null
  const docsCurrent  = sharedPool
    ? (config?.currentDocsThisMonth ?? 0) + (config?.currentEsignThisMonth ?? 0)
    : (config?.currentDocsThisMonth ?? 0)
  const esignCurrent = config?.currentEsignThisMonth ?? 0
  const apiCurrent   = config?.currentApiCallsThisMonth ?? 0
  const emailCurrent = config?.currentEmailsThisMonth ?? 0
  const overage      = !!config?.allowOverage
  const usersLimit   = config?.maxUsers === -1 && config?.includedUsers > 0 ? config.includedUsers : (config?.maxUsers ?? -1)

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <Breadcrumbs items={CRUMBS} />

      <div className="flex items-center justify-between mt-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-ink dark:text-white">Usage &amp; Quotas</h1>
          <p className="text-sm text-ink-3 mt-1">
            Monitor your organisation's resource consumption and current limits.
          </p>
        </div>
        {config?.subscriptionPlan && <PlanBadge plan={config.subscriptionPlan} size="md" />}
      </div>

      {/* ── Current month quotas ── */}
      <div className="card p-6 mb-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200">
            Current Month — {currentLabel}
          </h2>
          {config?.subscriptionPlan && (
            <span className="text-[11px] text-gray-400">
              Plan: <span className="font-semibold text-gray-600 dark:text-gray-300">{planLabel(config.subscriptionPlan)}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <QuotaProgressBar label={usersLimit === config?.includedUsers && config?.maxUsers === -1 ? 'Users (included in plan)' : 'Users'}
            current={config?.currentUsers ?? 0} limit={usersLimit} overage={config?.maxUsers === -1} />
          <QuotaProgressBar label={sharedPool ? 'Documents / month (PDFs + e-sign)' : 'PDFs generated / month'}
            current={docsCurrent} limit={config?.maxDocsPerMonth ?? -1} overage={overage} />
          {!sharedPool && (
            <QuotaProgressBar label="E-sign documents / month"
              current={esignCurrent} limit={config?.maxEsignPerMonth ?? -1} overage={overage} />
          )}
          <QuotaProgressBar label="Storage"
            current={config?.currentStorageMb ?? 0} limit={config?.maxStorageMb ?? -1} unit=" MB" overage={overage} />
          <QuotaProgressBar label="API calls / month"
            current={apiCurrent} limit={config?.maxApiCallsPerMonth ?? -1} overage={overage} />
          <QuotaProgressBar label="Emails sent / month (incl. CC, e-sign & system emails)"
            current={emailCurrent} limit={config?.maxEmailsPerMonth ?? -1} overage />
          {config?.maxSmsPerMonth !== 0 && (
            <QuotaProgressBar label="SMS reminders / month"
              current={config?.currentSmsThisMonth ?? 0} limit={config?.maxSmsPerMonth ?? -1} />
          )}
        </div>

        {/* Upgrade nudge — shown when any limited quota ≥ 80% */}
        {config && [
          { current: config.currentUsers,    limit: config.maxUsers },
          { current: docsCurrent,            limit: config.maxDocsPerMonth },
          { current: esignCurrent,           limit: sharedPool ? -1 : config.maxEsignPerMonth },
          { current: config.currentStorageMb, limit: config.maxStorageMb },
          { current: apiCurrent,             limit: config.maxApiCallsPerMonth },
        ].some(q => q.limit > 0 && q.current / q.limit >= 0.8) && (
          <div className="mt-5 flex items-center gap-3 px-4 py-3 rounded-xl
                          bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700">
            <svg className="w-4 h-4 text-amber-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {overage
                ? <>You're close to or above one or more allowances. Extra usage is billed from the price list (up to {config.overageCapFactor || 5}× the allowance).{' '}</>
                : <>You're approaching one or more limits — at the limit you'll need to upgrade to keep going.{' '}</>}
              <Link to="/settings/billing" className="font-semibold underline">Compare plans</Link>
            </p>
          </div>
        )}
      </div>

      {/* ── Usage history chart ── */}
      {history.length > 0 && (
        <div className="card p-6">
          <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-6">
            Usage History — last {history.length} months
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            <UsageHistoryChart history={history} field="docsGenerated" label="PDFs generated" color="#2F5BF0" />
            <UsageHistoryChart history={history} field="esignSent"     label="E-Sign documents sent" color="#6D52E8" />
            <UsageHistoryChart history={history} field="storageMb"     label="Uploaded (MB)" color="#10b981" unit=" MB" />
            <UsageHistoryChart history={history} field="apiCalls"      label="API calls" color="#f59e0b" />
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  <th className="text-left py-2 px-3 text-gray-500 font-semibold">Month</th>
                  <th className="text-right py-2 px-3 text-gray-500 font-semibold">PDFs</th>
                  <th className="text-right py-2 px-3 text-gray-500 font-semibold">E-Sign</th>
                  <th className="text-right py-2 px-3 text-gray-500 font-semibold">Uploaded (MB)</th>
                  <th className="text-right py-2 px-3 text-gray-500 font-semibold">API Calls</th>
                  <th className="text-right py-2 px-3 text-gray-500 font-semibold">SMS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                {[...history].reverse().map((h, i) => (
                  <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">{fmtMonth(h.year, h.month)}</td>
                    <td className="py-2 px-3 text-right text-gray-600 dark:text-gray-400">{(h.docsGenerated || 0).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right text-gray-600 dark:text-gray-400">{(h.esignSent || 0).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right text-gray-600 dark:text-gray-400">{(h.storageMb || 0).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right text-gray-600 dark:text-gray-400">{(h.apiCalls || 0).toLocaleString()}</td>
                    <td className="py-2 px-3 text-right text-gray-600 dark:text-gray-400">{(h.smsSent || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
