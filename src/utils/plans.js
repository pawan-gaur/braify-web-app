/**
 * Plan catalog + price list — the single frontend source for plan names, prices, allowances and
 * extra-usage prices (pricing page, Billing page, plan pickers, badges, calculator).
 * Mirrors SubscriptionPlan.java and PlanPriceList.java (backend) — keep in sync.
 * -1 = unlimited / as agreed.
 */

export const ANNUAL_DISCOUNT = 0.2

/** Self-serve plans in display order (Enterprise is sold by contact). */
export const PLAN_CATALOG = [
  {
    key: 'FREE', name: 'Free', monthly: 0, yearlyPerMonth: 0,
    tagline: 'Try every feature with small monthly allowances.',
    users: 2, extraUser: null, pdfs: 25, esign: 5, emails: 300, apiCalls: 200, storageMb: 500,
    overage: false,
    adds: [
      'PDF & email template builders with version history',
      'E-sign with signer inbox, signing order & reminders',
      'Audit log, analytics, API keys & MFA',
    ],
  },
  {
    key: 'STARTER', name: 'Starter', monthly: 19, yearlyPerMonth: 15,
    tagline: 'For freelancers and solo practices sending documents every week.',
    users: 2, extraUser: null, pdfs: 200, esign: 30, emails: 3000, apiCalls: 2000, storageMb: 5120,
    overage: false,
    adds: [
      'Everything in Free',
      'Your own branding — no "Sent with Braify" footer',
      'Reusable e-sign templates',
      'Email support',
    ],
  },
  {
    key: 'TEAM', name: 'Team', monthly: 59, yearlyPerMonth: 47, popular: true,
    tagline: 'For teams that generate, sign and follow up every day.',
    users: 5, extraUser: { monthly: 10, yearlyPerMonth: 8 }, pdfs: 1500, esign: 150, emails: 15000, apiCalls: 20000, storageMb: 25600,
    overage: true,
    adds: [
      'Everything in Starter',
      'Bulk email campaigns & bulk e-sign',
      'Send from your own email domain',
      'Webhooks & integrations',
      'SMS reminders (charged per message)',
      'Feature access by role',
      'Never blocked — extra usage billed from the price list',
    ],
  },
  {
    key: 'BUSINESS', name: 'Business', monthly: 199, yearlyPerMonth: 159,
    tagline: 'For operations-heavy teams with high volumes.',
    users: 15, extraUser: { monthly: 10, yearlyPerMonth: 8 }, pdfs: 7500, esign: 750, emails: 75000, apiCalls: 150000, storageMb: 102400,
    overage: true,
    adds: [
      'Everything in Team',
      'Lower extra-usage prices',
      'Priority support (1 business day) & onboarding call',
      'Pay by monthly invoice — bank transfer or M-Pesa',
    ],
  },
]

export const ENTERPRISE = {
  key: 'ENTERPRISE', name: 'Enterprise', fromMonthly: 499,
  tagline: 'Your own cloud bucket, several organisations, negotiated prices and a DPA.',
  adds: [
    'Your own cloud bucket (AWS, Azure or GCP)',
    'Several organisations under one account',
    'Negotiated price list in your currency',
    'Data processing agreement & assisted migration',
  ],
}

/** Invoice-billed, no monthly fee (assigned by a Platform Admin). */
export const PAY_AS_YOU_GO = {
  key: 'PAY_AS_YOU_GO', name: 'Pay as you go', monthly: 0, minimumMonthly: 20, users: 2,
  tagline: 'No monthly fee — pay only for what you use, $20 minimum a month. Ideal for API integrations.',
}

/** Extra-usage price list (USD). Keys match BillingMetric. Mirrors PlanPriceList.java. */
export const PRICE_LIST = [
  { metric: 'ESIGN_DOCS', label: 'E-sign document', unit: 'each',          team: 0.50,  business: 0.35,   payg: 0.75 },
  { metric: 'PDFS',       label: 'PDF generated',   unit: 'each',          team: 0.02,  business: 0.015,  payg: 0.03 },
  { metric: 'EMAILS',     label: 'Emails',          unit: 'per 1,000',     team: 1.00,  business: 0.80,   payg: 1.20, per: 1000 },
  { metric: 'API_CALLS',  label: 'API calls',       unit: 'per 1,000',     team: 0.50,  business: 0.40,   payg: 0.50, per: 1000 },
  { metric: 'STORAGE_GB', label: 'Storage',         unit: 'per GB-month',  team: 0.20,  business: 0.15,   payg: 0.20 },
  { metric: 'USERS',      label: 'Extra user',      unit: 'per user-month', team: 10,   business: 10,     payg: 8 },
  { metric: 'SMS',        label: 'SMS',             unit: 'each, from',    team: 0.08,  business: 0.08,   payg: 0.08, note: 'country rates apply' },
]

/** Every plan key the backend knows, with display labels (pickers, badges, rate cards). */
export const PLAN_OPTIONS = [
  { value: 'FREE',          label: 'Free',           desc: '2 users · 25 PDFs + 5 e-sign/mo · 500 MB' },
  { value: 'STARTER',       label: 'Starter',        desc: '2 users · 200 PDFs + 30 e-sign/mo · 5 GB' },
  { value: 'TEAM',          label: 'Team',           desc: '5 users (+$10) · 1,500 PDFs + 150 e-sign/mo · 25 GB · extra usage billed' },
  { value: 'BUSINESS',      label: 'Business',       desc: '15 users (+$10) · 7,500 PDFs + 750 e-sign/mo · 100 GB · extra usage billed' },
  { value: 'PAY_AS_YOU_GO', label: 'Pay as you go',  desc: 'No fee, $20 minimum · 2 users · every unit billed by invoice' },
  { value: 'ENTERPRISE',    label: 'Enterprise',     desc: 'Unlimited users, documents, storage and API calls' },
  { value: 'PROFESSIONAL',  label: 'Pro (legacy)',   desc: '25 users · 500 documents/mo · 5 GB · 10,000 API calls' },
]

export const planLabel = key => PLAN_OPTIONS.find(p => p.value === key)?.label || key || 'Free'

/** "1,500" / "Unlimited". */
export const fmtLimit = n => (n == null || n === -1 ? 'Unlimited' : Number(n).toLocaleString('en-US'))

/** "500 MB" / "25 GB". */
export const fmtStorage = mb => (mb === -1 ? 'Unlimited' : mb >= 1024 ? `${Math.round(mb / 1024)} GB` : `${mb} MB`)

/** "$0.50" / "$0.015" / "$10". */
export const fmtUsd = n => {
  const v = Number(n)
  if (Number.isInteger(v)) return `$${v}`
  return `$${v.toFixed(v * 100 % 1 === 0 ? 2 : 3)}`
}

/**
 * Monthly cost estimate for the calculator: base fee + extra users + extra e-sign / PDFs above the
 * allowance at the plan's price-list rate. Free/Starter can't exceed their allowance (null = not possible).
 */
export function estimateMonthly(plan, { users = 1, esign = 0, pdfs = 0 }, annual = false) {
  const base = annual ? plan.yearlyPerMonth : plan.monthly
  const tier = plan.key === 'BUSINESS' ? 'business' : 'team'
  const price = m => PRICE_LIST.find(p => p.metric === m)[tier]
  const over = (used, incl) => Math.max(0, used - incl)
  if (!plan.overage) {
    if (users > plan.users || esign > plan.esign || pdfs > plan.pdfs) return null
    return base
  }
  const seat = plan.extraUser ? (annual ? plan.extraUser.yearlyPerMonth : plan.extraUser.monthly) : 0
  return base + over(users, plan.users) * seat + over(esign, plan.esign) * price('ESIGN_DOCS') + over(pdfs, plan.pdfs) * price('PDFS')
}

/** Cheapest self-serve plan for the given usage, with its monthly estimate. */
export function recommendPlan(usage, annual = false) {
  let best = null
  for (const plan of PLAN_CATALOG) {
    const cost = estimateMonthly(plan, usage, annual)
    if (cost != null && (best == null || cost < best.cost)) best = { plan, cost }
  }
  return best
}
