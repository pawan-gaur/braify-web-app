import { useId, useState } from 'react'
import { PRICE_LIST, ENTERPRISE, fmtLimit, fmtUsd, recommendPlan } from '../../utils/plans'

const FIELDS = [
  { key: 'users', label: 'Users',                    min: 1, max: 500,    sliderMax: 50,    step: 1,   defaultValue: 5 },
  { key: 'esign', label: 'E-sign documents / month', min: 0, max: 20000,  sliderMax: 1000,  step: 10,  defaultValue: 100 },
  { key: 'pdfs',  label: 'PDFs / month',             min: 0, max: 200000, sliderMax: 10000, step: 100, defaultValue: 300 },
]

/** Whole dollars when exact, otherwise cents: "$59" / "$61.50". */
const fmtMoney = n => `$${n.toLocaleString('en-US', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const toNum = (raw, min, max) => {
  const n = parseInt(raw, 10)
  return Number.isFinite(n) ? clamp(n, min, max) : min
}

/** One-line breakdown of an estimate, mirroring estimateMonthly() in utils/plans.js. */
function breakdown(plan, usage, annual) {
  const parts = [`${plan.name} ${fmtUsd(annual ? plan.yearlyPerMonth : plan.monthly)}`]
  if (!plan.overage) return parts.join('')
  const tier = plan.key === 'BUSINESS' ? 'business' : 'team'
  const price = m => PRICE_LIST.find(p => p.metric === m)[tier]
  const extraUsers = Math.max(0, usage.users - plan.users)
  const extraEsign = Math.max(0, usage.esign - plan.esign)
  const extraPdfs = Math.max(0, usage.pdfs - plan.pdfs)
  if (extraUsers && plan.extraUser) {
    const seat = annual ? plan.extraUser.yearlyPerMonth : plan.extraUser.monthly
    parts.push(`${extraUsers} extra user${extraUsers === 1 ? '' : 's'} × ${fmtUsd(seat)}`)
  }
  if (extraEsign) parts.push(`${fmtLimit(extraEsign)} extra e-sign × ${fmtUsd(price('ESIGN_DOCS'))}`)
  if (extraPdfs) parts.push(`${fmtLimit(extraPdfs)} extra PDFs × ${fmtUsd(price('PDFS'))}`)
  return parts.join(' + ')
}

/** Users + e-sign + PDFs → cheapest self-serve plan and its monthly estimate. */
export default function PriceCalculator({ annual }) {
  const uid = useId()
  const [raw, setRaw] = useState(() => Object.fromEntries(FIELDS.map(f => [f.key, String(f.defaultValue)])))
  const usage = Object.fromEntries(FIELDS.map(f => [f.key, toNum(raw[f.key], f.min, f.max)]))
  const best = recommendPlan(usage, annual)
  const cost = best ? Math.round(best.cost * 100) / 100 : null
  const included = best && usage.users <= best.plan.users && usage.esign <= best.plan.esign && usage.pdfs <= best.plan.pdfs
  const suggestEnterprise = best && cost >= ENTERPRISE.fromMonthly

  return (
    <div className="rounded-[22px] bg-white border border-black/[0.07] p-6 sm:p-7 flex flex-col">
      <h3 className="text-[18px] font-bold text-[#0C2530]">What would I pay?</h3>
      <p className="mt-1.5 text-[13.5px] text-[#587079] leading-relaxed">
        Enter your team size and monthly volume. Prices are {annual ? 'billed annually' : 'billed monthly'} — use the toggle above to switch.
      </p>

      <div className="mt-5 space-y-4">
        {FIELDS.map(f => {
          const id = `${uid}-${f.key}`
          return (
            <div key={f.key}>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={id} className="text-[13px] font-semibold text-[#33505A]">{f.label}</label>
                <input id={id} type="number" inputMode="numeric" min={f.min} max={f.max} value={raw[f.key]}
                  onChange={e => setRaw(r => ({ ...r, [f.key]: e.target.value }))}
                  onBlur={() => setRaw(r => ({ ...r, [f.key]: String(usage[f.key]) }))}
                  className="w-24 rounded-lg border border-black/[0.12] px-2.5 py-1.5 text-right text-[13.5px] text-[#0C2530]
                             focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand" />
              </div>
              <input type="range" aria-label={`${f.label} (slider)`} min={f.min} max={f.sliderMax} step={f.step}
                value={Math.min(usage[f.key], f.sliderMax)}
                onChange={e => setRaw(r => ({ ...r, [f.key]: e.target.value }))}
                className="mt-2 w-full accent-brand" />
            </div>
          )
        })}
      </div>

      <div aria-live="polite" aria-atomic="true" className="mt-6 rounded-2xl bg-[#F3FBFC] border border-[#D6F1F4] p-5">
        {best ? (
          <>
            <p className="lp-mono text-[10.5px] tracking-[0.14em] uppercase text-[#587079]">Recommended plan</p>
            <p className="mt-1 flex items-end gap-2 flex-wrap">
              <span className="text-[22px] font-bold text-[#0C2530]">{best.plan.name}</span>
              <span className="text-[22px] font-bold text-brand">≈ {fmtMoney(cost)}</span>
              <span className="text-[13px] text-[#7F979F] mb-0.5">/mo{annual && cost > 0 ? ', billed annually' : ''}</span>
            </p>
            <p className="mt-1.5 text-[12.5px] text-[#587079]">
              {best.plan.monthly === 0
                ? 'Fits the Free allowance — no card needed.'
                : `${breakdown(best.plan, usage, annual)}${included ? ' — all within the plan allowance.' : ''}`}
            </p>
            {suggestEnterprise && (
              <p className="mt-2 text-[12.5px] text-[#33505A]">
                At this volume, Enterprise (from {fmtUsd(ENTERPRISE.fromMonthly)}/mo) with volume rates may cost less — talk to us.
              </p>
            )}
          </>
        ) : (
          <p className="text-[13px] text-[#33505A]">This volume needs a custom plan — talk to us about Enterprise.</p>
        )}
      </div>
      <p className="mt-3 text-[11.5px] text-[#7F979F]">Estimate before tax. Covers the plan, extra users, e-sign and PDFs — not emails, API calls or storage above the allowance, or SMS.</p>
    </div>
  )
}
