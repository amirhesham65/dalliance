import type { GenericCtx } from '@convex-dev/better-auth'
import { Polar } from '@convex-dev/polar'
import type { BillingStatus, PlanKey, PlanOption } from '@dalliance/shared/cloud'
import { ConvexError, v } from 'convex/values'
import { components, internal } from './_generated/api'
import type { DataModel } from './_generated/dataModel'
import { action, internalAction, query } from './_generated/server'
import { authComponent } from './auth'
import { planCredits, planStatus, rolloverCapCredits } from './usage'

const env = (name: string) => process.env[name]?.trim() || undefined

/** The plans the app offers, by key. Each maps to a Polar product id set on the deployment. */
const PLANS: Record<PlanKey, string> = { pro: env('POLAR_PRODUCT_PRO') ?? '', pro_annual: env('POLAR_PRODUCT_PRO_ANNUAL') ?? '' }

const production = env('POLAR_SERVER') === 'production'

/** The plan key behind a Polar product id, or null for a product that isn't one of ours. */
export const planKeyOf = (productId: string | null | undefined): PlanKey | null =>
  (Object.entries(PLANS) as [PlanKey, string][]).find(([, id]) => id && id === productId)?.[0] ?? null

/**
 * The user a subscription webhook is about: the `userId` our checkout put in its metadata, which Polar copies onto
 * the subscription, or the customer's, which the component sets when it creates one.
 */
export function webhookUser(data: { metadata?: unknown; customer?: { metadata?: unknown; externalId?: string | null } | null }): string | null {
  const from = (m: unknown) => (m && typeof m === 'object' && typeof (m as { userId?: unknown }).userId === 'string' ? (m as { userId: string }).userId : null)
  return from(data.metadata) ?? from(data.customer?.metadata) ?? data.customer?.externalId ?? null
}

/** The signed-in user, for billing. Throws when there's none. */
async function billingUser(ctx: GenericCtx<DataModel>) {
  const user = await authComponent.safeGetAuthUser(ctx)
  if (!user) throw new ConvexError('Sign in to manage a plan.')
  // Polar links a new customer to an existing one with the same email, and so to its billing portal.
  // Only a verified email may claim that. Signing in by email link verifies every address; this guards the rest
  if (production && !user.emailVerified) throw new ConvexError('Verify your email before subscribing.')
  return { userId: user._id, email: user.email }
}

// Reads POLAR_ORGANIZATION_TOKEN, POLAR_WEBHOOK_SECRET and POLAR_SERVER from the deployment
export const polar = new Polar<DataModel, typeof PLANS>(components.polar, {
  products: PLANS,
  // The component types its context loosely. It's the same object Better Auth reads
  getUserInfo: (ctx) => billingUser(ctx as GenericCtx<DataModel>),
})

const site = () => {
  const url = env('SITE_URL')
  if (!url) throw new ConvexError('SITE_URL is not set on this deployment.')
  return url.replace(/\/$/, '')
}

/** "$20 / month" from a Polar price in cents. */
function priceLabel(amount: number | null | undefined, currency: string | null | undefined, interval: string | null | undefined) {
  if (amount == null) return null
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: (currency ?? 'usd').toUpperCase(), minimumFractionDigits: amount % 100 ? 2 : 0 }).format(amount / 100)
  return interval ? `${money} / ${interval}` : money
}

/**
 * The price a plan shows: the first active price in US dollars, which is what the website and every page of copy
 * state, or the first active price when the product has none in dollars. Polar can list a product's prices in any
 * order and currency.
 */
export function displayPrice<P extends { isArchived: boolean; priceCurrency?: string | null }>(prices: readonly P[]): P | undefined {
  const active = prices.filter((p) => !p.isArchived)
  return active.find((p) => p.priceCurrency?.toLowerCase() === 'usd') ?? active[0]
}

/** What the app can offer: each configured plan whose product has synced from Polar and isn't archived. */
export const plans = query({
  args: {},
  handler: async (ctx): Promise<PlanOption[]> => {
    const offers: PlanOption[] = []
    for (const [key, productId] of Object.entries(PLANS) as [PlanKey, string][]) {
      if (!productId) continue
      const product = await polar.getProduct(ctx, { productId })
      if (!product || product.isArchived) continue
      const price = displayPrice(product.prices)
      offers.push({
        key,
        name: product.name,
        description: product.description,
        price: priceLabel(price?.priceAmount, price?.priceCurrency, product.recurringInterval),
        amount: price?.priceAmount ?? null,
        currency: price?.priceCurrency ?? null,
        interval: product.recurringInterval ?? null,
        credits: planCredits(key),
        rolloverCap: product.recurringInterval === 'year' ? rolloverCapCredits() : null,
      })
    }
    return offers
  },
})

/**
 * The signed-in user's plan: what model calls run on, the subscription if there is one, the effective plan's
 * credits, and the Starter credits. Null when signed out, `subscription: null` without one.
 */
export const status = query({
  args: {},
  handler: async (ctx): Promise<BillingStatus | null> => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const { sub, plan, usage, starter, labPack } = await planStatus(ctx, user)
    return {
      plan,
      usage,
      starter,
      labPack,
      subscription: sub
        ? {
            key: sub.productKey ?? null,
            name: sub.product.name,
            status: sub.status,
            price: priceLabel(sub.amount, sub.currency, sub.recurringInterval),
            currentPeriodEnd: sub.currentPeriodEnd,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          }
        : null,
    }
  },
})

/** What a plan request comes to, before anything is called. Pure, so it's tested without Polar. */
export function planChange(
  current: { productId: string; status: string } | null,
  productId: string,
  ours: readonly string[],
  seat: { label: string; endsAt: number } | null = null,
): 'checkout' | 'switch' | { refuse: string } {
  // A Lab Pack seat already pays for Pro; a subscription beside it would leave two plans to spend from
  if (seat) {
    const ends = new Date(seat.endsAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    return { refuse: `Your account has a ${seat.label} Lab Pack seat until ${ends}, which already includes Pro. Plans can't be bought while it runs; ask your lab's admin about it.` }
  }
  // A subscription that has ended (endedAt set) isn't current, so a new checkout is safe
  if (!current || current.status === 'canceled') return 'checkout'
  if (current.productId === productId) return { refuse: 'You already have this plan.' }
  // Never a second subscription: one that's paid up changes product in place, anything else gets fixed first
  if ((current.status === 'active' || current.status === 'trialing') && ours.includes(current.productId)) return 'switch'
  if (current.status === 'past_due') return { refuse: 'The last payment for your plan failed. Update the card in Manage billing before changing plans.' }
  return { refuse: 'Your current plan has to be changed in Manage billing.' }
}

/**
 * A plan for the signed-in user. The plan is a key, never a product id from the caller. Without a current
 * subscription this is a Polar checkout, whose page after payment is fixed here, so a caller can't send the
 * browser anywhere else: `{ url }`. With one on the other Pro plan, monthly or annual, the subscription changes
 * product in place, so there's never a second one, and the answer is `{ url: null }`. Polar charges or credits
 * the difference as the organization's proration setting says.
 */
export const checkout = action({
  args: { plan: v.union(v.literal('pro'), v.literal('pro_annual')) },
  handler: async (ctx, { plan }): Promise<{ url: string | null }> => {
    const { userId, email } = await billingUser(ctx)
    const productId = PLANS[plan]
    if (!productId) throw new ConvexError('That plan is not set up on this deployment.')
    const current = await polar.getCurrentSubscription(ctx, { userId })
    const seat = await ctx.runQuery(internal.grants.runningSeat, { userId })
    const change = planChange(current, productId, Object.values(PLANS).filter(Boolean), seat)
    if (typeof change === 'object') throw new ConvexError(change.refuse)
    await ctx.runMutation(internal.funnel.checkoutStarted, { userId, plan, kind: change })
    if (change === 'switch') {
      await polar.changeSubscription(ctx, { productId })
      return { url: null }
    }
    const origin = site()
    const session = await polar.createCheckoutSession(ctx, {
      productIds: [productId],
      userId,
      email,
      origin,
      successUrl: `${origin}/billing/done?checkout_id={CHECKOUT_ID}`,
      // Polar copies it onto the subscription, so its webhooks name the user
      metadata: { userId },
    })
    return { url: session.url }
  },
})

/** Polar's customer portal for the signed-in user: invoices, payment method, cancelling. */
export const portal = action({
  args: {},
  handler: async (ctx): Promise<{ url: string }> => {
    const { userId } = await billingUser(ctx)
    const customer = await polar.getCustomerByUserId(ctx, userId)
    if (!customer) throw new ConvexError('There is no billing account yet. Subscribe first.')
    return polar.createCustomerPortalSession(ctx, { userId, returnUrl: `${site()}/billing/done` })
  },
})

/** Copies products from Polar. Run once after setting the token: `npx convex run billing:syncProducts`. */
export const syncProducts = internalAction({
  args: {},
  handler: async (ctx) => {
    await polar.syncProducts(ctx)
  },
})
