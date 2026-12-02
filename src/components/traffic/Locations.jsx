import { barPct, countryName, flagEmoji, fmtNum } from '../../utils/traffic'
import BarList from './BarList'

/**
 * Countries table (flag, events, unique IPs, share bar) plus top regions and top cities.
 * Clicking a country / region / city calls onCountry / onRegion / onCity to set a filter.
 */
export default function Locations({ byCountry = [], byRegion = [], byCity = [], onCountry, onRegion, onCity, activeCountry }) {
  const max = Math.max(0, ...byCountry.map(c => c.count || 0))
  const total = byCountry.reduce((s, c) => s + (c.count || 0), 0)
  const place = r => [r.region, countryName(r.code)].filter(Boolean).join(', ')

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
      <div className="card !p-0 overflow-hidden xl:col-span-3 min-w-0">
        <div className="px-4 pt-4 pb-2 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink dark:text-white">Countries</h3>
          <span className="text-xs text-ink-4 dark:text-gray-500">{byCountry.length} {byCountry.length === 1 ? 'country' : 'countries'}</span>
        </div>
        {byCountry.length === 0 ? (
          <p className="text-sm text-ink-4 dark:text-gray-500 py-8 text-center">No locations in this period</p>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white dark:bg-gray-800">
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-ink-3 dark:text-gray-400 border-b border-ink-7 dark:border-gray-700">
                  <th className="px-4 py-2">Country</th>
                  <th className="px-3 py-2 text-right">Events</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Unique IPs</th>
                  <th className="px-4 py-2 w-[30%] min-w-[90px]">Share</th>
                </tr>
              </thead>
              <tbody>
                {byCountry.map(c => {
                  const clickable = !!c.code && !!onCountry
                  const active = activeCountry && c.code === activeCountry
                  return (
                    <tr key={c.code ?? 'unknown'} onClick={clickable ? () => onCountry(c.code) : undefined}
                      className={`border-b border-ink-8 dark:border-gray-700/60 last:border-0
                        ${clickable ? 'cursor-pointer hover:bg-ink-8 dark:hover:bg-gray-700/40' : ''} ${active ? 'bg-brand-50 dark:bg-brand-900/20' : ''}`}>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="text-lg leading-none" aria-hidden="true">{flagEmoji(c.code)}</span>
                          {clickable ? (
                            <button type="button" className="truncate text-ink-2 dark:text-gray-200 hover:text-brand text-left"
                              onClick={e => { e.stopPropagation(); onCountry(c.code) }}>{countryName(c.code, c.name)}</button>
                          ) : <span className="truncate text-ink-3 dark:text-gray-400">{countryName(c.code, c.name)}</span>}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold text-ink dark:text-gray-100">{fmtNum(c.count)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-ink-3 dark:text-gray-300">{fmtNum(c.uniqueIps)}</td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2">
                          <span className="flex-1 h-2 rounded-full bg-ink-8 dark:bg-gray-700 overflow-hidden">
                            <span className="block h-full rounded-full bg-gradient-accent" style={{ width: `${barPct(c.count, max)}%` }} />
                          </span>
                          <span className="w-9 text-right text-xs tabular-nums text-ink-4 dark:text-gray-500">
                            {total ? `${Math.round((c.count / total) * 100)}%` : ''}
                          </span>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="xl:col-span-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4 min-w-0">
        <BarList title="Regions" rows={byRegion} limit={25} color="bg-accent/15 dark:bg-accent/25" listClassName="max-h-[300px] overflow-y-auto"
          label={r => <><span aria-hidden="true">{flagEmoji(r.code)} </span>{r.region || 'Unknown region'}</>}
          sub={r => countryName(r.code)}
          onPick={onRegion ? r => r.region && r.code && onRegion(r) : undefined} />
        <BarList title="Cities (top 25)" rows={byCity} limit={25} color="bg-accent/15 dark:bg-accent/25" listClassName="max-h-[300px] overflow-y-auto"
          label={r => <><span aria-hidden="true">{flagEmoji(r.code)} </span>{r.city || 'Unknown city'}</>}
          sub={place}
          onPick={onCity ? r => r.city && onCity(r) : undefined} />
      </div>
    </div>
  )
}
