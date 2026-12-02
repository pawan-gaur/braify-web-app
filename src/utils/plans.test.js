import { describe, it, expect } from 'vitest'
import { PLAN_CATALOG, PRICE_LIST, estimateMonthly, recommendPlan, fmtUsd, fmtStorage, planLabel } from './plans'

const plan = key => PLAN_CATALOG.find(p => p.key === key)

describe('plan catalog & calculator', () => {
  it('prices match the published plan (keep in sync with SubscriptionPlan / PlanPriceList)', () => {
    expect(plan('TEAM')).toMatchObject({ monthly: 59, yearlyPerMonth: 47, users: 5, pdfs: 1500, esign: 150, overage: true })
    expect(plan('BUSINESS')).toMatchObject({ monthly: 199, users: 15, esign: 750 })
    expect(plan('STARTER').overage).toBe(false)
    expect(PRICE_LIST.find(r => r.metric === 'ESIGN_DOCS')).toMatchObject({ team: 0.5, business: 0.35, payg: 0.75 })
  })

  it('Team estimate adds extra users and extra e-sign at price-list rates', () => {
    expect(estimateMonthly(plan('TEAM'), { users: 8, esign: 200, pdfs: 300 })).toBeCloseTo(59 + 3 * 10 + 50 * 0.5)
    expect(estimateMonthly(plan('TEAM'), { users: 8, esign: 200, pdfs: 300 }, true)).toBeCloseTo(47 + 3 * 8 + 50 * 0.5)
  })

  it('plans without overage are not possible above their allowance', () => {
    expect(estimateMonthly(plan('STARTER'), { users: 3, esign: 1, pdfs: 1 })).toBeNull()
    expect(estimateMonthly(plan('FREE'), { users: 1, esign: 5, pdfs: 25 })).toBe(0)
  })

  it('recommends the cheapest plan that fits', () => {
    expect(recommendPlan({ users: 1, esign: 3, pdfs: 10 }).plan.key).toBe('FREE')
    expect(recommendPlan({ users: 2, esign: 20, pdfs: 100 }).plan.key).toBe('STARTER')
    expect(recommendPlan({ users: 5, esign: 100, pdfs: 300 }).plan.key).toBe('TEAM')
    expect(recommendPlan({ users: 15, esign: 700, pdfs: 5000 }).plan.key).toBe('BUSINESS')
  })

  it('formats prices, storage and labels', () => {
    expect(fmtUsd(0.5)).toBe('$0.50')
    expect(fmtUsd(0.015)).toBe('$0.015')
    expect(fmtUsd(10)).toBe('$10')
    expect(fmtStorage(25600)).toBe('25 GB')
    expect(fmtStorage(500)).toBe('500 MB')
    expect(planLabel('PROFESSIONAL')).toBe('Pro (legacy)')
  })
})
