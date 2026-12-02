import { forwardRef, useState } from 'react'
import { Reveal, SectionHead, Check, Icon } from './primitives'
import { BILLING_NOTES, FAQ } from './content'
import PriceList from './PriceList'
import PriceCalculator from './PriceCalculator'
import { PLAN_CATALOG, ENTERPRISE, PAY_AS_YOU_GO, ANNUAL_DISCOUNT, fmtLimit, fmtStorage, fmtUsd } from '../../utils/plans'

const CTA_STYLE = {
  FREE: 'bg-gray-900 text-white hover:bg-gray-800',
  TEAM: 'bg-brand text-white hover:bg-brand-hover',
}
const CTA_OUTLINE = 'bg-white text-gray-900 border border-gray-300 hover:bg-gray-50'

function allowances(plan, annual) {
  const seat = plan.extraUser && (annual ? plan.extraUser.yearlyPerMonth : plan.extraUser.monthly)
  return [
    { label: 'Users', value: fmtLimit(plan.users), extra: seat ? `+${fmtUsd(seat)}/user` : null },
    { label: 'PDFs / mo', value: fmtLimit(plan.pdfs) },
    { label: 'E-sign / mo', value: fmtLimit(plan.esign) },
    { label: 'Emails / mo', value: fmtLimit(plan.emails) },
    { label: 'API calls / mo', value: fmtLimit(plan.apiCalls) },
    { label: 'Storage', value: fmtStorage(plan.storageMb) },
  ]
}

const TEAM = PLAN_CATALOG.find(p => p.key === 'TEAM')

const Pricing = forwardRef(function Pricing({ onNavigate }, ref) {
  const [annual, setAnnual] = useState(false)

  return (
    <section ref={ref} id="pricing" aria-labelledby="pricing-title" className="py-24 md:py-28 scroll-mt-16 bg-gradient-to-b from-[#FBFEFE] to-[#E9FBFC] border-y border-[#D6F1F4]">
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6">
        <SectionHead id="pricing-title" n="06" eyebrow="Simple, transparent pricing" title="Start free." accent="Scale when you need to.">
          Every plan includes PDF, email and e-sign. Try Team free for 14 days — no card needed.
        </SectionHead>

        {/* Annual / monthly toggle */}
        <div className="flex items-center gap-3 mb-8">
          <span className={`text-sm font-semibold ${!annual ? 'text-[#0C2530]' : 'text-[#7F979F]'}`}>Monthly</span>
          <button onClick={() => setAnnual(a => !a)} role="switch" aria-checked={annual} aria-label="Bill annually"
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${annual ? 'bg-brand' : 'bg-black/15'}`}>
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${annual ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
          <span className={`text-sm font-semibold ${annual ? 'text-[#0C2530]' : 'text-[#7F979F]'}`}>
            Annual
            <span className="ml-1.5 lp-mono text-[10px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full">
              Save {Math.round(ANNUAL_DISCOUNT * 100)}%
            </span>
          </span>
        </div>

        {/* Plan cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {PLAN_CATALOG.map((plan, i) => {
            const free = plan.monthly === 0
            const price = annual ? plan.yearlyPerMonth : plan.monthly
            return (
              <Reveal as="article" key={plan.key} delay={i * 90} aria-labelledby={`plan-${plan.key}`}
                className={`relative isolate rounded-[22px] p-6 flex flex-col border bg-white transition-all
                  ${plan.popular
                    ? 'border-transparent lg:-my-3 lg:py-9'
                    : 'border-black/[0.07] hover:shadow-[0_20px_50px_rgba(20,20,40,0.07)] hover:-translate-y-1'}`}>
                {plan.popular && (
                  <>
                    {/* rotating gradient border + soft glow behind the card */}
                    <span aria-hidden="true" className="lp-conic absolute -inset-[2px] -z-10 rounded-[24px]" />
                    <span aria-hidden="true" className="lp-conic absolute -inset-2 -z-20 rounded-[30px] blur-2xl opacity-40" />
                    <span aria-hidden="true" className="absolute inset-0 -z-10 rounded-[22px] bg-white" />
                    <span className="absolute -top-3 left-6 lp-mono text-white text-[10.5px] font-bold tracking-[0.08em] px-3 py-1 rounded-full
                                     shadow-[0_8px_20px_rgba(20,170,190,0.4)]"
                      style={{ backgroundImage: 'linear-gradient(120deg,#2F5BF0,#0B8E9E)' }}>
                      MOST POPULAR
                    </span>
                  </>
                )}

                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <h3 id={`plan-${plan.key}`} className="text-[18px] font-bold text-[#0C2530]">{plan.name}</h3>
                  {plan.popular && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">14-day free trial</span>
                  )}
                </div>

                <p className="flex items-end gap-1.5 mb-1 flex-wrap">
                  <span className="text-[42px] leading-none font-bold tracking-tighter text-[#0C2530]">{fmtUsd(price)}</span>
                  <span className="text-[#7F979F] text-sm mb-1">
                    {free ? 'forever' : annual ? '/mo, billed annually' : '/mo'}
                  </span>
                </p>
                <p className="text-[12px] text-[#7F979F] mb-3 min-h-[18px]">
                  {!free && annual && <><span className="line-through">{fmtUsd(plan.monthly)}</span> monthly</>}
                  {!free && !annual && <>{fmtUsd(plan.yearlyPerMonth)}/mo billed annually</>}
                </p>
                <p className="text-[13.5px] text-[#587079] leading-relaxed mb-5">{plan.tagline}</p>

                <button onClick={() => onNavigate('/get-started')}
                  className={`w-full py-3 rounded-xl text-sm font-semibold transition-all mb-5 ${CTA_STYLE[plan.key] || CTA_OUTLINE}`}>
                  {free ? 'Get started free' : 'Start free trial'}
                </button>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-black/[0.06] pt-4 mb-4">
                  {allowances(plan, annual).map(a => (
                    <div key={a.label} className="min-w-0">
                      <dt className="lp-mono text-[9.5px] tracking-[0.1em] uppercase text-[#7F979F]">{a.label}</dt>
                      <dd className="text-[13.5px] font-semibold text-[#0C2530]">
                        {a.value}
                        {a.extra && <span className="ml-1 text-[11px] font-medium text-[#587079]">{a.extra}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>

                <ul className="space-y-2.5 flex-1 border-t border-black/[0.06] pt-4">
                  {plan.adds.map(f => (
                    <li key={f} className="flex items-start gap-2.5">
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5
                        ${plan.popular ? 'bg-brand text-white' : 'bg-[#0C2530] text-white'}`}>
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                      <span className="text-[13px] text-[#33505A]">{f}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>
            )
          })}
        </div>

        {/* Enterprise + Pay as you go */}
        <div className="mt-8 grid lg:grid-cols-3 gap-4">
          <Reveal className="lg:col-span-2 rounded-[22px] bg-[#0C2530] text-white p-6 sm:p-7 flex flex-col md:flex-row gap-6 md:items-center">
            <div className="md:w-[42%] shrink-0">
              <h3 className="text-[18px] font-bold">{ENTERPRISE.name}</h3>
              <p className="mt-2 flex items-end gap-1.5">
                <span className="text-white/60 text-sm mb-1">from</span>
                <span className="text-[34px] leading-none font-bold tracking-tighter">{fmtUsd(ENTERPRISE.fromMonthly)}</span>
                <span className="text-white/60 text-sm mb-1">/mo</span>
              </p>
              <p className="mt-2 text-[13px] text-white/65 leading-relaxed">{ENTERPRISE.tagline}</p>
              <button onClick={() => onNavigate('/contact-sales')}
                className="mt-4 px-5 py-2.5 rounded-xl text-sm font-semibold bg-white text-[#0C2530] hover:bg-white/90 transition-all">
                Contact sales
              </button>
            </div>
            <ul className="grid sm:grid-cols-2 gap-x-5 gap-y-2.5 flex-1">
              <li className="flex items-start gap-2.5 sm:col-span-2 text-[13px] text-white/80">
                <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-white/15"><Check className="w-2.5 h-2.5" strokeWidth={3} /></span>
                Everything in Business, with limits as agreed
              </li>
              {ENTERPRISE.adds.map(f => (
                <li key={f} className="flex items-start gap-2.5 text-[13px] text-white/80">
                  <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-white/15"><Check className="w-2.5 h-2.5" strokeWidth={3} /></span>
                  {f}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={90} className="rounded-[22px] bg-white border border-black/[0.07] p-6 sm:p-7 flex flex-col">
            <h3 className="text-[18px] font-bold text-[#0C2530]">{PAY_AS_YOU_GO.name}</h3>
            <p className="mt-2 flex items-end gap-1.5">
              <span className="text-[34px] leading-none font-bold tracking-tighter text-[#0C2530]">$0</span>
              <span className="text-[#7F979F] text-sm mb-1">/mo + usage</span>
            </p>
            <p className="mt-2 text-[13px] text-[#587079] leading-relaxed flex-1">{PAY_AS_YOU_GO.tagline}</p>
            <button onClick={() => onNavigate('/contact-sales')}
              className={`mt-4 w-full py-2.5 rounded-xl text-sm font-semibold transition-all ${CTA_OUTLINE}`}>
              Talk to us
            </button>
          </Reveal>
        </div>

        {/* Cost comparison */}
        <Reveal className="mt-8 rounded-[18px] border border-[#CBE8EC] bg-white/70 px-5 py-4 sm:px-6">
          <p className="text-[14.5px] text-[#0C2530] leading-relaxed">
            <span className="font-bold">{TEAM.users} people with e-sign, PDFs and email:</span>{' '}
            Braify {TEAM.name} <span className="font-bold text-brand">{fmtUsd(TEAM.monthly)}/mo</span> — DocuSign e-sign alone is about $125–250/mo for {TEAM.users} users
            <sup><a href="#pricing-footnote" aria-describedby="pricing-footnote" className="text-[#587079] no-underline hover:underline">*</a></sup>.
          </p>
          <p id="pricing-footnote" className="mt-1.5 text-[11.5px] text-[#7F979F]">
            * Competitor prices from public 2026 pricing roundups; check the vendor’s site.
          </p>
        </Reveal>

        {/* Price list + calculator */}
        <div className="mt-8 grid lg:grid-cols-5 gap-4 items-start">
          <Reveal className="lg:col-span-3 min-w-0"><PriceList /></Reveal>
          <Reveal delay={90} className="lg:col-span-2 min-w-0"><PriceCalculator annual={annual} /></Reveal>
        </div>

        {/* Billing notes */}
        <ul className="mt-10 flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[12.5px] text-[#587079]">
          {BILLING_NOTES.map(item => (
            <li key={item.text} className="flex items-center gap-1.5">
              <Icon d={item.icon} className="w-4 h-4 shrink-0" color="#2F5BF0" strokeWidth={2} />
              {item.text}
            </li>
          ))}
        </ul>

        {/* FAQ */}
        <div className="mt-14">
          <h3 className="lp-mono text-[11px] font-normal tracking-[0.18em] uppercase text-[#587079] mb-4">Billing questions</h3>
          <dl className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FAQ.map((item, i) => (
              <Reveal key={item.q} delay={(i % 3) * 80} className="rounded-[18px] bg-white border border-black/[0.07] p-6">
                <dt className="text-[15px] font-bold text-[#0C2530] mb-2">{item.q}</dt>
                <dd className="text-[13.5px] text-[#587079] leading-relaxed">{item.a}</dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
})

export default Pricing
