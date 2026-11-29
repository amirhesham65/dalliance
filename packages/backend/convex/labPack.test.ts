import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The Polar component and Better Auth's accounts, as the tests set them
const world = vi.hoisted(() => ({
  sub: null as Record<string, unknown> | null,
  accounts: {} as Record<string, { _id: string; email: string }>,
}))
vi.mock('./auth', () => ({ authComponent: { safeGetAuthUser: async () => null }, fromWebsite: () => false }))
vi.mock('./billing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./billing')>()),
  polar: { getCurrentSubscription: async () => world.sub, listAllUserSubscriptions: async () => (world.sub ? [world.sub] : []) },
}))

// usage first: billing and usage import each other, and the mock must be in place before either loads
const { allowance, openWindow, planOf, record, seatPeriod } = await import('./usage')
const { grantLabPack, revokeLabPack, seatTerms } = await import('./grants')
const { planChange } = await import('./billing')

type Row = Record<string, unknown> & { _id: string }

/** An in-memory database with the index lookups these functions make: `eq` and `gt` on fields, in insert order. */
function fakeDb(seed: Record<string, Omit<Row, '_id'>[]> = {}) {
  const tables: Record<string, Row[]> = {}
  let next = 0
  const add = (table: string, doc: Record<string, unknown>) => {
    const row = { ...doc, _id: `${table}_${++next}` }
    ;(tables[table] ??= []).push(row)
    return row._id
  }
  for (const [table, rows] of Object.entries(seed)) for (const row of rows) add(table, row)
  const db = {
    query: (table: string) => ({
      withIndex: (_index: string, range?: (q: unknown) => unknown) => {
        const tests: ((r: Row) => boolean)[] = []
        const q = {
          eq: (f: string, v: unknown) => (tests.push((r) => r[f] === v), q),
          gt: (f: string, v: number) => (tests.push((r) => (r[f] as number) > v), q),
          gte: (f: string, v: number) => (tests.push((r) => (r[f] as number) >= v), q),
        }
        range?.(q)
        const found = () => (tables[table] ?? []).filter((r) => tests.every((t) => t(r)))
        return {
          unique: async () => found()[0] ?? null,
          first: async () => found()[0] ?? null,
          collect: async () => found(),
          take: async (n: number) => found().slice(0, n),
        }
      },
    }),
    insert: async (table: string, doc: Record<string, unknown>) => add(table, doc),
    patch: async (id: string, patch: Record<string, unknown>) => void Object.assign(Object.values(tables).flat().find((r) => r._id === id)!, patch),
  }
  const ctx = {
    db,
    // Better Auth's findOne by email, the only component query these mutations make
    runQuery: async (_ref: unknown, args: { where: { value: string }[] }) => world.accounts[args.where[0].value] ?? null,
  }
  return { ctx, tables }
}

const run = <A, R = unknown>(fn: unknown, ctx: unknown, args: A) => (fn as { _handler: (ctx: unknown, args: A) => Promise<R> })._handler(ctx, args)
const NOW = Date.parse('2026-12-01T00:00:00Z')

beforeEach(() => {
  world.sub = null
  world.accounts = { 'ada@lab.example': { _id: 'ada', email: 'ada@lab.example' } }
  delete process.env.CREDITS_PER_USD
  vi.useFakeTimers({ now: NOW })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe("a seat's terms", () => {
  it('default to 1,000 credits a month, a 2,000 cap, from now for 12 months', () => {
    expect(seatTerms({ email: ' Ada@Lab.Example ', label: ' Lovelace Lab ' }, NOW)).toEqual({
      email: 'ada@lab.example',
      label: 'Lovelace Lab',
      credits: 1000,
      cap: 2000,
      startsAt: NOW,
      endsAt: Date.parse('2027-12-01T00:00:00Z'),
    })
  })

  it('refuse anything off', () => {
    const ok = { email: 'ada@lab.example', label: 'Lab' }
    const bad: [Partial<Parameters<typeof seatTerms>[0]>, RegExp][] = [
      [{ email: 'not an email' }, /isn't an email/],
      [{ label: '  ' }, /label/],
      [{ label: 'x'.repeat(81) }, /label/],
      [{ monthlyCredits: 0 }, /monthlyCredits/],
      [{ monthlyCredits: 10.5 }, /monthlyCredits/],
      [{ monthlyCredits: 1000, rolloverCapCredits: 500 }, /rolloverCapCredits/],
      [{ startsAt: 'next week' }, /startsAt must be an ISO date/],
      [{ startsAt: '2027-01-01', endsAt: '2026-12-31' }, /after startsAt/],
      [{ endsAt: '2028-01-01' }, /at most 12 months/],
      [{ startsAt: '2025-01-01', endsAt: '2025-06-01' }, /in the past/],
    ]
    for (const [change, message] of bad) expect(() => seatTerms({ ...ok, ...change }, NOW)).toThrow(message)
  })
})

describe('granting and revoking a seat', () => {
  it('grants to an existing account and logs it', async () => {
    const { ctx, tables } = fakeDb()
    const granted = await run(grantLabPack, ctx, { email: 'ada@lab.example', label: 'Lovelace Lab' })
    expect(granted).toMatchObject({ userId: 'ada', label: 'Lovelace Lab', startsAt: '2026-12-01T00:00:00.000Z', endsAt: '2027-12-01T00:00:00.000Z' })
    expect(tables.grants[0]).toMatchObject({ kind: 'lab_pack', credits: 1000, capCredits: 2000, label: 'Lovelace Lab' })
    expect(tables.funnelEvents).toEqual([expect.objectContaining({ kind: 'lab_pack_granted', userId: 'ada', plan: 'lab_pack', from: 'Lovelace Lab' })])
  })

  it('refuses an email without an account, saying to sign in once first', async () => {
    const { ctx } = fakeDb()
    await expect(run(grantLabPack, ctx, { email: 'new@lab.example', label: 'Lab' })).rejects.toThrow(/must sign in to Dalliance once first/)
  })

  it('refuses an account paying through Polar, saying to cancel first', async () => {
    world.sub = { status: 'active', product: { name: 'Pro' } }
    const { ctx } = fakeDb()
    await expect(run(grantLabPack, ctx, { email: 'ada@lab.example', label: 'Lab' })).rejects.toThrow(/must cancel it first/)
  })

  it('refuses a second seat that overlaps, and revokes the running one', async () => {
    const { ctx, tables } = fakeDb()
    await run(grantLabPack, ctx, { email: 'ada@lab.example', label: 'Lab' })
    await expect(run(grantLabPack, ctx, { email: 'ada@lab.example', label: 'Other' })).rejects.toThrow(/already has a Lab Pack seat/)
    await run(revokeLabPack, ctx, { email: 'ada@lab.example' })
    expect(tables.grants[0].revokedAt).toBe(NOW)
    expect(tables.funnelEvents.at(-1)).toMatchObject({ kind: 'lab_pack_revoked' })
    await expect(run(revokeLabPack, ctx, { email: 'ada@lab.example' })).rejects.toThrow(/no running or upcoming/)
  })
})

describe('precedence', () => {
  const seat = (over: Record<string, unknown> = {}) => ({
    userId: 'ada',
    kind: 'lab_pack',
    credits: 1000,
    capCredits: 2000,
    emailKey: 'ada@lab.example',
    label: 'Lovelace Lab',
    startsAt: Date.parse('2026-11-15T00:00:00Z'),
    endsAt: Date.parse('2027-11-15T00:00:00Z'),
    createdAt: 0,
    ...over,
  })
  const starter = { userId: 'ada', kind: 'starter', credits: 100, emailKey: 'ada@lab.example', ipHash: 'h', createdAt: 0 }
  const check = (ctx: unknown) => run(allowance, ctx, { userId: 'ada' })

  it('runs a seat as Pro ahead of Starter, and leaves Starter untouched', async () => {
    const { ctx, tables } = fakeDb({ grants: [seat(), starter], spend: [{ userId: 'ada', periodStart: 'starter', costMicros: 400_000 }] })
    expect(await check(ctx)).toEqual({ ok: true, plan: 'pro', remainingMicros: 10_000_000 })
    expect(await run(planOf, ctx, { userId: 'ada' })).toBe('pro')
    await run(record, ctx, { userId: 'ada', generationId: 'gen_1', model: 'anthropic/claude-opus-5.5', costUsd: 2, plan: 'pro' })
    const seatId = tables.grants[0]._id
    expect(tables.spend.map((r) => [r.periodStart, r.costMicros])).toEqual([
      ['starter', 400_000],
      [seatPeriod({ _id: seatId } as never, '2026-11-15T00:00:00.000Z'), 2_000_000],
    ])
  })

  it('runs a seat ahead of a Polar subscription too, should both exist', async () => {
    world.sub = { status: 'active', productKey: 'pro', recurringInterval: 'month', currentPeriodStart: '2026-11-20T00:00:00Z', currentPeriodEnd: '2026-12-20T00:00:00Z' }
    const { ctx } = fakeDb({ grants: [seat()] })
    expect(await check(ctx)).toMatchObject({ ok: true, plan: 'pro', remainingMicros: 10_000_000 })
  })

  it("falls back to what's left of Starter once the seat expires or is revoked", async () => {
    const expired = fakeDb({ grants: [seat({ endsAt: Date.parse('2026-11-30T00:00:00Z') }), starter], spend: [{ userId: 'ada', periodStart: 'starter', costMicros: 400_000 }] })
    expect(await check(expired.ctx)).toEqual({ ok: true, plan: 'starter', remainingMicros: 600_000 })
    const revoked = fakeDb({ grants: [seat({ revokedAt: Date.parse('2026-11-20T00:00:00Z') }), starter] })
    expect(await check(revoked.ctx)).toMatchObject({ ok: true, plan: 'starter' })
  })

  it('refuses with the reset date once the month is used, without touching Starter', async () => {
    const { ctx, tables } = fakeDb({ grants: [seat(), starter] })
    await run(record, ctx, { userId: 'ada', generationId: 'gen_1', model: 'm', costUsd: 10, plan: 'pro' })
    expect(await check(ctx)).toEqual({ ok: false, plan: 'pro', status: 402, message: "You've used this month's Lovelace Lab Lab Pack credits. They reset on December 15." })
    expect(tables.spend.some((r) => r.periodStart === 'starter')).toBe(false)
  })

  it("carries over between a seat's months, capped, and stores the carry on first touch", async () => {
    vi.setSystemTime(Date.parse('2027-01-20T00:00:00Z'))
    // 15 Nov to 15 Dec used 300 credits, 15 Dec to 15 Jan nobody touched: 700 + 1,000 carried, capped at 1,000
    const { ctx, tables } = fakeDb({ grants: [seat()] })
    const seatId = tables.grants[0]._id
    tables.spend = [{ _id: 's1', userId: 'ada', periodStart: `lab:${seatId}:2026-11-15T00:00:00.000Z`, costMicros: 3_000_000 }]
    expect(await check(ctx)).toEqual({ ok: true, plan: 'pro', remainingMicros: 20_000_000, openWindow: true })
    await run(openWindow, ctx, { userId: 'ada' })
    expect(tables.spend.at(-1)).toMatchObject({ periodStart: `lab:${seatId}:2027-01-15T00:00:00.000Z`, carryMicros: 10_000_000 })
    expect(await check(ctx)).toEqual({ ok: true, plan: 'pro', remainingMicros: 20_000_000 })
  })

  it("isn't a past payer for Starter: only a Polar subscription is", async () => {
    const { starterAvailable } = await import('./grants')
    const { ctx } = fakeDb({ grants: [seat({ revokedAt: NOW - 1 })] })
    expect(await starterAvailable(ctx as never, { _id: 'ada', email: 'ada@lab.example', emailVerified: true })).toBe(true)
  })
})

describe('checkout while a seat runs', () => {
  it('is refused, so there are never two plans to spend from', () => {
    const refusal = planChange(null, 'prod_monthly', ['prod_monthly'], { label: 'Lovelace Lab', endsAt: Date.parse('2027-11-15T00:00:00Z') })
    expect(refusal).toEqual({ refuse: expect.stringMatching(/Lovelace Lab Lab Pack seat until November 15, 2027/) })
    expect(planChange(null, 'prod_monthly', ['prod_monthly'], null)).toBe('checkout')
  })
})
