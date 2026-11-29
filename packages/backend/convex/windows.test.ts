import { describe, expect, it } from 'vitest'
import { addMonths, carryInto, nextCarry, windowAt, windowsOf } from './windows'

const annual = (start: string, end: string | null = null) => ({ recurringInterval: 'year', currentPeriodStart: start, currentPeriodEnd: end })
const monthly = (start: string, end: string) => ({ recurringInterval: 'month', currentPeriodStart: start, currentPeriodEnd: end })
const at = (iso: string) => Date.parse(iso)

describe('calendar-month steps', () => {
  it('keep the day and the time of day', () => {
    expect(addMonths('2026-03-15T09:30:00.000Z', 1)).toBe('2026-04-15T09:30:00.000Z')
    expect(addMonths('2026-11-15T00:00:00.000Z', 2)).toBe('2027-01-15T00:00:00.000Z')
  })

  it("clamp the 29th to 31st to the month's last day, always counted from the anchor", () => {
    expect(addMonths('2026-01-31T00:00:00.000Z', 1)).toBe('2026-02-28T00:00:00.000Z')
    expect(addMonths('2026-01-31T00:00:00.000Z', 2)).toBe('2026-03-31T00:00:00.000Z')
    expect(addMonths('2026-01-30T00:00:00.000Z', 3)).toBe('2026-04-30T00:00:00.000Z')
    expect(addMonths('2026-05-31T00:00:00.000Z', 1)).toBe('2026-06-30T00:00:00.000Z')
    expect(addMonths('2026-01-29T00:00:00.000Z', 1)).toBe('2026-02-28T00:00:00.000Z')
  })

  it('know leap years', () => {
    expect(addMonths('2028-01-31T00:00:00.000Z', 1)).toBe('2028-02-29T00:00:00.000Z')
    expect(addMonths('2028-02-29T00:00:00.000Z', 12)).toBe('2029-02-28T00:00:00.000Z')
    expect(addMonths('2028-02-29T00:00:00.000Z', 1)).toBe('2028-03-29T00:00:00.000Z')
    // 2100 isn't a leap year
    expect(addMonths('2100-01-31T00:00:00.000Z', 1)).toBe('2100-02-28T00:00:00.000Z')
  })
})

describe('credit windows', () => {
  it('are the billing period on a monthly plan', () => {
    const sub = monthly('2026-11-03T10:00:00Z', '2026-12-03T10:00:00Z')
    expect(windowAt(sub, at('2026-11-20T00:00:00Z'))).toEqual({ index: 0, start: '2026-11-03T10:00:00Z', end: '2026-12-03T10:00:00Z', annual: false })
  })

  it('split an annual year into twelve months, the first keyed by the period start itself', () => {
    const windows = windowsOf(annual('2026-01-31T00:00:00Z', '2027-01-31T00:00:00Z'))
    expect(windows).toHaveLength(12)
    expect(windows[0].start).toBe('2026-01-31T00:00:00Z')
    expect(windows.slice(0, 4).map((w) => w.end)).toEqual(['2026-02-28T00:00:00.000Z', '2026-03-31T00:00:00.000Z', '2026-04-30T00:00:00.000Z', '2026-05-31T00:00:00.000Z'])
    expect(windows[11]).toMatchObject({ start: '2026-12-31T00:00:00.000Z', end: '2027-01-31T00:00:00Z' })
    // Each window starts where the one before ends
    for (let i = 1; i < 12; i++) expect(Date.parse(windows[i].start)).toBe(Date.parse(windows[i - 1].end!))
  })

  it('find the window a time falls in, at its edges too', () => {
    const sub = annual('2026-01-31T00:00:00Z', '2027-01-31T00:00:00Z')
    expect(windowAt(sub, at('2026-02-27T23:59:59Z')).index).toBe(0)
    expect(windowAt(sub, at('2026-02-28T00:00:00Z')).index).toBe(1)
    expect(windowAt(sub, at('2026-12-31T00:00:00Z')).index).toBe(11)
    // Past the end while the renewal webhook is on its way: still the last window
    expect(windowAt(sub, at('2027-02-02T00:00:00Z')).index).toBe(11)
  })

  it('start again with a renewal, from the new period', () => {
    const renewed = annual('2027-01-31T00:00:00Z', '2028-01-31T00:00:00Z')
    expect(windowAt(renewed, at('2027-02-01T00:00:00Z'))).toMatchObject({ index: 0, start: '2027-01-31T00:00:00Z' })
  })

  it('follow a switch between monthly and annual by the new period', () => {
    // Monthly to annual: Polar starts a yearly period, so the first annual window is fresh
    const toAnnual = annual('2026-06-10T08:00:00Z', '2027-06-10T08:00:00Z')
    expect(windowAt(toAnnual, at('2026-06-10T09:00:00Z'))).toMatchObject({ index: 0, start: '2026-06-10T08:00:00Z', annual: true })
    // Annual to monthly: the window is the new monthly period
    const toMonthly = monthly('2026-09-01T00:00:00Z', '2026-10-01T00:00:00Z')
    expect(windowAt(toMonthly, at('2026-09-02T00:00:00Z'))).toMatchObject({ start: '2026-09-01T00:00:00Z', annual: false })
  })
})

describe('rollover', () => {
  const allowance = 10_000_000 // 1,000 credits at 100 a dollar
  const cap = 20_000_000 // 2,000 credits

  it("carries what's left of a window", () => {
    expect(nextCarry(allowance, 4_000_000, allowance, cap)).toBe(6_000_000)
  })

  it('never carries below zero after a window ran over', () => {
    expect(nextCarry(allowance, 10_250_000, allowance, cap)).toBe(0)
  })

  it('caps a window at the cap, allowance and carry together', () => {
    expect(nextCarry(allowance + 8_000_000, 1_000_000, allowance, cap)).toBe(10_000_000)
    expect(allowance + nextCarry(allowance + 10_000_000, 0, allowance, cap)).toBe(cap)
  })

  it('carries nothing when the cap is at or under the allowance', () => {
    expect(nextCarry(allowance, 0, allowance, allowance)).toBe(0)
    expect(nextCarry(allowance, 0, allowance, allowance / 2)).toBe(0)
  })

  it('rolls through months nobody touched: they still had their allowance', () => {
    const spent = (i: number) => [2_000_000, 0, 0, 0][i] ?? 0
    // Into month 1: 8 left of 10. Month 2 would hold 18, then 20, the cap
    expect(carryInto({ to: 1, from: { index: 0, carry: 0 }, allowance, cap, spent })).toBe(8_000_000)
    expect(carryInto({ to: 2, from: { index: 0, carry: 0 }, allowance, cap, spent })).toBe(10_000_000)
    expect(carryInto({ to: 5, from: { index: 0, carry: 0 }, allowance, cap, spent })).toBe(10_000_000)
  })

  it('rolls on from a stored carry, and ignores any carry claimed for the first window', () => {
    const spent = (i: number) => (i === 3 ? 15_000_000 : 0)
    expect(carryInto({ to: 4, from: { index: 3, carry: 6_000_000 }, allowance, cap, spent })).toBe(1_000_000)
    expect(carryInto({ to: 0, from: { index: 0, carry: 9_000_000 }, allowance, cap, spent })).toBe(0)
  })
})
