import type { SubscriptionView } from '@dalliance/shared/cloud'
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

/** How much of the period's credits are gone, as a fraction from 0 to 1, or null when the plan has none set. */
export function usedShare(usage: BillingView['usage']) {
  if (!usage?.planCredits) return null
  return Math.min(1, usage.spentCredits / usage.planCredits)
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
  const total = billing.usage.planCredits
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
