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
  })
    .index('by_generation', ['generationId'])
    .index('by_user_at', ['userId', 'at']),
  /**
   * What a user spent in one billing period, kept as a running total so checking it reads one row. `periodStart` is
   * the subscription's period, or `starter` for calls on the Starter grant, so the two never mix.
   */
  spend: defineTable({
    userId: v.string(),
    periodStart: v.string(),
    costMicros: v.number(),
  }).index('by_user_period', ['userId', 'periodStart']),
  /**
   * Free credits granted outside a paid plan. Only `starter` for now: once per user and once per normalized email,
   * ever, and at most STARTER_GRANTS_PER_IP per IP in 30 days. The IP is kept only as a keyed hash.
   */
  grants: defineTable({
    userId: v.string(),
    kind: v.literal('starter'),
    credits: v.number(),
    emailKey: v.string(),
    ipHash: v.string(),
    createdAt: v.number(),
  })
    .index('by_user', ['userId', 'kind'])
    .index('by_email', ['emailKey', 'kind'])
    .index('by_ip', ['ipHash', 'createdAt']),
})
