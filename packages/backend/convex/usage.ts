import { CLIENT_IP_HEADER, type CallCredits, type EffectivePlan, type PlanUsage, type StarterView } from '@dalliance/shared/cloud'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { type QueryCtx, httpAction, internalMutation, internalQuery, query } from './_generated/server'
import { authComponent, fromWebsite } from './auth'
import { polar } from './billing'
import { type Ineligible, hashIp, starterAvailable, starterCredits, starterGrant } from './grants'

const MICROS = 1_000_000

/**
 * Users see credits; the ledger keeps the gateway's real cost in millionths of a dollar. CREDITS_PER_USD says how
 * many credits a dollar of model cost uses, 100 unless set, so a credit is a cent.
 */
function creditsPerUsd() {
  const rate = Number(process.env.CREDITS_PER_USD?.trim())
  return Number.isFinite(rate) && rate > 0 ? rate : 100
}

/** Credits for a cost in millionths of a dollar. */
export const toCredits = (micros: number) => (micros / MICROS) * creditsPerUsd()

/** The credits each plan includes per billing period, from POLAR_<PLAN>_CREDITS on the deployment. Unset means none. */
export function planCredits(planKey: string | undefined) {
  const raw = planKey ? process.env[`POLAR_${planKey.toUpperCase()}_CREDITS`]?.trim() : undefined
  const credits = raw ? Number(raw) : NaN
  return Number.isFinite(credits) && credits > 0 ? credits : null
}

/** A plan's credits as the model cost they cover, in millionths of a dollar, which is what the ledger compares. */
function allowanceMicros(planKey: string | undefined) {
  const credits = planCredits(planKey)
  return credits == null ? null : Math.round((credits / creditsPerUsd()) * MICROS)
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'long' })

/** The `spend` row's period for calls on the Starter grant. Never a date, so it never meets a subscription's period. */
export const STARTER_PERIOD = 'starter'

async function spentMicros(ctx: QueryCtx, userId: string, periodStart: string) {
  const row = await ctx.db
    .query('spend')
    .withIndex('by_user_period', (q) => q.eq('userId', userId).eq('periodStart', periodStart))
    .unique()
  return row?.costMicros ?? 0
}

/** What the credit check needs from a subscription. */
export type SubscriptionFacts = { status: string; productKey?: string | null; currentPeriodStart: string; currentPeriodEnd?: string | null }

/** An active or trialing subscription runs on its plan. Anything else, or none, runs on Starter. */
export const paying = (sub: SubscriptionFacts | null | undefined): sub is SubscriptionFacts => sub?.status === 'active' || sub?.status === 'trialing'


export const STARTER_NOT_AVAILABLE = "This account can't get free credits. Upgrade to Pro in Settings > Plan to run prompts."
export const STARTER_NOT_READY = "Free credits couldn't be set up just now. Try again in a moment, or upgrade to Pro in Settings > Plan."
export const starterUsed = (credits: number) => `You've used your ${Math.round(credits).toLocaleString('en-US')} free credits. Upgrade to Pro in Settings > Plan to keep running prompts.`

export type Verdict =
  | { ok: true; plan: EffectivePlan; remainingMicros: number }
  /** `claim`: no Starter grant yet. The caller tries to issue one and asks again; the message stands if it can't. */
  | { ok: false; plan: EffectivePlan; status: 402 | 503; message: string; claim?: true }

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
  /** The paid plan's allowance and this period's spend, in millionths of a dollar. Only read when paying. */
  paid: { limitMicros: number | null; spentMicros: number }
  /** The Starter grant, or null when there isn't one yet. */
  starter: { credits: number; limitMicros: number; spentMicros: number } | null
}): Verdict {
  const { sub, paid, starter } = input
  if (paying(sub)) {
    if (paid.limitMicros == null) return { ok: false, plan: 'pro', status: 503, message: "Credits aren't set up for this plan yet." }
    if (paid.spentMicros >= paid.limitMicros) {
      const renews = sub.currentPeriodEnd ? ` It renews on ${day(sub.currentPeriodEnd)}.` : ''
      // 402, not 429: a rate limit gets retried, and waiting won't help here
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

/** Credits as the model cost they cover, in millionths of a dollar. */
const creditsToMicros = (credits: number) => Math.round((credits / creditsPerUsd()) * MICROS)

/**
 * Whether a user may make another model call: an active plan with credits left this period, or else Starter
 * credits left. One call can run past the line, so a period can end slightly over; the next call is the one that's
 * refused.
 */
export const allowance = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<Verdict> => {
    const sub = await polar.getCurrentSubscription(ctx, { userId })
    const grant = paying(sub) ? null : await starterGrant(ctx, userId)
    return decide({
      sub,
      paid: { limitMicros: allowanceMicros(sub?.productKey), spentMicros: paying(sub) ? await spentMicros(ctx, userId, sub.currentPeriodStart) : 0 },
      starter: grant && { credits: grant.credits, limitMicros: creditsToMicros(grant.credits), spentMicros: await spentMicros(ctx, userId, STARTER_PERIOD) },
    })
  },
})

/** The plan a user's calls run on, for the model list. */
export const planOf = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<EffectivePlan> => (paying(await polar.getCurrentSubscription(ctx, { userId })) ? 'pro' : 'starter'),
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
  const sub = await polar.getCurrentSubscription(ctx, { userId: user._id })
  const starter = await starterView(ctx, user)
  if (paying(sub)) {
    const usage: PlanUsage = { spentCredits: toCredits(await spentMicros(ctx, user._id, sub.currentPeriodStart)), planCredits: planCredits(sub.productKey) }
    return { sub, plan: 'pro' as const, usage, starter }
  }
  const usage: PlanUsage | null = starter.state === 'unavailable' ? null : { spentCredits: starter.spentCredits, planCredits: starter.credits }
  return { sub, plan: 'starter' as const, usage, starter }
}

/**
 * The `spend` period a call counts toward. The proxy says which plan it authorized the call on: a Starter call
 * counts toward the grant, a Pro call toward the subscription's current period. A report without a plan, from a
 * proxy older than Starter, goes by the subscription now.
 */
export function spendPeriod(plan: EffectivePlan | undefined, sub: SubscriptionFacts | null) {
  if (plan === 'starter') return STARTER_PERIOD
  if (plan === 'pro') return sub?.currentPeriodStart ?? 'none'
  return paying(sub) ? sub.currentPeriodStart : STARTER_PERIOD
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
    await ctx.db.insert('usage', { userId, generationId, model, costMicros, at: Date.now() })
    // Calls count toward the period they were made in, even when the webhook for a renewal lands later
    const periodStart = spendPeriod(plan, await polar.getCurrentSubscription(ctx, { userId }))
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
  let verdict = await ctx.runQuery(internal.usage.allowance, { userId: user._id })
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
