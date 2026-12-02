import { PRICE_LIST, PAY_AS_YOU_GO, fmtUsd } from '../../utils/plans'

const COLUMNS = [
  { key: 'team', label: 'Team' },
  { key: 'business', label: 'Business' },
  { key: 'payg', label: 'Pay as you go' },
]

/** "$0.50 each" / "$1 per 1,000" / "from $0.08 each". */
function fmtPrice(row, value) {
  if (row.unit.endsWith(', from')) return `from ${fmtUsd(value)} ${row.unit.replace(', from', '')}`
  return `${fmtUsd(value)} ${row.unit}`
}

/** Extra-usage price list (Team / Business / Pay as you go). Scrolls inside its own box on phones. */
export default function PriceList() {
  return (
    <div className="rounded-[22px] bg-white border border-black/[0.07] p-6 sm:p-7 min-w-0">
      <h3 id="price-list-title" className="text-[18px] font-bold text-[#0C2530]">Extra usage — never blocked on Team and Business</h3>
      <p className="mt-1.5 text-[13.5px] text-[#587079] leading-relaxed">
        Go past your monthly allowance and keep working. Anything above it is billed at these prices.
      </p>

      <div className="mt-5 -mx-2 overflow-x-auto" role="region" aria-labelledby="price-list-title" tabIndex={0}>
        <table className="w-full min-w-[520px] text-left border-collapse">
          <thead>
            <tr className="lp-mono text-[10.5px] tracking-[0.12em] uppercase text-[#7F979F]">
              <th scope="col" className="font-normal px-2 pb-3">Item</th>
              {COLUMNS.map(c => (
                <th key={c.key} scope="col" className={`font-normal px-2 pb-3 ${c.key === 'team' ? 'text-brand' : ''}`}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PRICE_LIST.map(row => (
              <tr key={row.metric} className="border-t border-black/[0.06] align-top">
                <th scope="row" className="px-2 py-3 text-[13.5px] font-semibold text-[#0C2530]">
                  {row.label}
                  {row.note && <span className="block text-[11.5px] font-normal text-[#7F979F]">{row.note}</span>}
                </th>
                {COLUMNS.map(c => (
                  <td key={c.key} className={`px-2 py-3 text-[13px] whitespace-nowrap ${c.key === 'team' ? 'text-[#0C2530] font-semibold' : 'text-[#33505A]'}`}>
                    {fmtPrice(row, row[c.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 space-y-1.5 text-[12px] text-[#587079] leading-relaxed">
        <li>Extra usage stops at 5× your plan’s allowance as a safety cap — ask us to raise it.</li>
        <li>Pay as you go: no monthly fee, {PAY_AS_YOU_GO.users} users included, {fmtUsd(PAY_AS_YOU_GO.minimumMonthly)} minimum a month.</li>
        <li>Volume rates for very high e-sign and PDF volumes on Business and Enterprise — talk to us.</li>
      </ul>
    </div>
  )
}
