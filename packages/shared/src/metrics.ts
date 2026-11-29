import { makeFunctionReference } from 'convex/server'

/**
 * The product metrics the internal admin app shows. The backend's `metrics:overview` builds them from the
 * accounts, Polar subscriptions and the usage ledger. It's an internal query, so only a caller with the
 * deployment's admin key can run it. Money is in US dollars, days are UTC dates like "2026-10-04".
 */

/** How far back the admin app can look, in days. */
export const METRICS_RANGES = [7, 30, 90] as const
export type MetricsRange = (typeof METRICS_RANGES)[number]

/** One UTC day of activity. */
export type MetricsDay = {
  day: string
  signups: number
  calls: number
  /** People who made at least one model call that day. */
  activeUsers: number
  costUsd: number
}

/** One model's share of the range's calls. */
export type ModelMetrics = {
  model: string
  calls: number
  costUsd: number
}

export type Metrics = {
  /** When the backend built the numbers, in milliseconds. */
  at: number
  days: MetricsRange
  users: {
    total: number
    verified: number
    /** Signed up within the range. */
    new: number
  }
  subscriptions: {
    /** Active or trialing: people the plan lets run prompts. */
    paying: number
    trialing: number
    pastDue: number
    /** Set to end when the current period does. */
    canceling: number
    /** Monthly recurring revenue from active subscriptions, with yearly plans divided by 12. */
    mrrUsd: number
  }
  usage: {
    calls: number
    costUsd: number
    /** People who made at least one model call within the range. */
    activeUsers: number
  }
  series: MetricsDay[]
  /** Models by cost within the range, highest first. */
  models: ModelMetrics[]
  funnel: FunnelMetrics
  spend: SpendMetrics
  /** Sign-ups, first calls and paid conversions within the range, by where the account came from. */
  sources: SourceMetrics[]
  /** Lab Pack seats running now, by end date. */
  labSeats: LabSeatMetrics[]
}

/** A running Lab Pack seat and its current month, by user id only. */
export type LabSeatMetrics = {
  userId: string
  label: string
  /** ISO. */
  startsAt: string
  endsAt: string
  /** This month's credits used, and what the month holds with carry-over. */
  spentCredits: number
  availableCredits: number
}

/** A count in a labelled bucket, for a distribution. */
export type Bucket = { label: string; count: number }

/** From sign-up to paying, all from server-side records. */
export type FunnelMetrics = {
  /** Starter grants issued, ever and within the range. */
  starterGrants: { total: number; inRange: number }
  /** Model cost on Starter credits within the range. */
  starterCostUsd: number
  /** Accounts whose first model call ever fell within the range. */
  firstCalls: number
  /**
   * For accounts that signed up within the range: how long until their first model call. The median is over those
   * that made one; `waiting` haven't yet.
   */
  signupToFirstCall: { medianHours: number | null; buckets: Bucket[]; waiting: number }
  /** Checkouts opened and switches asked for within the range, from the checkout action. */
  checkoutsStarted: number
  switchesStarted: number
  /** From Polar's webhooks, within the range. */
  subscribed: number
  /** New subscribers who held a Starter grant. */
  starterToPro: number
  monthlyToAnnual: number
  annualToMonthly: number
  /** Lab Pack seats granted and revoked within the range. */
  labPacksGranted: number
  labPacksRevoked: number
}

/** Model spend per account within the range, by user id only. */
export type SpendMetrics = {
  /** Accounts by credits spent within the range, among those that spent any. */
  buckets: Bucket[]
  /** The ten biggest spenders. */
  top: { userId: string; calls: number; credits: number; costUsd: number }[]
}

/** One `signupSource`, like `li` or `direct`. */
export type SourceMetrics = { source: string; signups: number; firstCalls: number; conversions: number }

export const metricsApi = {
  overview: makeFunctionReference<'query', { days: MetricsRange }, Metrics>('metrics:overview'),
}
