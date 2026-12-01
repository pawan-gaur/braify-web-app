import { barPct, fmtNum } from '../../utils/traffic'

/**
 * A titled card with a ranked list of `{ key, count }` rows and proportional bars.
 * `label(row)` renders the row name, `sub(row)` an optional second line, and `onPick(row)` makes
 * rows clickable (e.g. to set a filter). `limit` caps the rows shown.
 */
export default function BarList({ title, rows = [], label = r => r.key ?? 'Unknown', sub, right, onPick, limit = 10,
  empty = 'No data in this period', className = '', listClassName = '', color = 'bg-brand/15 dark:bg-brand/25' }) {
  const list = (rows || []).slice(0, limit)
  const max = Math.max(0, ...list.map(r => r.count || 0))
  return (
    <div className={`card !p-4 min-w-0 ${className}`}>
      {title && <h3 className="text-sm font-semibold text-ink dark:text-white mb-3">{title}</h3>}
      {list.length === 0 ? (
        <p className="text-sm text-ink-4 dark:text-gray-500 py-4 text-center">{empty}</p>
      ) : (
        <ul className={`space-y-1 ${listClassName}`}>
          {list.map((r, i) => {
            const Row = onPick ? 'button' : 'div'
            return (
              <li key={`${r.key ?? 'null'}-${i}`}>
                <Row {...(onPick ? { type: 'button', onClick: () => onPick(r), title: 'Filter by this' } : {})}
                  className={`relative w-full flex items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm
                    ${onPick ? 'hover:bg-ink-8 dark:hover:bg-gray-700/60 cursor-pointer' : ''}`}>
                  <span className={`absolute inset-y-0.5 left-0 rounded-lg ${color}`} style={{ width: `${barPct(r.count, max)}%` }} aria-hidden="true" />
                  <span className="relative flex-1 min-w-0">
                    <span className="block truncate text-ink-2 dark:text-gray-200">{label(r)}</span>
                    {sub && <span className="block truncate text-xs text-ink-4 dark:text-gray-500">{sub(r)}</span>}
                  </span>
                  <span className="relative shrink-0 tabular-nums font-semibold text-ink dark:text-gray-100">{right ? right(r) : fmtNum(r.count)}</span>
                </Row>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
