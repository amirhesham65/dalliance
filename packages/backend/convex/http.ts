import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import type { ActionCtx } from './_generated/server'
import { authComponent, createAuth } from './auth'
import { planKeyOf, polar, webhookUser } from './billing'
import { authorize, report } from './usage'

const http = httpRouter()

// Serves Better Auth under /api/auth on the deployment's .convex.site URL. The cloud site proxies to it.
authComponent.registerRoutes(http, createAuth)

// Polar's webhooks, straight to Convex. Each one is checked against POLAR_WEBHOOK_SECRET before it's stored. A
// subscription's also lands in the funnel metrics: a new subscriber, or a change of plan
const seen = async (ctx: Pick<ActionCtx, 'runMutation'>, data: Parameters<typeof webhookUser>[0] & { id: string; productId: string }) => {
  await ctx.runMutation(internal.funnel.subscriptionSeen, { subscriptionId: data.id, userId: webhookUser(data), plan: planKeyOf(data.productId) })
}
polar.registerRoutes(http, {
  path: '/polar/events',
  events: {
    'subscription.created': (ctx, event) => seen(ctx, event.data),
    'subscription.updated': (ctx, event) => seen(ctx, event.data),
  },
})

// The cloud site's model proxy: may this user make a call, and what did it cost. Both need AUTH_PROXY_SECRET
http.route({ path: '/gateway/authorize', method: 'POST', handler: authorize })
http.route({ path: '/gateway/report', method: 'POST', handler: report })

export default http
