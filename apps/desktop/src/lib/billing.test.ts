import { describe, expect, it } from 'vitest'
import type { BillingView } from '@dalliance/shared/ipc'
import { ON_PLAN, SIGNED_IN, SIGNED_OUT, onStarter as starterBilling } from '@/test/fake-api'
import { balance, freeCreditsLeft, onStarter, planReady } from './billing'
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
