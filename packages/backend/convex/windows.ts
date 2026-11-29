// Credit windows: the stretch of time a paid plan's credits last. Pure, so every case is tested without a database.
// See docs/billing.md#credit-windows-and-rollover
//
// A monthly subscription's window is its billing period. An annual one's year is split into twelve monthly windows
// anchored on the period's start: the same day of each month, clamped to the month's last day (a 31 January anchor
// gives 29 February in a leap year, then 31 March). Each window has the plan's monthly credits, and an annual plan
// carries what's left of one window into the next, with a window's total capped.

/** The subscription facts a window needs. */
export type WindowedSubscription = { recurringInterval?: string | null; currentPeriodStart: string; currentPeriodEnd?: string | null }

export interface CreditWindow {
  /** 0 for a monthly plan, 0 to 11 for an annual one. */
  index: number
  /** ISO times. The start is also the key of the window's `spend` row. */
  start: string
  end: string | null
  annual: boolean
}

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

/**
 * The anchor moved on by whole calendar months, in UTC, keeping its time of day. The day is the anchor's own,
 * clamped to the target month's last day, and always counted from the anchor, so a clamped month doesn't drag the
 * months after it: 31 January, 28 February, 31 March.
 */
export function addMonths(anchorIso: string, months: number): string {
  const a = new Date(anchorIso)
  const year = a.getUTCFullYear() + Math.floor((a.getUTCMonth() + months) / 12)
  const month = (((a.getUTCMonth() + months) % 12) + 12) % 12
  const day = Math.min(a.getUTCDate(), daysIn(year, month))
  return new Date(Date.UTC(year, month, day, a.getUTCHours(), a.getUTCMinutes(), a.getUTCSeconds(), a.getUTCMilliseconds())).toISOString()
}

export const isAnnual = (sub: WindowedSubscription) => sub.recurringInterval === 'year'

/** The twelve windows of an annual period. The last ends with the period, or a year after its start. */
export function windowsOf(sub: WindowedSubscription): CreditWindow[] {
  const start = new Date(sub.currentPeriodStart).toISOString()
  return Array.from({ length: 12 }, (_, index) => ({
    index,
    start: index === 0 ? sub.currentPeriodStart : addMonths(start, index),
    end: index === 11 ? (sub.currentPeriodEnd ?? addMonths(start, 12)) : addMonths(start, index + 1),
    annual: true,
  }))
}

/**
 * The window `now` falls in. A monthly plan's is its billing period. An annual plan's is the last window that has
 * started; before the period starts that's the first, and after it ends, while the renewal's webhook is still on
 * its way, the last.
 */
export function windowAt(sub: WindowedSubscription, now: number): CreditWindow {
  if (!isAnnual(sub)) return { index: 0, start: sub.currentPeriodStart, end: sub.currentPeriodEnd ?? null, annual: false }
  const windows = windowsOf(sub)
  let current = windows[0]
  for (const w of windows) if (Date.parse(w.start) <= now) current = w
  return current
}

/**
 * What carries from one window into the next, in millionths of a dollar: what's left of the window, never below
 * zero however far it ran over, and no more than lets the next window's total reach the cap. A cap at or under the
 * allowance carries nothing.
 */
export function nextCarry(available: number, spent: number, allowance: number, cap: number): number {
  return Math.max(0, Math.min(available - spent, cap - allowance))
}

/**
 * The carry into window `to`, rolled forward from the latest window known: `from`, whose carry is stored, or the
 * year's first window, which never has any. A window nobody used still had its allowance, so its carry rolls on.
 */
export function carryInto(input: { to: number; from: { index: number; carry: number }; allowance: number; cap: number; spent: (index: number) => number }): number {
  let carry = input.from.index === 0 ? 0 : input.from.carry
  for (let i = input.from.index; i < input.to; i++) carry = nextCarry(input.allowance + carry, input.spent(i), input.allowance, input.cap)
  return carry
}
