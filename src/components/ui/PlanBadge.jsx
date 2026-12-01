const PLAN_STYLES = {
  FREE:          { label: 'Free',          cls: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' },
  STARTER:       { label: 'Starter',       cls: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' },
  TEAM:          { label: 'Team',          cls: 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300' },
  BUSINESS:      { label: 'Business',      cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
  PAY_AS_YOU_GO: { label: 'Pay as you go', cls: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' },
  ENTERPRISE:    { label: 'Enterprise',    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  PROFESSIONAL:  { label: 'Pro (legacy)',  cls: 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300' },
}

/**
 * Coloured pill showing the subscription plan tier.
 * @param {string} plan  - a SubscriptionPlan key (FREE, STARTER, TEAM, BUSINESS, PAY_AS_YOU_GO, ENTERPRISE, PROFESSIONAL)
 * @param {string} size  - 'sm' (default) | 'md'
 */
export default function PlanBadge({ plan, size = 'sm' }) {
  const meta = PLAN_STYLES[plan] || PLAN_STYLES.FREE
  const px   = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
  return (
    <span className={`inline-flex items-center font-bold rounded-full whitespace-nowrap ${px} ${meta.cls}`}>
      {meta.label}
    </span>
  )
}
