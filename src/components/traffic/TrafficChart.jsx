import { useState } from 'react'
import { dayLabel, fmtNum } from '../../utils/traffic'

const EVENTS = '#2F5BF0'
const IPS = '#6D52E8'

/**
 * Daily activity: events as bars, unique IPs as a line. `days` is the filled series
 * ([{ key, count, uniqueIps }], one per day). Hover a day for its numbers.
 */
export default function TrafficChart({ days = [], height = 180 }) {
  const [hover, setHover] = useState(null)
  const n = days.length
  const max = Math.max(1, ...days.map(d => Math.max(d.count, d.uniqueIps)))
  const empty = days.every(d => !d.count)
  const W = 600, H = height, PAD_T = 10
  const colW = W / Math.max(n, 1)
  const x = i => (i + 0.5) * colW
  const y = v => PAD_T + (1 - v / max) * (H - PAD_T)
  const barW = Math.max(1, Math.min(colW * 0.7, 18))
  const line = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.uniqueIps).toFixed(1)}`).join(' ')

  // ~6 evenly spaced axis labels, always including the last day
  const tickEvery = Math.max(1, Math.ceil(n / 6))
  const ticks = days.map((d, i) => i).filter(i => (n - 1 - i) % tickEvery === 0)

  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.floor(((e.clientX - r.left) / r.width) * n)
    setHover(i >= 0 && i < n ? i : null)
  }
  const h = hover != null ? days[hover] : null

  return (
    <div>
      <div className="flex items-center gap-4 mb-2 text-xs text-ink-3 dark:text-gray-400">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: EVENTS }} />Events</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 rounded" style={{ background: IPS }} />Unique IPs</span>
      </div>
      <div className="relative" style={{ height }} onMouseMove={empty ? undefined : onMove} onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map(f => (
          <div key={f} className="absolute inset-x-0 border-t border-dashed border-ink-7 dark:border-gray-700/60"
            style={{ top: PAD_T + f * (H - PAD_T) }} />
        ))}
        {empty ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs text-ink-3 bg-white/80 dark:bg-gray-800/80 dark:text-gray-400 rounded-full px-3 py-1 border border-ink-7 dark:border-gray-700">
              No activity in this period
            </span>
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full" role="img"
            aria-label="Events and unique IPs per day">
            {days.map((d, i) => d.count > 0 && (
              <rect key={d.key} x={x(i) - barW / 2} y={y(d.count)} width={barW} height={H - y(d.count)} rx={Math.min(3, barW / 2)}
                fill={EVENTS} fillOpacity={hover === i ? 0.9 : 0.55} />
            ))}
            <path d={line} fill="none" stroke={IPS} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {hover != null && (
              <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="#A3A0BC" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
        )}
        {h && (
          <div className={`absolute top-1 z-10 whitespace-nowrap rounded-xl bg-ink text-white dark:bg-gray-950 px-2.5 py-1.5 text-xs shadow-lg pointer-events-none
                           ${hover > n / 2 ? '-translate-x-full' : ''}`}
            style={{ left: `${((hover + 0.5) / n) * 100}%` }}>
            <p className="font-semibold mb-0.5">{dayLabel(h.key, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
            <p>Events: <span className="font-semibold tabular-nums">{fmtNum(h.count)}</span></p>
            <p>Unique IPs: <span className="font-semibold tabular-nums">{fmtNum(h.uniqueIps)}</span></p>
          </div>
        )}
      </div>
      <div className="relative h-4 mt-1.5 text-[11px] text-ink-4 dark:text-gray-500 overflow-hidden">
        {ticks.map(i => (
          <span key={days[i].key} className={`absolute whitespace-nowrap ${i === n - 1 ? '-translate-x-full' : i === 0 ? '' : '-translate-x-1/2'}`}
            style={{ left: i === n - 1 ? '100%' : `${((i + 0.5) / n) * 100}%` }}>
            {dayLabel(days[i].key)}
          </span>
        ))}
      </div>
    </div>
  )
}
