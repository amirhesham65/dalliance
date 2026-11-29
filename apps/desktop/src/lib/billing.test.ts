import { describe, expect, it } from 'vitest'
import type { BillingView } from '@dalliance/shared/ipc'
import { ON_PLAN, SIGNED_IN, SIGNED_OUT, onStarter as starterBilling } from '@/test/fake-api'
import { balance, cadences, freeCreditsLeft, monthsFree, onStarter, planPerks, planReady, usageLine } from './billing'
import { cloudReady } from './cloud'

const unavailable: BillingView = { ...starterBilling(), usage: null, starter: { state: 'unavailable', credits: 0, spentCredits: 0 } }
const available: BillingView = { ...starterBilling(), starter: { state: 'available', credits: 100, spentCredits: 0 } }

describe("the plan's balance", () => {
  it('counts what Starter has left, and calls a fifth or less low', () => {
    expect(balance(starterBilling(30))).toEqual({ plan: 'starter', left: 70, total: 100, low: false, out: false })
    expect(balance(starterBilling(80))).toMatchObject({ left: 20, low: true, out: false })
    expect(balance(starterBilling(100))).toMatchObject({ left: 0, low: false, out: true })
    // A call can run past the line; it never shows below zero
    expect(balance(starterBilling(103.5))).toMatchObject({ left: 0, out: true })
  })

  it("counts Pro's period the same way, and knows nothing without credits set", () => {
    expect(balance(ON_PLAN)).toEqual({ plan: 'pro', left: 1880, total: 2000, low: false, out: false })
    expect(balance({ ...ON_PLAN, usage: { spentCredits: 5, planCredits: null } })).toBeNull()
    expect(balance(null)).toBeNull()
  })

  it('says it the way Settings shows it', () => {
    expect(freeCreditsLeft(80, 100)).toBe('80 of 100 free credits left')
    expect(freeCreditsLeft(1499.6, 2000)).toBe('1,500 of 2,000 free credits left')
  })
})

describe('whether prompts can run', () => {
  it('on Pro, or on Starter with credits left or still to claim', () => {
    expect(planReady(ON_PLAN)).toBe(true)
    expect(planReady(starterBilling(99))).toBe(true)
    expect(planReady(available)).toBe(true)
  })

  it('not once Starter is used up, nor on an account that gets no free credits', () => {
    expect(planReady(starterBilling(100))).toBe(false)
    expect(planReady(unavailable)).toBe(false)
    expect(onStarter(unavailable)).toBe(false)
    expect(planReady(null)).toBe(false)
  })

  it('needs a sign-in too', () => {
    expect(cloudReady(SIGNED_IN, starterBilling(10))).toBe(true)
    expect(cloudReady(SIGNED_OUT, starterBilling(10))).toBe(false)
    expect(cloudReady(SIGNED_IN, starterBilling(100))).toBe(false)
  })
})

describe('Pro monthly and annual', () => {
  const { monthly, annual } = cadences(ON_PLAN.plans)

  it('works out the months an annual plan saves from the prices', () => {
    // $19.99 a month is $239.88 a year; $199 saves $40.88, about two months
    expect(monthsFree(monthly, annual)).toBe(2)
    expect(monthsFree(monthly, { ...annual!, amount: 23988 })).toBeNull()
    expect(monthsFree(monthly, { ...annual!, currency: 'eur' })).toBeNull()
    expect(monthsFree(null, annual)).toBeNull()
  })

  it('says what each includes', () => {
    expect(planPerks(monthly!, monthly)).toBe('Includes 1,000 credits each month, and every model.')
    expect(planPerks(annual!, monthly)).toBe(
      'Includes 1,000 credits each month, and every model. 2 months free against paying monthly. One invoice a year, as a PDF. Unused credits roll over to the next month, up to 2,000 credits in a month.',
    )
  })

  it("counts an annual month's carry-over in its balance and its line", () => {
    const usage = { spentCredits: 300, planCredits: 1000, carryCredits: 400, resetsAt: '2026-12-15T12:00:00Z' }
    expect(balance({ ...ON_PLAN, usage })).toMatchObject({ left: 1100, total: 1400 })
    expect(usageLine(usage)).toBe('300 of 1,400 credits used this month, 400 credits of them carried over from last month. They reset on December 15.')
    expect(usageLine({ spentCredits: 120, planCredits: 2000 })).toBe('120 of 2,000 credits used. They renew with the plan.')
  })
})
