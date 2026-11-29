/**
 * What the desktop app, the cloud site (apps/cloud) and the Convex backend (packages/backend) agree on. Each side
 * imports it from here, so changing one value changes all three. The function references are in cloud-api.ts.
 */

/** The app's URL scheme. Sign-in in the browser ends with a redirect to it. electron-builder registers it too. */
export const DESKTOP_SCHEME = 'io.dalliance.app'
/** The deep link that carries a one-time sign-in code, as `#token=<code>`. The plugin takes exactly this form. */
export const SIGN_IN_CALLBACK = `${DESKTOP_SCHEME}://auth/callback`
/** Opened after checkout and the billing portal. It only brings the app forward. */
export const BILLING_LINK = `${DESKTOP_SCHEME}://billing`

/** The `type` on every refusal from the cloud site, in AI Gateway's error shape. The app shows its message as written. */
export const REFUSAL_TYPE = 'dalliance_account'

/** Header the cloud site's proxy adds to its calls to Convex. Holds AUTH_PROXY_SECRET. */
export const PROXY_HEADER = 'x-dalliance-proxy'
/** Header the cloud site's proxy sets to the caller's IP, from Vercel. Rate limits count by it. */
export const CLIENT_IP_HEADER = 'x-dalliance-client-ip'
/**
 * Header the cloud site's auth proxy sets, only on the request that opens a sign-in link, to the browser's
 * attribution cookie. A new account records it as its `signupSource`. A caller's own value is always dropped.
 */
export const SIGNUP_SOURCE_HEADER = 'x-dalliance-signup-source'

/**
 * The plans on sale, by key: Pro monthly and Pro annual. Each maps to a Polar product on the deployment. Checkout
 * only takes these. Both are the effective plan `pro`.
 */
export type PlanKey = 'pro' | 'pro_annual'

/** Every plan key, for validating and listing. */
export const PLAN_KEYS: readonly PlanKey[] = ['pro', 'pro_annual']

/**
 * The plan a user's model calls run on: `pro` with an active or trialing subscription, otherwise `starter`, the
 * one-time free credits. Not something to buy, so it stays apart from PlanKey.
 */
export type EffectivePlan = 'starter' | 'pro'

/** The app's default model, a gateway id. Starter always allows it, whatever the price list says. */
export const DEFAULT_MODEL = 'anthropic/claude-sonnet-5.5'

/** A plan on offer, from `billing:plans`. */
export interface PlanOption {
  key: PlanKey
  name: string
  description: string | null
  /** Like "$20 / month". */
  price: string | null
  /** The price in the currency's smallest unit, cents for dollars, and its currency and interval, from Polar. */
  amount: number | null
  currency: string | null
  /** `month` or `year`. */
  interval: string | null
  /** The credits included each month. */
  credits: number | null
  /** On an annual plan, the most credits a month can hold with what carried over. Null when nothing carries. */
  rolloverCap: number | null
}

/** The signed-in user's subscription. */
export interface SubscriptionView {
  /** Which plan it is, when it's one on offer. */
  key: string | null
  name: string
  /** `active`, `trialing`, `past_due`, `canceled` and the like. */
  status: string
  price: string | null
  /** When the period ends: the renewal date, or the last day when it's cancelling. ISO. */
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
}

/** Credits used in the current credit window, against what the plan includes. */
export interface PlanUsage {
  spentCredits: number
  /** The plan's own credits for the window. */
  planCredits: number | null
  /** Carried in from last month, on an annual plan. Available is `planCredits + carryCredits`. */
  carryCredits?: number
  /** When an annual plan's monthly credits reset, ISO. Null or missing on a monthly plan, which renews instead. */
  resetsAt?: string | null
}

/**
 * Where an account's one-time Starter credits stand. `granted`: issued, on the first model call. `available`: not
 * issued yet, and nothing known so far rules the account out; the first model call claims them. `unavailable`:
 * this account can't get them.
 */
export interface StarterView {
  state: 'granted' | 'available' | 'unavailable'
  /** The credits granted, or that a grant would hold. 0 when unavailable. */
  credits: number
  spentCredits: number
}

/** A running Lab Pack seat, granted by hand for a lab or org. It runs as Pro, on monthly windows from its start. */
export interface LabPackView {
  label: string
  /** ISO. `endsAt` is the earlier of its end and when it was revoked. */
  startsAt: string
  endsAt: string
  /** The most credits a month can hold with what carried in. */
  rolloverCap: number
}

/** `billing:status`: null when signed out, `subscription: null` without a plan. */
export interface BillingStatus {
  /** What model calls run on now. */
  plan: EffectivePlan
  subscription: SubscriptionView | null
  /** The effective plan's credits: this period's on Pro, the Starter grant's on Starter. Null when there are none. */
  usage: PlanUsage | null
  starter: StarterView
  /** The running Lab Pack seat, which `plan` and `usage` then follow. Null without one. */
  labPack: LabPackView | null
}

/** `GET /api/ai/access` on the cloud site: the caller's effective plan, and the offered models it can't run. */
export interface ModelAccess {
  plan: EffectivePlan
  /** Ids of models in the model list that need Pro. Empty on Pro. */
  locked: string[]
}

/** One model call's cost in credits, from `usage:credits`. */
export interface CallCredits {
  generationId: string
  credits: number
}
