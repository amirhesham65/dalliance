import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IP_WINDOW_MS, claimStarter, hashIp, ipKey, isDisposable, normalizeEmail, starterAvailable } from './grants'

// Every subscription the Polar component holds, per user, any status
const polar = vi.hoisted(() => ({ subs: {} as Record<string, { status: string }[]> }))
vi.mock('./billing', () => ({ polar: { listAllUserSubscriptions: async (_ctx: unknown, { userId }: { userId: string }) => polar.subs[userId] ?? [] } }))

type Row = Record<string, unknown> & { _id: string }

/**
 * A database with the index lookups the grants module makes: equality on leading fields, and `gt` on the last.
 * Enough to run the claim's handler as Convex would, one call at a time.
 */
function fakeDb(rows: Row[] = []) {
  const tables: Record<string, Row[]> = { grants: rows }
  return {
    tables,
    db: {
      query: (table: string) => ({
        withIndex: (_index: string, range: (q: unknown) => unknown) => {
          const tests: ((row: Row) => boolean)[] = []
          const q = {
            eq: (field: string, value: unknown) => (tests.push((r) => r[field] === value), q),
            gt: (field: string, value: number) => (tests.push((r) => (r[field] as number) > value), q),
          }
          range(q)
          const found = () => (tables[table] ?? []).filter((r) => tests.every((t) => t(r)))
          return { first: async () => found()[0] ?? null, take: async (n: number) => found().slice(0, n) }
        },
      }),
      insert: async (table: string, doc: Record<string, unknown>) => {
        const row = { ...doc, _id: `${table}_${(tables[table] ??= []).length + 1}` }
        tables[table].push(row)
        return row._id
      },
    },
  }
}

type Claim = { userId: string; email: string; emailVerified: boolean; ipHash: string | null }
const claim = (ctx: unknown, args: Claim) =>
  (claimStarter as unknown as { _handler: (ctx: unknown, args: Claim) => Promise<{ granted: boolean; reason?: string }> })._handler(ctx, args)

const ada: Claim = { userId: 'ada', email: 'ada@example.com', emailVerified: true, ipHash: 'ip-a' }

beforeEach(() => {
  polar.subs = {}
  vi.useFakeTimers({ now: Date.parse('2026-11-29T12:00:00Z') })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('normalizing an email', () => {
  it('lowercases it and drops a +tag', () => {
    expect(normalizeEmail('  Ada.Lovelace+notebooks@Example.COM ')).toBe('ada.lovelace@example.com')
    expect(normalizeEmail('ada+a+b@example.com')).toBe('ada@example.com')
  })

  it('drops the dots in a Gmail address, and reads googlemail.com as gmail.com', () => {
    expect(normalizeEmail('a.d.a@gmail.com')).toBe('ada@gmail.com')
    expect(normalizeEmail('A.Da+x@googlemail.com')).toBe('ada@gmail.com')
    // Only Gmail ignores dots
    expect(normalizeEmail('a.d.a@outlook.com')).toBe('a.d.a@outlook.com')
  })

  it("returns null for something that isn't an address", () => {
    expect(normalizeEmail('ada')).toBeNull()
    expect(normalizeEmail('@example.com')).toBeNull()
    expect(normalizeEmail('+tag@example.com')).toBeNull()
    expect(normalizeEmail('ada@localhost')).toBeNull()
  })
})

describe('the disposable domain list', () => {
  it('matches a listed domain and any subdomain of one', () => {
    expect(isDisposable('mailinator.com')).toBe(true)
    expect(isDisposable('Inbox.Mailinator.com.')).toBe(true)
  })

  it('leaves ordinary domains, and a domain that only ends like a listed one', () => {
    expect(isDisposable('gmail.com')).toBe(false)
    expect(isDisposable('example.com')).toBe(false)
    expect(isDisposable('xmailinator.com')).toBe(false)
    expect(isDisposable('com')).toBe(false)
  })
})

describe('the IP key', () => {
  it('keeps an IPv4 address whole, mapped or not', () => {
    expect(ipKey(' 203.0.113.7 ')).toBe('203.0.113.7')
    expect(ipKey('::ffff:203.0.113.7')).toBe('203.0.113.7')
    expect(ipKey('203.0.113.700')).toBeNull()
  })

  it('counts an IPv6 address by its /64', () => {
    expect(ipKey('2001:db8:aa:1::1')).toBe('2001:db8:aa:1::/64')
    expect(ipKey('2001:0DB8:00aa:0001:ffff:1:2:3')).toBe('2001:db8:aa:1::/64')
    expect(ipKey('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(ipKey('fe80::1%en0')).toBe('fe80:0:0:0::/64')
  })

  it("returns null for anything that isn't an address", () => {
    for (const bad of [null, undefined, '', 'unknown', '1:2:3', '1::2::3', '12345::', 'g::1']) expect(ipKey(bad)).toBeNull()
  })
})

describe('hashing the IP', () => {
  it('is keyed, stable, and never holds the address', async () => {
    const one = await hashIp('203.0.113.7', 'secret-1')
    expect(one).toMatch(/^[0-9a-f]{64}$/)
    expect(one).not.toContain('203')
    expect(await hashIp('203.0.113.7', 'secret-1')).toBe(one)
    expect(await hashIp('203.0.113.7', 'secret-2')).not.toBe(one)
    // Two addresses in one /64 are one caller
    expect(await hashIp('2001:db8:aa:1::1', 'k')).toBe(await hashIp('2001:db8:aa:1::2', 'k'))
  })

  it('gives nothing without an address or the secret', async () => {
    expect(await hashIp(null, 'secret')).toBeNull()
    expect(await hashIp('203.0.113.7', undefined)).toBeNull()
  })
})

describe('claiming Starter credits', () => {
  it('grants 100 credits once, and a second claim is a no-op', async () => {
    const { db, tables } = fakeDb()
    expect(await claim({ db }, ada)).toEqual({ granted: true })
    expect(await claim({ db }, { ...ada, ipHash: 'ip-b' })).toEqual({ granted: true })
    expect(tables.grants).toHaveLength(1)
    expect(tables.grants[0]).toMatchObject({ userId: 'ada', kind: 'starter', credits: 100, emailKey: 'ada@example.com', ipHash: 'ip-a' })
  })

  it('takes the credits from STARTER_CREDITS, and none when it is 0', async () => {
    vi.stubEnv('STARTER_CREDITS', '250')
    const { db, tables } = fakeDb()
    await claim({ db }, ada)
    expect(tables.grants[0].credits).toBe(250)
    vi.stubEnv('STARTER_CREDITS', '0')
    expect(await claim({ db }, { ...ada, userId: 'bob', email: 'bob@example.com' })).toEqual({ granted: false, reason: 'off' })
  })

  it('refuses another account on the same address, through a +tag or Gmail dots', async () => {
    const { db } = fakeDb()
    expect(await claim({ db }, { ...ada, email: 'ada.lovelace@gmail.com' })).toEqual({ granted: true })
    expect(await claim({ db }, { ...ada, userId: 'ada2', email: 'adalovelace+free@googlemail.com', ipHash: 'ip-b' })).toEqual({ granted: false, reason: 'email_used' })
    expect(await claim({ db }, { ...ada, userId: 'ada3', email: 'Ada.Love.Lace@gmail.com', ipHash: 'ip-c' })).toEqual({ granted: false, reason: 'email_used' })
  })

  it('refuses a disposable domain and an unverified address', async () => {
    const { db, tables } = fakeDb()
    expect(await claim({ db }, { ...ada, email: 'ada@inbox.mailinator.com' })).toEqual({ granted: false, reason: 'disposable' })
    expect(await claim({ db }, { ...ada, emailVerified: false })).toEqual({ granted: false, reason: 'unverified' })
    expect(tables.grants).toHaveLength(0)
  })

  it('grants nothing without the IP, and the next call that has one can claim', async () => {
    const { db, tables } = fakeDb()
    expect(await claim({ db }, { ...ada, ipHash: null })).toEqual({ granted: false, reason: 'no_ip' })
    expect(tables.grants).toHaveLength(0)
    expect(await claim({ db }, ada)).toEqual({ granted: true })
  })

  it('caps grants per IP over 30 days, from STARTER_GRANTS_PER_IP', async () => {
    vi.stubEnv('STARTER_GRANTS_PER_IP', '2')
    const { db } = fakeDb()
    const user = (n: number) => ({ ...ada, userId: `u${n}`, email: `u${n}@example.com` })
    expect(await claim({ db }, user(1))).toEqual({ granted: true })
    expect(await claim({ db }, user(2))).toEqual({ granted: true })
    expect(await claim({ db }, user(3))).toEqual({ granted: false, reason: 'ip_cap' })
    // Another address is fine
    expect(await claim({ db }, { ...user(3), ipHash: 'ip-b' })).toEqual({ granted: true })
    // Once the first grants are older than the window, the address can claim again
    vi.setSystemTime(Date.now() + IP_WINDOW_MS + 1)
    expect(await claim({ db }, user(4))).toEqual({ granted: true })
  })

  it('refuses an account that has ever had a paid subscription, in any status', async () => {
    for (const status of ['active', 'canceled', 'past_due', 'incomplete_expired']) {
      polar.subs = { ada: [{ status }] }
      const { db, tables } = fakeDb()
      expect(await claim({ db }, ada)).toEqual({ granted: false, reason: 'paid_before' })
      expect(tables.grants).toHaveLength(0)
    }
  })

  it('keeps a grant issued before the account paid', async () => {
    const { db, tables } = fakeDb()
    expect(await claim({ db }, ada)).toEqual({ granted: true })
    polar.subs = { ada: [{ status: 'canceled' }] }
    expect(await claim({ db }, ada)).toEqual({ granted: true })
    expect(tables.grants).toHaveLength(1)
  })

  it('takes nothing about the user from anywhere but its arguments, which only the server passes', () => {
    const args = JSON.parse((claimStarter as unknown as { exportArgs: () => string }).exportArgs())
    expect(Object.keys(args.value).sort()).toEqual(['email', 'emailVerified', 'ipHash', 'userId'])
    expect((claimStarter as unknown as { isInternal: boolean }).isInternal).toBe(true)
  })
})

describe('whether Starter is available, for billing:status', () => {
  const user = { _id: 'ada', email: 'ada@example.com', emailVerified: true }

  it('is for an account that has never paid, on an address nobody used', async () => {
    const { db } = fakeDb()
    expect(await starterAvailable({ db } as never, user)).toBe(true)
  })

  it('is not once the account has had a paid plan, or the address was used', async () => {
    polar.subs = { ada: [{ status: 'canceled' }] }
    expect(await starterAvailable({ db: fakeDb().db } as never, user)).toBe(false)
    polar.subs = {}
    const used = fakeDb([{ _id: 'g1', userId: 'bob', kind: 'starter', emailKey: 'ada@example.com', ipHash: 'x', credits: 100, createdAt: 0 }])
    expect(await starterAvailable({ db: used.db } as never, user)).toBe(false)
  })
})
