import {
  type Bucket,
  type LabSeatMetrics,
  METRICS_RANGES,
  type Metrics,
  type MetricsDay,
  type MetricsRange,
  type ModelMetrics,
  type SourceMetrics,
} from '@dalliance/shared/metrics'
import { v } from 'convex/values'
import { components } from './_generated/api'
import { internalQuery } from './_generated/server'
import { polar } from './billing'
import { type LabSeat, seatActive, seatEnd } from './grants'
import { creditsPerUsd, seatWindow, toCredits } from './usage'

const DAY_MS = 24 * 60 * 60 * 1000
const MICROS = 1_000_000

/** A UTC date like "2026-10-04". */
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export type MetricsUser = { id: string; createdAt: number; emailVerified: boolean }
export type MetricsSubscription = { status: string; amount: number | null; recurringInterval: string | null; cancelAtPeriodEnd: boolean }
export type MetricsCall = { userId: string; model: string; costMicros: number; at: number; plan?: 'starter' | 'pro' }

/** The server-side records behind the funnel, spend and source numbers. */
export type FunnelInput = {
  /** Every Starter grant. */
  grants: { userId: string; createdAt: number }[]
  /** Funnel events within the range. */
  events: { kind: string; userId: string; plan: string; from?: string; fromStarter?: boolean; at: number }[]
  /** Each account's first model call ever, for the accounts that made one. */
  firstCalls: { userId: string; at: number }[]
  /** `signupSource` per account. An account without one is `direct`. */
  sources: { userId: string; source: string }[]
  creditsPerUsd: number
  /** Running Lab Pack seats with this month's usage, already in credits. */
  labSeats?: LabSeatMetrics[]
}

const NO_FUNNEL: FunnelInput = { grants: [], events: [], firstCalls: [], sources: [], creditsPerUsd: 100 }
const HOUR_MS = 60 * 60 * 1000

/** The buckets for the time from sign-up to first call, in hours. */
const WAIT_BUCKETS: [string, number][] = [
  ['Under an hour', 1],
  ['1 to 24 hours', 24],
  ['1 to 7 days', 24 * 7],
  ['7 to 30 days', 24 * 30],
  ['Over 30 days', Infinity],
]

/** The buckets for credits spent per account. */
const SPEND_BUCKETS: [string, number][] = [
  ['Under 1 credit', 1],
  ['1 to 10', 10],
  ['10 to 100', 100],
  ['100 to 1,000', 1000],
  ['1,000 or more', Infinity],
]

/** Counts values into buckets by upper bound, exclusive. */
function bucket(values: number[], bounds: [string, number][]): Bucket[] {
  const counts = bounds.map(([label]) => ({ label, count: 0 }))
  for (const value of values) counts[bounds.findIndex(([, below]) => value < below)].count += 1
  return counts
}

function median(values: number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** Monthly revenue from one subscription, in cents. Yearly plans count a twelfth. */
function monthlyCents(sub: MetricsSubscription) {
  if (sub.amount == null) return 0
  if (sub.recurringInterval === 'year') return sub.amount / 12
  if (sub.recurringInterval === 'week') return (sub.amount * 52) / 12
  if (sub.recurringInterval === 'day') return (sub.amount * 365) / 12
  return sub.amount
}

/** The admin app's numbers from the raw rows. Pure, so it's tested without a database. */
export function summarize(days: MetricsRange, now: number, users: MetricsUser[], subs: MetricsSubscription[], calls: MetricsCall[], funnel: FunnelInput = NO_FUNNEL): Metrics {
  // Today counts as one of the days, so a 7-day range is today and the six before it
  const start = Date.parse(dayOf(now - (days - 1) * DAY_MS))
  const buckets = new Map<string, MetricsDay & { users: Set<string> }>()
  for (let i = 0; i < days; i++) {
    const day = dayOf(start + i * DAY_MS)
    buckets.set(day, { day, signups: 0, calls: 0, activeUsers: 0, costUsd: 0, users: new Set() })
  }

  let newUsers = 0
  for (const user of users) {
    const bucket = user.createdAt >= start ? buckets.get(dayOf(user.createdAt)) : undefined
    if (!bucket) continue
    bucket.signups += 1
    newUsers += 1
  }

  const active = new Set<string>()
  const models = new Map<string, { calls: number; costMicros: number }>()
  let costMicros = 0
  let callCount = 0
  for (const call of calls) {
    const bucket = call.at >= start ? buckets.get(dayOf(call.at)) : undefined
    if (!bucket) continue
    callCount += 1
    costMicros += call.costMicros
    bucket.calls += 1
    bucket.costUsd += call.costMicros / MICROS
    bucket.users.add(call.userId)
    active.add(call.userId)
    const model = models.get(call.model) ?? { calls: 0, costMicros: 0 }
    model.calls += 1
    model.costMicros += call.costMicros
    models.set(call.model, model)
  }

  let paying = 0
  let trialing = 0
  let pastDue = 0
  let canceling = 0
  let mrrCents = 0
  for (const sub of subs) {
    if (sub.status === 'past_due') pastDue += 1
    if (sub.status !== 'active' && sub.status !== 'trialing') continue
    paying += 1
    if (sub.status === 'trialing') trialing += 1
    if (sub.cancelAtPeriodEnd) canceling += 1
    // A trial hasn't paid anything yet
    if (sub.status === 'active') mrrCents += monthlyCents(sub)
  }

  // The funnel, all from server-side records
  const inRange = (at: number) => at >= start
  const firstCall = new Map(funnel.firstCalls.map((c) => [c.userId, c.at]))
  const cohort = users.filter((u) => inRange(u.createdAt))
  const waits = cohort.flatMap((u) => (firstCall.has(u.id) ? [Math.max(0, firstCall.get(u.id)! - u.createdAt) / HOUR_MS] : []))
  const events = funnel.events.filter((e) => inRange(e.at))
  const count = (test: (e: FunnelInput['events'][number]) => boolean) => events.filter(test).length
  let starterMicros = 0
  const spenders = new Map<string, { calls: number; costMicros: number }>()
  for (const call of calls) {
    if (!inRange(call.at)) continue
    if (call.plan === 'starter') starterMicros += call.costMicros
    const spender = spenders.get(call.userId) ?? { calls: 0, costMicros: 0 }
    spender.calls += 1
    spender.costMicros += call.costMicros
    spenders.set(call.userId, spender)
  }
  const toCredits = (micros: number) => (micros / MICROS) * funnel.creditsPerUsd

  // Each account's source, `direct` without one
  const sourceOf = new Map(funnel.sources.map((s) => [s.userId, s.source]))
  const sources = new Map<string, SourceMetrics>()
  const tally = (userId: string, field: 'signups' | 'firstCalls' | 'conversions') => {
    const source = sourceOf.get(userId) ?? 'direct'
    const row = sources.get(source) ?? { source, signups: 0, firstCalls: 0, conversions: 0 }
    row[field] += 1
    sources.set(source, row)
  }
  for (const u of cohort) tally(u.id, 'signups')
  for (const c of funnel.firstCalls) if (inRange(c.at)) tally(c.userId, 'firstCalls')
  for (const e of events) if (e.kind === 'subscribed') tally(e.userId, 'conversions')

  return {
    at: now,
    days,
    users: { total: users.length, verified: users.filter((u) => u.emailVerified).length, new: newUsers },
    subscriptions: { paying, trialing, pastDue, canceling, mrrUsd: Math.round(mrrCents) / 100 },
    usage: { calls: callCount, costUsd: costMicros / MICROS, activeUsers: active.size },
    series: [...buckets.values()].map(({ users: seen, ...day }) => ({ ...day, activeUsers: seen.size })),
    models: [...models.entries()]
      .map(([model, m]): ModelMetrics => ({ model, calls: m.calls, costUsd: m.costMicros / MICROS }))
      .sort((a, b) => b.costUsd - a.costUsd),
    funnel: {
      starterGrants: { total: funnel.grants.length, inRange: funnel.grants.filter((g) => inRange(g.createdAt)).length },
      starterCostUsd: starterMicros / MICROS,
      firstCalls: funnel.firstCalls.filter((c) => inRange(c.at)).length,
      signupToFirstCall: { medianHours: median(waits), buckets: bucket(waits, WAIT_BUCKETS), waiting: cohort.length - waits.length },
      checkoutsStarted: count((e) => e.kind === 'checkout_started'),
      switchesStarted: count((e) => e.kind === 'switch_started'),
      subscribed: count((e) => e.kind === 'subscribed'),
      starterToPro: count((e) => e.kind === 'subscribed' && e.fromStarter === true),
      monthlyToAnnual: count((e) => e.kind === 'plan_changed' && e.from === 'pro' && e.plan === 'pro_annual'),
      annualToMonthly: count((e) => e.kind === 'plan_changed' && e.from === 'pro_annual' && e.plan === 'pro'),
      labPacksGranted: count((e) => e.kind === 'lab_pack_granted'),
      labPacksRevoked: count((e) => e.kind === 'lab_pack_revoked'),
    },
    spend: {
      buckets: bucket(
        [...spenders.values()].map((s) => toCredits(s.costMicros)),
        SPEND_BUCKETS,
      ),
      top: [...spenders.entries()]
        .sort((a, b) => b[1].costMicros - a[1].costMicros)
        .slice(0, 10)
        .map(([userId, s]) => ({ userId, calls: s.calls, credits: toCredits(s.costMicros), costUsd: s.costMicros / MICROS })),
    },
    sources: [...sources.values()].sort((a, b) => b.signups - a.signups || b.conversions - a.conversions || a.source.localeCompare(b.source)),
    labSeats: [...(funnel.labSeats ?? [])].sort((a, b) => a.endsAt.localeCompare(b.endsAt) || a.userId.localeCompare(b.userId)),
  }
}

/** Accounts read per page from the Better Auth component. */
const USER_PAGE = 500

/**
 * Product metrics for the internal admin app in apps/admin, which calls this with the deployment's admin key. It
 * reads every account and the usage ledger for the range, which is fine while Dalliance is small. A query reads
 * at most 32,000 documents, so once the ledger nears that over 90 days, keep daily totals in their own table
 * instead. See docs/admin.md.
 */
export const overview = internalQuery({
  args: { days: v.union(...METRICS_RANGES.map((d) => v.literal(d))) },
  handler: async (ctx, { days }): Promise<Metrics> => {
    const now = Date.now()

    const users: MetricsUser[] = []
    let cursor: string | null = null
    for (;;) {
      const page: { page: { _id: string; createdAt: number; emailVerified: boolean }[]; isDone: boolean; continueCursor: string } =
        await ctx.runQuery(components.betterAuth.adapter.findMany, { model: 'user', paginationOpts: { cursor, numItems: USER_PAGE } })
      for (const user of page.page) users.push({ id: user._id, createdAt: user.createdAt, emailVerified: user.emailVerified })
      if (page.isDone) break
      cursor = page.continueCursor
    }

    const subs: MetricsSubscription[] = []
    for (const user of users) {
      const sub = await polar.getCurrentSubscription(ctx, { userId: user.id })
      if (sub) subs.push(sub)
    }

    // Rows land as calls finish, so creation time and `at` agree, and the built-in index covers the range
    const since = now - days * DAY_MS
    const calls = await ctx.db
      .query('usage')
      .withIndex('by_creation_time', (q) => q.gte('_creationTime', since))
      .collect()

    // One row per account at most, so these grow with accounts, not with use
    const everyGrant = await ctx.db.query('grants').collect()
    const grants = everyGrant.filter((g) => g.kind === 'starter')
    const labSeats: LabSeatMetrics[] = []
    for (const g of everyGrant) {
      const seat = g as LabSeat
      if (g.kind !== 'lab_pack' || seat.startsAt == null || seat.endsAt == null || !seatActive(seat, now)) continue
      const w = await seatWindow(ctx, seat, now)
      labSeats.push({
        userId: seat.userId,
        label: seat.label,
        startsAt: new Date(seat.startsAt).toISOString(),
        endsAt: new Date(seatEnd(seat)).toISOString(),
        spentCredits: toCredits(w.spentMicros),
        availableCredits: toCredits((w.allowanceMicros ?? 0) + w.carryMicros),
      })
    }
    const firstCalls: FunnelInput['firstCalls'] = []
    for (const user of users) {
      const first = await ctx.db
        .query('usage')
        .withIndex('by_user_at', (q) => q.eq('userId', user.id))
        .first()
      if (first) firstCalls.push({ userId: user.id, at: first.at })
    }
    const events = await ctx.db
      .query('funnelEvents')
      .withIndex('by_at', (q) => q.gte('at', since))
      .collect()

    const sources = (await ctx.db.query('signups').collect()).map(({ userId, source }) => ({ userId, source }))

    return summarize(days, now, users, subs, calls, { grants, events, firstCalls, sources, creditsPerUsd: creditsPerUsd(), labSeats })
  },
})
