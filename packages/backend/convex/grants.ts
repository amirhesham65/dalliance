import { ConvexError, v } from 'convex/values'
import { components } from './_generated/api'
import type { Doc } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, internalMutation, internalQuery } from './_generated/server'
import { polar } from './billing'
import { DISPOSABLE_DOMAINS } from './disposableDomains'
import { addMonths } from './windows'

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

// Lab Pack seats: a lab or org buys seats on one invoice, and each member's account is granted one by hand.
// See docs/billing.md#lab-pack-seats

/** A seat's defaults, in credits: a month's allowance and the most a month can hold with what carried in. */
export const LAB_PACK_MONTHLY = 1000
export const LAB_PACK_CAP = 2000

export type LabSeat = Doc<'grants'> & { kind: 'lab_pack'; label: string; capCredits: number; startsAt: number; endsAt: number }

const isSeat = (g: Doc<'grants'>): g is LabSeat => g.kind === 'lab_pack' && g.startsAt != null && g.endsAt != null && g.label != null && g.capCredits != null

/** When a seat stops counting: its end, or when it was revoked, whichever is first. */
export const seatEnd = (seat: LabSeat) => Math.min(seat.endsAt, seat.revokedAt ?? Infinity)

/** True while a seat runs: started, not ended, not revoked. */
export const seatActive = (seat: LabSeat, now: number) => seat.startsAt <= now && now < seatEnd(seat)

/** Every Lab Pack seat the user has had. */
export async function labSeats(ctx: QueryCtx, userId: string): Promise<LabSeat[]> {
  const rows = await ctx.db
    .query('grants')
    .withIndex('by_user', (q) => q.eq('userId', userId).eq('kind', 'lab_pack'))
    .collect()
  return rows.filter(isSeat)
}

/** The user's running Lab Pack seat, or null. */
export async function activeSeat(ctx: QueryCtx, userId: string, now = Date.now()): Promise<LabSeat | null> {
  return (await labSeats(ctx, userId)).find((seat) => seatActive(seat, now)) ?? null
}

/** The running seat's label and end, for actions, which can't read the database. Null without one. */
export const runningSeat = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<{ label: string; endsAt: number } | null> => {
    const seat = await activeSeat(ctx, userId)
    return seat && { label: seat.label, endsAt: seatEnd(seat) }
  },
})

/** A seat's inputs, checked strictly. Pure, so every rule is tested. Throws a ConvexError naming what's wrong. */
export function seatTerms(
  input: { email: string; label: string; monthlyCredits?: number; rolloverCapCredits?: number; startsAt?: string; endsAt?: string },
  now: number,
) {
  const email = input.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError(`"${input.email}" isn't an email address.`)
  const label = input.label.trim()
  if (!label || label.length > 80) throw new ConvexError('The label must be 1 to 80 characters, like the lab or org the seat is for.')
  const credits = input.monthlyCredits ?? LAB_PACK_MONTHLY
  if (!Number.isInteger(credits) || credits < 1 || credits > 100_000) throw new ConvexError('monthlyCredits must be a whole number from 1 to 100,000.')
  const cap = input.rolloverCapCredits ?? Math.max(LAB_PACK_CAP, credits)
  if (!Number.isInteger(cap) || cap < credits || cap > 1_000_000) throw new ConvexError('rolloverCapCredits must be a whole number, at least monthlyCredits.')
  const time = (value: string | undefined, name: string) => {
    if (value === undefined) return undefined
    const ms = Date.parse(value)
    if (!/^\d{4}-\d{2}-\d{2}/.test(value) || Number.isNaN(ms)) throw new ConvexError(`${name} must be an ISO date like 2026-12-01 or 2026-12-01T00:00:00Z.`)
    return ms
  }
  const startsAt = time(input.startsAt, 'startsAt') ?? now
  const latest = Date.parse(addMonths(new Date(startsAt).toISOString(), 12))
  const endsAt = time(input.endsAt, 'endsAt') ?? latest
  if (endsAt <= startsAt) throw new ConvexError('endsAt must be after startsAt.')
  // The seat's monthly windows cover one year from its start, like Pro Annual. A longer seat is a second grant
  if (endsAt > latest) throw new ConvexError('A seat runs for at most 12 months from startsAt. Grant a new seat to renew.')
  if (endsAt <= now) throw new ConvexError('endsAt is in the past.')
  return { email, label, credits, cap, startsAt, endsAt }
}

/** The account for an email address, from Better Auth. */
async function accountFor(ctx: MutationCtx, email: string): Promise<{ _id: string; email: string } | null> {
  return ctx.runQuery(components.betterAuth.adapter.findOne, { model: 'user', where: [{ field: 'email', value: email }] })
}

/**
 * Grants a Lab Pack seat to an existing account. Admin only: internal, so only `npx convex run` or the dashboard can
 * call it. While the seat runs the account is on Pro with every model, on monthly windows from the seat's start
 * with capped carry-over. Refused when the account doesn't exist yet, already pays through Polar, or has a seat
 * that overlaps.
 *
 *   npx convex run grants:grantLabPack '{"email":"ada@lab.example","label":"Lovelace Lab"}'
 */
export const grantLabPack = internalMutation({
  args: {
    email: v.string(),
    label: v.string(),
    monthlyCredits: v.optional(v.number()),
    rolloverCapCredits: v.optional(v.number()),
    startsAt: v.optional(v.string()),
    endsAt: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const terms = seatTerms(args, now)
    const user = await accountFor(ctx, terms.email)
    if (!user) throw new ConvexError(`There's no Dalliance account for ${terms.email} yet. They must sign in to Dalliance once first, then grant the seat.`)
    const sub = await polar.getCurrentSubscription(ctx, { userId: user._id })
    if (sub?.status === 'active' || sub?.status === 'trialing')
      throw new ConvexError(`${terms.email} has an individual ${sub.product.name} subscription. They must cancel it first, and it must end, before they get a Lab Pack seat.`)
    const overlap = (await labSeats(ctx, user._id)).find((seat) => terms.startsAt < seatEnd(seat) && seat.startsAt < terms.endsAt)
    if (overlap) throw new ConvexError(`${terms.email} already has a Lab Pack seat ("${overlap.label}") until ${new Date(seatEnd(overlap)).toISOString()}. Revoke it first.`)
    const emailKey = normalizeEmail(terms.email) ?? terms.email
    const grantId = await ctx.db.insert('grants', {
      userId: user._id,
      kind: 'lab_pack',
      credits: terms.credits,
      capCredits: terms.cap,
      emailKey,
      label: terms.label,
      startsAt: terms.startsAt,
      endsAt: terms.endsAt,
      createdAt: now,
    })
    await ctx.db.insert('funnelEvents', { kind: 'lab_pack_granted', userId: user._id, plan: 'lab_pack', from: terms.label, at: now })
    return { grantId, userId: user._id, label: terms.label, startsAt: new Date(terms.startsAt).toISOString(), endsAt: new Date(terms.endsAt).toISOString() }
  },
})

/**
 * Ends an account's running or upcoming Lab Pack seat now. Its credits stop at once, and the account falls back to
 * whatever else it has: a Polar plan, or what's left of Starter.
 *
 *   npx convex run grants:revokeLabPack '{"email":"ada@lab.example"}'
 */
export const revokeLabPack = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const now = Date.now()
    const address = email.trim().toLowerCase()
    const user = await accountFor(ctx, address)
    if (!user) throw new ConvexError(`There's no Dalliance account for ${address}.`)
    const seat = (await labSeats(ctx, user._id)).find((s) => now < seatEnd(s))
    if (!seat) throw new ConvexError(`${address} has no running or upcoming Lab Pack seat.`)
    await ctx.db.patch(seat._id, { revokedAt: now })
    await ctx.db.insert('funnelEvents', { kind: 'lab_pack_revoked', userId: user._id, plan: 'lab_pack', from: seat.label, at: now })
    return { grantId: seat._id, userId: user._id, endedAt: new Date(now).toISOString() }
  },
})
