import { CLIENT_IP_HEADER, type CallCredits, type EffectivePlan, type LabPackView, type PlanUsage, type StarterView } from '@dalliance/shared/cloud'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { type MutationCtx, type QueryCtx, httpAction, internalMutation, internalQuery, query } from './_generated/server'
import { authComponent, fromWebsite } from './auth'
import { polar } from './billing'
import { type Ineligible, type LabSeat, activeSeat, hashIp, seatEnd, starterAvailable, starterCredits, starterGrant } from './grants'
import { type CreditWindow, type WindowedSubscription, carryInto, windowAt, windowsOf } from './windows'

const MICROS = 1_000_000

/**
 * Users see credits; the ledger keeps the gateway's real cost in millionths of a dollar. CREDITS_PER_USD says how
 * many credits a dollar of model cost uses, 100 unless set, so a credit is a cent.
 */
export function creditsPerUsd() {
  const rate = Number(process.env.CREDITS_PER_USD?.trim())
  return Number.isFinite(rate) && rate > 0 ? rate : 100
}

/** Credits for a cost in millionths of a dollar. */
export const toCredits = (micros: number) => (micros / MICROS) * creditsPerUsd()

/**
 * The credits each plan includes per credit window, from POLAR_<PLAN>_CREDITS on the deployment: per billing period
 * for `pro`, per month for `pro_annual`. Unset means none.
 */
export function planCredits(planKey: string | undefined) {
  const raw = planKey ? process.env[`POLAR_${planKey.toUpperCase()}_CREDITS`]?.trim() : undefined
  const credits = raw ? Number(raw) : NaN
  return Number.isFinite(credits) && credits > 0 ? credits : null
}

/** A plan's credits as the model cost they cover, in millionths of a dollar, which is what the ledger compares. */
function allowanceMicros(planKey: string | undefined) {
  const credits = planCredits(planKey)
  return credits == null ? null : creditsToMicros(credits)
}

/** Credits as the model cost they cover, in millionths of a dollar. */
const creditsToMicros = (credits: number) => Math.round((credits / creditsPerUsd()) * MICROS)

/**
 * The most credits an annual plan's window can hold, its own and what it carried in together:
 * `ROLLOVER_CAP_CREDITS`, 2,000 unless set.
 */
export function rolloverCapCredits() {
  const raw = Number(process.env.ROLLOVER_CAP_CREDITS?.trim())
  return Number.isFinite(raw) && raw >= 0 && process.env.ROLLOVER_CAP_CREDITS?.trim() ? raw : 2000
}

/** "April 30", in UTC, which is what Convex runs in, so tests on any machine agree. */
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** The `spend` row's period for calls on the Starter grant. Never a date, so it never meets a subscription's period. */
export const STARTER_PERIOD = 'starter'

const spendRow = (ctx: QueryCtx, userId: string, periodStart: string) =>
  ctx.db
    .query('spend')
    .withIndex('by_user_period', (q) => q.eq('userId', userId).eq('periodStart', periodStart))
    .unique()

async function spentMicros(ctx: QueryCtx, userId: string, periodStart: string) {
  return (await spendRow(ctx, userId, periodStart))?.costMicros ?? 0
}

/** What the credit check needs from a subscription. */
export type SubscriptionFacts = WindowedSubscription & { status: string; productKey?: string | null }

/** Where a paid plan's current credit window stands, in millionths of a dollar. */
export interface PaidWindow {
  window: CreditWindow
  /** The window's `spend` row key. */
  key: string
  /** The plan's own credits for the window. Null when they aren't set up. */
  allowanceMicros: number | null
  /** Carried in from the window before. Always 0 on a monthly plan. */
  carryMicros: number
  spentMicros: number
  /** False while an annual window's carry is only computed, not stored yet. */
  stored: boolean
}

/**
 * The paid plan's current window. An annual window's carry is read from its `spend` row once stored; until then
 * it's rolled forward, read-only, from the latest window whose carry is stored, or the year's first.
 */
export async function paidWindow(ctx: QueryCtx, userId: string, sub: SubscriptionFacts, now: number): Promise<PaidWindow> {
  return windowState(ctx, userId, sub, allowanceMicros(sub.productKey ?? undefined), creditsToMicros(rolloverCapCredits()), (start) => start, now)
}

/** The `spend` key of a Lab Pack seat's window: the seat's id and the window's start, so it never meets another plan's. */
export const seatPeriod = (seat: Pick<LabSeat, '_id'>, windowStart: string) => `lab:${seat._id}:${windowStart}`

/** A seat as the windows see it: a year of monthly windows from its start, ending with the seat. */
export const seatWindows = (seat: LabSeat): WindowedSubscription => ({
  recurringInterval: 'year',
  currentPeriodStart: new Date(seat.startsAt).toISOString(),
  currentPeriodEnd: new Date(seat.endsAt).toISOString(),
})

/** A Lab Pack seat's current window: the same monthly windows and capped carry as Pro Annual, from the seat's start. */
export function seatWindow(ctx: QueryCtx, seat: LabSeat, now: number): Promise<PaidWindow> {
  return windowState(ctx, seat.userId, seatWindows(seat), creditsToMicros(seat.credits), creditsToMicros(seat.capCredits), (start) => seatPeriod(seat, start), now)
}

async function windowState(
  ctx: QueryCtx,
  userId: string,
  sub: WindowedSubscription,
  allowance: number | null,
  capMicros: number,
  key: (start: string) => string,
  now: number,
): Promise<PaidWindow & { key: string }> {
  const window = windowAt(sub, now)
  const row = await spendRow(ctx, userId, key(window.start))
  const spent = row?.costMicros ?? 0
  const at = { window, key: key(window.start), allowanceMicros: allowance, spentMicros: spent }
  if (!window.annual || window.index === 0) return { ...at, carryMicros: 0, stored: true }
  if (row?.carryMicros != null) return { ...at, carryMicros: row.carryMicros, stored: true }
  const windows = windowsOf(sub)
  // The year's earlier windows, newest first, until one has its carry stored
  const spentBefore = new Map<number, number>()
  let from = { index: 0, carry: 0 }
  for (let i = window.index - 1; i >= 1; i--) {
    const earlier = await spendRow(ctx, userId, key(windows[i].start))
    spentBefore.set(i, earlier?.costMicros ?? 0)
    if (earlier?.carryMicros != null) {
      from = { index: i, carry: earlier.carryMicros }
      break
    }
  }
  if (from.index === 0) spentBefore.set(0, await spentMicros(ctx, userId, key(windows[0].start)))
  const carry = carryInto({ to: window.index, from, allowance: allowance ?? 0, cap: capMicros, spent: (i) => spentBefore.get(i) ?? 0 })
  return { ...at, carryMicros: carry, stored: false }
}

/** An active or trialing subscription runs on its plan. Anything else, or none, runs on Starter. */
export const paying = (sub: SubscriptionFacts | null | undefined): sub is SubscriptionFacts => sub?.status === 'active' || sub?.status === 'trialing'


export const STARTER_NOT_AVAILABLE = "This account can't get free credits. Upgrade to Pro in Settings > Plan to run prompts."
export const STARTER_NOT_READY = "Free credits couldn't be set up just now. Try again in a moment, or upgrade to Pro in Settings > Plan."
export const starterUsed = (credits: number) => `You've used your ${Math.round(credits).toLocaleString('en-US')} free credits. Upgrade to Pro in Settings > Plan to keep running prompts.`

export type Verdict =
  | { ok: true; plan: EffectivePlan; remainingMicros: number }
  /** `claim`: no Starter grant yet. The caller tries to issue one and asks again; the message stands if it can't. */
  | { ok: false; plan: EffectivePlan; status: 402 | 503; message: string; claim?: true }
/** A verdict, and whether an annual window's carry still has to be stored. The caller stores it and asks again. */
export type Allowance = Verdict & { openWindow?: true }

/** Why an account without a usable plan can't run prompts, given the subscription it has, if any. */
function noPlan(sub: SubscriptionFacts | null, otherwise: string): string {
  if (sub?.status === 'past_due') return 'The last payment for your plan failed. Update the card in Settings > Plan.'
  if (sub) return 'Your plan has ended. Subscribe again in Settings > Plan.'
  return otherwise
}

/**
 * The credit check, from facts already read. An active or trialing plan works on its period's credits, as before
 * Starter. Anything else falls back to the Starter grant: its credits less what Starter calls spent, which is
 * kept apart from any paid period. Pure, so every case is tested without a database.
 */
export function decide(input: {
  sub: SubscriptionFacts | null
  /**
   * A running Lab Pack seat's window, in millionths of a dollar: its allowance and carry together, and its spend.
   * Checked first: a seat runs as Pro, and Polar and Starter wait untouched while it does.
   */
  lab?: { limitMicros: number; spentMicros: number; window: CreditWindow; label: string } | null
  /**
   * The paid plan's current window, in millionths of a dollar: the plan's allowance and carry together, and its
   * spend. Only read when paying.
   */
  paid: { limitMicros: number | null; spentMicros: number; window?: CreditWindow }
  /** The Starter grant, or null when there isn't one yet. */
  starter: { credits: number; limitMicros: number; spentMicros: number } | null
}): Verdict {
  const { sub, paid, starter, lab } = input
  if (lab) {
    if (lab.spentMicros < lab.limitMicros) return { ok: true, plan: 'pro', remainingMicros: lab.limitMicros - lab.spentMicros }
    const resets = lab.window.end ? ` They reset on ${day(lab.window.end)}.` : ''
    return { ok: false, plan: 'pro', status: 402, message: `You've used this month's ${lab.label} Lab Pack credits.${resets}` }
  }
  if (paying(sub)) {
    if (paid.limitMicros == null) return { ok: false, plan: 'pro', status: 503, message: "Credits aren't set up for this plan yet." }
    if (paid.spentMicros >= paid.limitMicros) {
      // 402, not 429: a rate limit gets retried, and waiting won't help here
      if (paid.window?.annual) {
        const resets = paid.window.end ? ` They reset on ${day(paid.window.end)}.` : ''
        return { ok: false, plan: 'pro', status: 402, message: `You've used this month's credits.${resets}` }
      }
      const renews = sub.currentPeriodEnd ? ` It renews on ${day(sub.currentPeriodEnd)}.` : ''
      return { ok: false, plan: 'pro', status: 402, message: `You've used this period's credits.${renews}` }
    }
    return { ok: true, plan: 'pro', remainingMicros: paid.limitMicros - paid.spentMicros }
  }
  if (!starter) return { ok: false, plan: 'starter', status: 402, message: noPlan(sub, STARTER_NOT_AVAILABLE), claim: true }
  if (starter.spentMicros < starter.limitMicros) return { ok: true, plan: 'starter', remainingMicros: starter.limitMicros - starter.spentMicros }
  return { ok: false, plan: 'starter', status: 402, message: noPlan(sub, starterUsed(starter.credits)) }
}

/** After a claim that issued nothing: the refusal to send. A missing IP is ours to fix, so it says to try again. */
export function refusalAfterClaim(verdict: Verdict, reason: Ineligible, hasSubscription: boolean): Verdict {
  if (verdict.ok) return verdict
  if (reason === 'no_ip' && !hasSubscription) return { ok: false, plan: 'starter', status: 503, message: STARTER_NOT_READY }
  return { ok: false, plan: verdict.plan, status: verdict.status, message: verdict.message }
}

/**
 * Whether a user may make another model call: an active plan with credits left in its current window, or else
 * Starter credits left. One call can run past the line, so a window can end slightly over; the next call is the
 * one that's refused.
 */
export const allowance = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<Allowance> => {
    const now = Date.now()
    const seat = await activeSeat(ctx, userId, now)
    if (seat) {
      const w = await seatWindow(ctx, seat, now)
      const verdict = decide({
        sub: null,
        paid: { limitMicros: null, spentMicros: 0 },
        starter: null,
        lab: { limitMicros: (w.allowanceMicros ?? 0) + w.carryMicros, spentMicros: w.spentMicros, window: w.window, label: seat.label },
      })
      return w.stored ? verdict : { ...verdict, openWindow: true }
    }
    const sub = await polar.getCurrentSubscription(ctx, { userId })
    const grant = paying(sub) ? null : await starterGrant(ctx, userId)
    const paid = paying(sub) ? await paidWindow(ctx, userId, sub, now) : null
    const verdict = decide({
      sub,
      paid: paid
        ? { limitMicros: paid.allowanceMicros == null ? null : paid.allowanceMicros + paid.carryMicros, spentMicros: paid.spentMicros, window: paid.window }
        : { limitMicros: null, spentMicros: 0 },
      starter: grant && { credits: grant.credits, limitMicros: creditsToMicros(grant.credits), spentMicros: await spentMicros(ctx, userId, STARTER_PERIOD) },
    })
    return paid && !paid.stored ? { ...verdict, openWindow: true } : verdict
  },
})

/**
 * Stores the carry into the user's current annual window, on the window's first touch. Idempotent: a window whose
 * carry is stored is left alone, and the carry is worked out from the same rows every time.
 */
export const openWindow = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const now = Date.now()
    const seat = await activeSeat(ctx, userId, now)
    const sub = seat ? null : await polar.getCurrentSubscription(ctx, { userId })
    const w = seat ? await seatWindow(ctx, seat, now) : paying(sub) ? await paidWindow(ctx, userId, sub, now) : null
    if (!w || w.stored) return
    await storeCarry(ctx, userId, w.key, w.carryMicros)
  },
})

async function storeCarry(ctx: MutationCtx, userId: string, periodStart: string, carryMicros: number) {
  const row = await spendRow(ctx, userId, periodStart)
  if (row) {
    if (row.carryMicros == null) await ctx.db.patch(row._id, { carryMicros })
  } else await ctx.db.insert('spend', { userId, periodStart, costMicros: 0, carryMicros })
}

/** The plan a user's calls run on, for the model list. */
export const planOf = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<EffectivePlan> =>
    (await activeSeat(ctx, userId)) || paying(await polar.getCurrentSubscription(ctx, { userId })) ? 'pro' : 'starter',
})

/** The user's Starter credits for the app: issued, still to claim, or not for this account. */
async function starterView(ctx: QueryCtx, user: { _id: string; email: string; emailVerified: boolean }): Promise<StarterView> {
  const spentCredits = toCredits(await spentMicros(ctx, user._id, STARTER_PERIOD))
  const grant = await starterGrant(ctx, user._id)
  if (grant) return { state: 'granted', credits: grant.credits, spentCredits }
  if (await starterAvailable(ctx, user)) return { state: 'available', credits: starterCredits(), spentCredits }
  return { state: 'unavailable', credits: 0, spentCredits }
}

/** The effective plan and its credits, for `billing:status`. Pro shows this period's; Starter its grant's. */
export async function planStatus(ctx: QueryCtx, user: { _id: string; email: string; emailVerified: boolean }) {
  const now = Date.now()
  const sub = await polar.getCurrentSubscription(ctx, { userId: user._id })
  const starter = await starterView(ctx, user)
  const seat = await activeSeat(ctx, user._id, now)
  if (seat) {
    const w = await seatWindow(ctx, seat, now)
    const usage: PlanUsage = { spentCredits: toCredits(w.spentMicros), planCredits: seat.credits, carryCredits: toCredits(w.carryMicros), resetsAt: w.window.end }
    const labPack: LabPackView = {
      label: seat.label,
      startsAt: new Date(seat.startsAt).toISOString(),
      endsAt: new Date(seatEnd(seat)).toISOString(),
      rolloverCap: seat.capCredits,
    }
    return { sub, plan: 'pro' as const, usage, starter, labPack }
  }
  if (paying(sub)) {
    const paid = await paidWindow(ctx, user._id, sub, Date.now())
    const usage: PlanUsage = {
      spentCredits: toCredits(paid.spentMicros),
      planCredits: planCredits(sub.productKey),
      carryCredits: toCredits(paid.carryMicros),
      resetsAt: paid.window.annual ? paid.window.end : null,
    }
    return { sub, plan: 'pro' as const, usage, starter, labPack: null }
  }
  const usage: PlanUsage | null = starter.state === 'unavailable' ? null : { spentCredits: starter.spentCredits, planCredits: starter.credits }
  return { sub, plan: 'starter' as const, usage, starter, labPack: null }
}

/**
 * The `spend` period a call counts toward. The proxy says which plan it authorized the call on: a Starter call
 * counts toward the grant, a Pro call toward a running Lab Pack seat's window, or else the subscription's current
 * credit window, which on a monthly plan is its billing period. A report without a plan, from a proxy older than Starter, goes by the subscription now.
 */
export function spendPeriod(plan: EffectivePlan | undefined, sub: SubscriptionFacts | null, now = Date.now(), seat: LabSeat | null = null) {
  if (plan === 'starter') return STARTER_PERIOD
  // A running seat takes every Pro call, ahead of any subscription
  if (seat) return seatPeriod(seat, windowAt(seatWindows(seat), now).start)
  if (plan === 'pro') return sub ? windowAt(sub, now).start : 'none'
  return paying(sub) ? windowAt(sub, now).start : STARTER_PERIOD
}

/** Adds one call's cost to the ledger and the period's total. Idempotent on the generation id, so a retry can't bill twice. */
export const record = internalMutation({
  args: {
    userId: v.string(),
    generationId: v.string(),
    model: v.string(),
    costUsd: v.number(),
    plan: v.optional(v.union(v.literal('starter'), v.literal('pro'))),
  },
  handler: async (ctx, { userId, generationId, model, costUsd, plan }) => {
    if (!(costUsd >= 0) || !Number.isFinite(costUsd)) throw new Error('Cost must be a non-negative number')
    const seen = await ctx.db
      .query('usage')
      .withIndex('by_generation', (q) => q.eq('generationId', generationId))
      .unique()
    if (seen) return
    const costMicros = Math.round(costUsd * MICROS)
    // Calls count toward the period they were made in, even when the webhook for a renewal lands later
    const now = Date.now()
    const periodStart = spendPeriod(plan, await polar.getCurrentSubscription(ctx, { userId }), now, await activeSeat(ctx, userId, now))
    await ctx.db.insert('usage', { userId, generationId, model, costMicros, at: Date.now(), plan: periodStart === STARTER_PERIOD ? 'starter' : 'pro' })
    const row = await ctx.db
      .query('spend')
      .withIndex('by_user_period', (q) => q.eq('userId', userId).eq('periodStart', periodStart))
      .unique()
    if (row) await ctx.db.patch(row._id, { costMicros: row.costMicros + costMicros })
    else await ctx.db.insert('spend', { userId, periodStart, costMicros })
  },
})

/** More than a run of the app ever makes: 24 agent steps and a title. */
export const MAX_CREDIT_IDS = 100

/**
 * What some of the signed-in user's calls cost, in credits, for the app's Show costs setting. The app sends the
 * generation ids of one run. A row lands a few seconds after its call ends, so an id without one is left out and
 * the app keeps counting; the query is live, so the answer grows as rows land. Rows of other users are left out
 * too, whatever ids are sent. Null when signed out.
 */
export const credits = query({
  args: { generationIds: v.array(v.string()) },
  handler: async (ctx, { generationIds }): Promise<CallCredits[] | null> => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const found: CallCredits[] = []
    for (const generationId of new Set(generationIds.slice(0, MAX_CREDIT_IDS))) {
      const row = await ctx.db
        .query('usage')
        .withIndex('by_generation', (q) => q.eq('generationId', generationId))
        .unique()
      if (row && row.userId === user._id) found.push({ generationId, credits: toCredits(row.costMicros) })
    }
    return found
  },
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/**
 * The cloud site's model proxy asks here before each call, with the caller's Convex JWT. `?check=account` only
 * checks the sign-in, for the model list. The answer says who to bill and on which plan, so the proxy never trusts
 * the app for either.
 *
 * An account on Starter without a grant yet claims one here, on its first model call. This is the one place that
 * knows the caller's real IP: the proxy sets CLIENT_IP_HEADER from Vercel's x-real-ip, and only a request carrying
 * AUTH_PROXY_SECRET gets this far. The IP is hashed before it's stored.
 */
export const authorize = httpAction(async (ctx, request) => {
  if (!fromWebsite(request)) return new Response('Not found', { status: 404 })
  // A token Convex can't validate throws. That's a signed-out caller, not a server error
  const user = await authComponent.safeGetAuthUser(ctx).catch(() => null)
  if (!user) return json(401, { ok: false, message: 'Sign in to Dalliance to run prompts.' })
  if (new URL(request.url).searchParams.get('check') === 'account') {
    return json(200, { ok: true, userId: user._id, plan: await ctx.runQuery(internal.usage.planOf, { userId: user._id }) })
  }
  let verdict: Verdict = await ctx.runQuery(internal.usage.allowance, { userId: user._id })
  // The first call in an annual plan's new window stores what carried into it
  if ('openWindow' in verdict && verdict.openWindow) {
    await ctx.runMutation(internal.usage.openWindow, { userId: user._id })
    verdict = await ctx.runQuery(internal.usage.allowance, { userId: user._id })
  }
  if (!verdict.ok && verdict.claim) {
    const ipHash = await hashIp(request.headers.get(CLIENT_IP_HEADER))
    const claimed = await ctx.runMutation(internal.grants.claimStarter, { userId: user._id, email: user.email, emailVerified: user.emailVerified, ipHash })
    if (claimed.granted) verdict = await ctx.runQuery(internal.usage.allowance, { userId: user._id })
    else {
      const sub = await polar.getCurrentSubscription(ctx, { userId: user._id })
      verdict = refusalAfterClaim(verdict, claimed.reason, sub != null)
    }
  }
  if (verdict.ok) return json(200, { ok: true, userId: user._id, plan: verdict.plan })
  return json(verdict.status, { ok: false, plan: verdict.plan, message: verdict.message })
})

const PLANS: readonly unknown[] = ['starter', 'pro']

/** The proxy reports a finished call's cost here. Only the cloud site can, and it names the user and plan it authorized. */
export const report = httpAction(async (ctx, request) => {
  if (!fromWebsite(request)) return new Response('Not found', { status: 404 })
  const body = (await request.json()) as { userId?: unknown; generationId?: unknown; model?: unknown; costUsd?: unknown; plan?: unknown }
  if (typeof body.userId !== 'string' || typeof body.generationId !== 'string' || typeof body.model !== 'string' || typeof body.costUsd !== 'number')
    return json(400, { ok: false })
  if (body.plan !== undefined && !PLANS.includes(body.plan)) return json(400, { ok: false })
  await ctx.runMutation(internal.usage.record, {
    userId: body.userId,
    generationId: body.generationId,
    model: body.model,
    costUsd: body.costUsd,
    plan: body.plan as EffectivePlan | undefined,
  })
  return json(200, { ok: true })
})
