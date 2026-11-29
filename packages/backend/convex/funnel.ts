import { DIRECT, sanitizeSource } from '@dalliance/shared/attribution'
import { v } from 'convex/values'
import { type MutationCtx, internalMutation } from './_generated/server'

// Server-side funnel events for the admin app's metrics. Nothing here comes from the desktop app: checkouts are
// recorded by the checkout action, subscriptions by Polar's webhooks. The app sends no telemetry. See docs/admin.md

const plan = v.union(v.literal('pro'), v.literal('pro_annual'))

/**
 * A new account's `signupSource`: where the browser that opened its first sign-in link first came from, or
 * `direct`. Written once, at creation; a later call never overwrites it.
 */
export const recordSignup = internalMutation({
  args: { userId: v.string(), source: v.union(v.string(), v.null()) },
  handler: async (ctx, { userId, source }) => {
    const seen = await ctx.db
      .query('signups')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .first()
    if (seen) return
    await ctx.db.insert('signups', { userId, source: sanitizeSource(source) ?? DIRECT, at: Date.now() })
  },
})

/** A user asked for a plan: a checkout opened, or a switch between monthly and annual. */
export const checkoutStarted = internalMutation({
  args: { userId: v.string(), plan, kind: v.union(v.literal('checkout'), v.literal('switch')) },
  handler: async (ctx, { userId, plan, kind }) => {
    await ctx.db.insert('funnelEvents', { kind: kind === 'switch' ? 'switch_started' : 'checkout_started', userId, plan, at: Date.now() })
  },
})

/** What a subscription webhook comes to, given the plan it was on before, if it was seen. Pure, so it's tested alone. */
export function subscriptionChange(
  before: string | null | undefined,
  after: string | null,
): { kind: 'subscribed'; plan: string } | { kind: 'plan_changed'; from: string; plan: string } | null {
  if (!after) return null
  if (before === undefined) return { kind: 'subscribed', plan: after }
  if (before && before !== after) return { kind: 'plan_changed', from: before, plan: after }
  return null
}

async function hadStarter(ctx: MutationCtx, userId: string) {
  const grant = await ctx.db
    .query('grants')
    .withIndex('by_user', (q) => q.eq('userId', userId).eq('kind', 'starter'))
    .first()
  return grant != null
}

/**
 * Notes a subscription webhook: the first time a subscription is seen it's a new subscriber, from Starter when the
 * account held a Starter grant; a later change of product is a plan change, like monthly to annual. Webhooks are
 * retried, so the last plan seen per subscription is kept and a repeat records nothing.
 */
export const subscriptionSeen = internalMutation({
  args: { subscriptionId: v.string(), userId: v.union(v.string(), v.null()), plan: v.union(v.string(), v.null()) },
  handler: async (ctx, { subscriptionId, userId, plan }) => {
    const seen = await ctx.db
      .query('subscriptionPlans')
      .withIndex('by_subscription', (q) => q.eq('subscriptionId', subscriptionId))
      .unique()
    const owner = userId ?? seen?.userId ?? null
    const change = subscriptionChange(seen ? seen.plan : undefined, plan)
    if (seen) {
      if (plan && seen.plan !== plan) await ctx.db.patch(seen._id, { plan })
    } else if (plan) await ctx.db.insert('subscriptionPlans', { subscriptionId, userId: owner, plan })
    if (!change || !owner) return
    const at = Date.now()
    if (change.kind === 'subscribed') await ctx.db.insert('funnelEvents', { kind: 'subscribed', userId: owner, plan: change.plan, fromStarter: await hadStarter(ctx, owner), at })
    else await ctx.db.insert('funnelEvents', { kind: 'plan_changed', userId: owner, plan: change.plan, from: change.from, at })
  },
})
