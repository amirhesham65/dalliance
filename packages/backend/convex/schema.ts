import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  /** One row per model call through the gateway, as the cloud site recorded it. Costs are in millionths of a dollar. */
  usage: defineTable({
    userId: v.string(),
    generationId: v.string(),
    model: v.string(),
    costMicros: v.number(),
    at: v.number(),
    /** The plan the call ran on. Unset on calls recorded before Starter. */
    plan: v.optional(v.union(v.literal('starter'), v.literal('pro'))),
  })
    .index('by_generation', ['generationId'])
    .index('by_user_at', ['userId', 'at']),
  /**
   * What a user spent in one credit window, kept as a running total so checking it reads one row. `periodStart` is
   * the window's start: a monthly plan's billing period, an annual plan's month, or `starter` for calls on the
   * Starter grant, so they never mix.
   */
  spend: defineTable({
    userId: v.string(),
    periodStart: v.string(),
    costMicros: v.number(),
    /**
     * On an annual plan's monthly window: what carried in from the window before, in millionths of a dollar like
     * the spend. Stored on the window's first touch. Unset on monthly periods and Starter.
     */
    carryMicros: v.optional(v.number()),
  }).index('by_user_period', ['userId', 'periodStart']),
  /**
   * Credits granted outside Polar. `starter`: free credits once per user and once per normalized email, ever, and at
   * most STARTER_GRANTS_PER_IP per IP in 30 days; the IP is kept only as a keyed hash. `lab_pack`: a seat in a Lab
   * Pack, granted and revoked by hand with `npx convex run`, that runs as Pro for up to a year.
   */
  grants: defineTable({
    userId: v.string(),
    kind: v.union(v.literal('starter'), v.literal('lab_pack')),
    /** Starter: the one-time credits. Lab Pack: the credits each monthly window holds. */
    credits: v.number(),
    emailKey: v.string(),
    /** Starter only: the keyed hash of the IP that claimed it. */
    ipHash: v.optional(v.string()),
    createdAt: v.number(),
    /** Lab Pack only: the seat's label, like the lab or org, its rollover cap in credits, and when it runs, in ms. */
    label: v.optional(v.string()),
    capCredits: v.optional(v.number()),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    /** Lab Pack only: set when the seat was ended early. */
    revokedAt: v.optional(v.number()),
  })
    .index('by_user', ['userId', 'kind'])
    .index('by_email', ['emailKey', 'kind'])
    .index('by_ip', ['ipHash', 'createdAt']),
  /**
   * Server-side funnel events for the admin app: a checkout or a plan switch asked for, a new subscriber, a change
   * of plan. Written by the checkout action and Polar's webhooks only; the app sends nothing.
   */
  funnelEvents: defineTable({
    kind: v.union(
      v.literal('checkout_started'),
      v.literal('switch_started'),
      v.literal('subscribed'),
      v.literal('plan_changed'),
      v.literal('lab_pack_granted'),
      v.literal('lab_pack_revoked'),
    ),
    userId: v.string(),
    /** The plan key asked for or now held, or `lab_pack`. On a Lab Pack event, `from` holds the seat's label. */
    plan: v.string(),
    /** On `plan_changed`, the plan before. */
    from: v.optional(v.string()),
    /** On `subscribed`, whether the account held a Starter grant: a Starter to Pro conversion. */
    fromStarter: v.optional(v.boolean()),
    at: v.number(),
  }).index('by_at', ['at']),
  /**
   * Where each account came from, its `signupSource`: a short code like `li`, a referring host, or `direct`. Set
   * once when the account is created through the cloud site's email sign-in, from the website's first-party
   * attribution cookie; never overwritten, never taken from the app. An account without a row counts as `direct`.
   */
  signups: defineTable({
    userId: v.string(),
    source: v.string(),
    at: v.number(),
  }).index('by_user', ['userId']),
  /** The last plan seen per Polar subscription, so a webhook can tell a new subscriber and a plan change from a repeat. */
  subscriptionPlans: defineTable({
    subscriptionId: v.string(),
    userId: v.union(v.string(), v.null()),
    plan: v.string(),
  }).index('by_subscription', ['subscriptionId']),
})
