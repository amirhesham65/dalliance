import { v } from 'convex/values'
import type { Doc } from './_generated/dataModel'
import { type QueryCtx, internalMutation } from './_generated/server'
import { polar } from './billing'
import { DISPOSABLE_DOMAINS } from './disposableDomains'

// Starter: free credits once per person, with no card. A grant is issued on the account's first model call, when
// the cloud site's model proxy passes the caller's real IP along. See docs/billing.md#starter

const env = (name: string) => process.env[name]?.trim() || undefined

const DAY_MS = 24 * 60 * 60 * 1000
/** How far back the per-IP cap looks. */
export const IP_WINDOW_MS = 30 * DAY_MS

/** A non-negative whole number from the deployment, or the default when unset or not one. */
function count(name: string, fallback: number) {
  const raw = env(name)
  const n = raw == null ? NaN : Number(raw)
  return Number.isInteger(n) && n >= 0 ? n : fallback
}

/** Credits in a new Starter grant, `STARTER_CREDITS`, 100 unless set. 0 stops new grants. */
export const starterCredits = () => count('STARTER_CREDITS', 100)

/** Starter grants one IP can collect in IP_WINDOW_MS, `STARTER_GRANTS_PER_IP`, 3 unless set. */
export const grantsPerIp = () => count('STARTER_GRANTS_PER_IP', 3)

/**
 * The address one person controls, for "one grant per email": lowercased, without a `+tag`, and for Gmail without
 * dots, with googlemail.com read as gmail.com. Null when it isn't an address.
 */
export function normalizeEmail(email: string): string | null {
  const address = email.trim().toLowerCase()
  const at = address.lastIndexOf('@')
  if (at <= 0) return null
  let local = address.slice(0, at).split('+')[0]
  let domain = address.slice(at + 1).replace(/\.$/, '')
  if (!domain.includes('.') || /\s/.test(domain)) return null
  if (domain === 'googlemail.com') domain = 'gmail.com'
  if (domain === 'gmail.com') local = local.replace(/\./g, '')
  return local ? `${local}@${domain}` : null
}

let disposable: ReadonlySet<string> | null = null

/** Whether a domain, or any domain it sits under, is on the vendored disposable list. */
export function isDisposable(domain: string): boolean {
  disposable ??= new Set(DISPOSABLE_DOMAINS.split('\n').filter(Boolean))
  const labels = domain.trim().toLowerCase().replace(/\.$/, '').split('.')
  // mail.tempmail.example matches tempmail.example; stop before the bare top-level domain
  for (let i = 0; i < labels.length - 1; i++) if (disposable.has(labels.slice(i).join('.'))) return true
  return false
}

/**
 * The part of an IP address that counts as one caller: an IPv4 address whole, an IPv6 address by its /64, since
 * one connection usually gets a whole /64 to pick addresses from. Null when it isn't an address.
 */
export function ipKey(raw: string | null | undefined): string | null {
  const ip = raw?.trim().toLowerCase().replace(/%.*$/, '')
  if (!ip) return null
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip)
  if (v4) {
    const parts = v4[1].split('.').map(Number)
    return parts.every((p) => p <= 255) ? parts.join('.') : null
  }
  if (!ip.includes(':') || !/^[0-9a-f:]+$/.test(ip)) return null
  const halves = ip.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail]
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null
  return `${groups
    .slice(0, 4)
    .map((g) => parseInt(g, 16).toString(16))
    .join(':')}::/64`
}

/**
 * A keyed hash of the caller's address, HMAC-SHA-256 with STARTER_IP_SECRET, so the database never holds the IP
 * itself. Without the secret, trying every address gets nowhere; with it, the IPv4 space is small enough to search,
 * so the secret must stay on the deployment. Null without an address or the secret.
 */
export async function hashIp(ip: string | null | undefined, secret = env('STARTER_IP_SECRET')): Promise<string | null> {
  const key = ipKey(ip)
  if (!key || !secret) return null
  const encode = (text: string) => new TextEncoder().encode(text)
  const hmac = await crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, encode(key)))
  return Array.from(signature, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Why an account gets no Starter grant. `off`: STARTER_CREDITS is 0. `paid_before`: the account has had a paid
 * subscription, in any status. `no_ip`: the caller's address wasn't known.
 */
export type Ineligible = 'off' | 'paid_before' | 'unverified' | 'invalid_email' | 'disposable' | 'email_used' | 'no_ip' | 'ip_cap'

/** What decides a grant, gathered from the account and the ledger. */
export interface Eligibility {
  credits: number
  /** The account has had a paid subscription, in any status, past or present. Starter is for trying Dalliance first. */
  paidBefore: boolean
  emailVerified: boolean
  /** The address normalized, or null when it isn't one. */
  emailKey: string | null
  domain: string
  /** Another account already holds a grant for this address. */
  emailUsed: boolean
  /** Null when the caller's address isn't known, which only the claim needs. */
  ipHash: string | null
  /** Grants this address collected in the window, and the cap. */
  ipGrants: number
  ipCap: number
}

/** The checks, in order. The email ones come first, so `billing:status` can run them without an IP. */
export function emailIneligible(e: Pick<Eligibility, 'credits' | 'paidBefore' | 'emailVerified' | 'emailKey' | 'domain' | 'emailUsed'>): Ineligible | null {
  if (e.credits <= 0) return 'off'
  if (e.paidBefore) return 'paid_before'
  if (!e.emailVerified) return 'unverified'
  if (!e.emailKey) return 'invalid_email'
  if (isDisposable(e.domain)) return 'disposable'
  if (e.emailUsed) return 'email_used'
  return null
}

export function ineligible(e: Eligibility): Ineligible | null {
  const byEmail = emailIneligible(e)
  if (byEmail) return byEmail
  // No address, no grant: without it the cap can't be counted. The next call that carries one can claim
  if (!e.ipHash) return 'no_ip'
  if (e.ipGrants >= e.ipCap) return 'ip_cap'
  return null
}

function domainOf(email: string) {
  const address = email.trim().toLowerCase()
  return address.slice(address.lastIndexOf('@') + 1)
}

/** The user's Starter grant, or null. */
export async function starterGrant(ctx: QueryCtx, userId: string): Promise<Doc<'grants'> | null> {
  return ctx.db
    .query('grants')
    .withIndex('by_user', (q) => q.eq('userId', userId).eq('kind', 'starter'))
    .first()
}

async function emailUsed(ctx: QueryCtx, emailKey: string | null) {
  if (!emailKey) return false
  const row = await ctx.db
    .query('grants')
    .withIndex('by_email', (q) => q.eq('emailKey', emailKey).eq('kind', 'starter'))
    .first()
  return row != null
}

/** Whether the account has ever had a paid subscription, in any status. The Polar component keeps every one. */
export async function paidBefore(ctx: QueryCtx, userId: string) {
  return (await polar.listAllUserSubscriptions(ctx, { userId })).length > 0
}

/**
 * Whether an account without a grant could get one, as far as its history and email go. For `billing:status`,
 * which has no IP.
 */
export async function starterAvailable(ctx: QueryCtx, user: { _id: string; email: string; emailVerified: boolean }) {
  const emailKey = normalizeEmail(user.email)
  return (
    emailIneligible({
      credits: starterCredits(),
      paidBefore: await paidBefore(ctx, user._id),
      emailVerified: user.emailVerified,
      emailKey,
      domain: domainOf(user.email),
      emailUsed: await emailUsed(ctx, emailKey),
    }) == null
  )
}

/**
 * Issues the user's Starter grant, at most once per user and once per normalized email, ever, and never to an
 * account that has had a paid subscription. A grant already issued stays usable whatever happens to the plan. Runs in one
 * transaction, so two calls at once can't both issue one. The IP arrives hashed. Server only: the model proxy's
 * authorize endpoint calls it, with the user from the Convex JWT.
 */
export const claimStarter = internalMutation({
  args: { userId: v.string(), email: v.string(), emailVerified: v.boolean(), ipHash: v.union(v.string(), v.null()) },
  handler: async (ctx, { userId, email, emailVerified, ipHash }): Promise<{ granted: true } | { granted: false; reason: Ineligible }> => {
    if (await starterGrant(ctx, userId)) return { granted: true }
    const now = Date.now()
    const emailKey = normalizeEmail(email)
    const ipGrants = ipHash
      ? (
          await ctx.db
            .query('grants')
            .withIndex('by_ip', (q) => q.eq('ipHash', ipHash).gt('createdAt', now - IP_WINDOW_MS))
            .take(grantsPerIp() + 1)
        ).length
      : 0
    const credits = starterCredits()
    const reason = ineligible({
      credits,
      paidBefore: await paidBefore(ctx, userId),
      emailVerified,
      emailKey,
      domain: domainOf(email),
      emailUsed: await emailUsed(ctx, emailKey),
      ipHash,
      ipGrants,
      ipCap: grantsPerIp(),
    })
    if (reason || !emailKey || !ipHash) return { granted: false, reason: reason ?? 'no_ip' }
    await ctx.db.insert('grants', { userId, kind: 'starter', credits, emailKey, ipHash, createdAt: now })
    return { granted: true }
  },
})
