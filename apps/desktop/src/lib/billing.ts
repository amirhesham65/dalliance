import type { PlanOption, SubscriptionView } from '@dalliance/shared/cloud'
import type { BillingView } from '@dalliance/shared/ipc'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/** "1,500 credits", "6 credits", "less than 1 credit". A call that used a sliver of one still shows it was used. */
export function credits(n: number) {
  if (n > 0 && n < 0.5) return 'less than 1 credit'
  const whole = Math.round(n)
  return `${whole.toLocaleString('en-US')} ${whole === 1 ? 'credit' : 'credits'}`
}

/** One line on where a subscription stands, from Polar's status. */
export function standing(sub: SubscriptionView) {
  const end = sub.currentPeriodEnd ? day(sub.currentPeriodEnd) : null
  if (sub.status === 'past_due') return 'The last payment failed. Update the card in billing to keep the plan.'
  if (sub.status === 'trialing') return end ? `Trial until ${end}.` : 'On a trial.'
  if (sub.cancelAtPeriodEnd) return end ? `Cancelled. Ends ${end}.` : 'Cancelled at the end of the period.'
  if (sub.status === 'active') return end ? `Renews ${end}.` : 'Active.'
  return `Status: ${sub.status.replace(/_/g, ' ')}.`
}

/** The credits a window holds: the plan's own and, on an annual plan, what carried in from last month. */
export function windowTotal(usage: NonNullable<BillingView['usage']>) {
  return usage.planCredits == null ? null : usage.planCredits + (usage.carryCredits ?? 0)
}

/** How much of the window's credits are gone, as a fraction from 0 to 1, or null when the plan has none set. */
export function usedShare(usage: BillingView['usage']) {
  const total = usage ? windowTotal(usage) : null
  if (!usage || !total) return null
  return Math.min(1, usage.spentCredits / total)
}

const whole = (n: number) => Math.round(n).toLocaleString('en-US')

/**
 * The window's credits in a sentence. An annual plan's resets monthly and may carry some over; a monthly plan's
 * renew with the plan.
 */
export function usageLine(usage: NonNullable<BillingView['usage']>) {
  const total = windowTotal(usage)
  if (total == null) return `${credits(usage.spentCredits)} used.`
  if (usage.resetsAt === undefined || usage.resetsAt === null) return `${whole(usage.spentCredits)} of ${credits(total)} used. They renew with the plan.`
  const carried = usage.carryCredits ? `, ${credits(usage.carryCredits)} of them carried over from last month` : ''
  return `${whole(usage.spentCredits)} of ${credits(total)} used this month${carried}. They reset on ${new Date(usage.resetsAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long' })}.`
}

/** The monthly and annual Pro plans on offer, by billing interval. */
export function cadences(plans: PlanOption[]) {
  return { monthly: plans.find((p) => p.interval !== 'year') ?? null, annual: plans.find((p) => p.interval === 'year') ?? null }
}

/** Whole months an annual plan saves against twelve of the monthly one, from Polar's prices. Null when it saves none. */
export function monthsFree(monthly: PlanOption | null, annual: PlanOption | null) {
  if (!monthly?.amount || annual?.amount == null || monthly.currency !== annual.currency) return null
  const free = Math.round((monthly.amount * 12 - annual.amount) / monthly.amount)
  return free > 0 ? free : null
}

/** What a plan includes, in a sentence for Settings > Plan. */
export function planPerks(plan: PlanOption, monthly: PlanOption | null) {
  const parts = [plan.credits ? `Includes ${credits(plan.credits)} each month, and every model.` : 'Every model.']
  if (plan.interval === 'year') {
    const free = monthsFree(monthly, plan)
    if (free) parts.push(`${free} ${free === 1 ? 'month' : 'months'} free against paying monthly.`)
    parts.push('One invoice a year, as a PDF.')
    if (plan.rolloverCap && plan.credits && plan.rolloverCap > plan.credits) parts.push(`Unused credits roll over to the next month, up to ${credits(plan.rolloverCap)} in a month.`)
  }
  return parts.join(' ')
}

/** Under this share of its credits left, the app suggests upgrading. */
export const LOW_SHARE = 0.2

/** Where the effective plan's credits stand, for the status line and Settings > Plan. */
export interface Balance {
  plan: NonNullable<BillingView['plan']>
  left: number
  total: number
  /** A fifth or less left, but some. */
  low: boolean
  /** None left. */
  out: boolean
}

/** The effective plan's credits left, or null when they aren't known, as on Pro without credits set up. */
export function balance(billing: BillingView | null): Balance | null {
  if (!billing?.plan || !billing.usage?.planCredits) return null
  // An annual plan's window holds what carried over too
  const total = windowTotal(billing.usage)!
  const left = Math.max(0, total - billing.usage.spentCredits)
  return { plan: billing.plan, left, total, out: left <= 0, low: left > 0 && left <= total * LOW_SHARE }
}

/** True when the account runs on Starter credits it has or can still claim. */
export function onStarter(billing: BillingView | null): boolean {
  return billing?.plan === 'starter' && billing.starter != null && billing.starter.state !== 'unavailable'
}

/**
 * True when the plan can run a prompt: Pro, or Starter with credits left. The service decides each call; this only
 * keeps setup from saying a plan is missing when there is one.
 */
export function planReady(billing: BillingView | null): boolean {
  if (billing?.plan === 'pro') return true
  if (!onStarter(billing)) return false
  return billing!.starter!.state === 'available' || balance(billing)?.out === false
}

/** "80 of 100 free credits left". */
export function freeCreditsLeft(left: number, total: number) {
  const whole = (n: number) => Math.round(n).toLocaleString('en-US')
  return `${whole(left)} of ${whole(total)} free ${Math.round(total) === 1 ? 'credit' : 'credits'} left`
}
