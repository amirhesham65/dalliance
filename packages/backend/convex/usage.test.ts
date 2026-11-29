import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The query reads the user from the Convex JWT through Better Auth. Here that's a stand-in the tests set
const auth = vi.hoisted(() => ({ user: null as { _id: string } | null }))
vi.mock('./auth', () => ({ authComponent: { safeGetAuthUser: async () => auth.user }, fromWebsite: () => false }))
const billing = vi.hoisted(() => ({ sub: null as Record<string, unknown> | null }))
vi.mock('./billing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./billing')>()),
  polar: { getCurrentSubscription: async () => billing.sub },
}))

const { MAX_CREDIT_IDS, STARTER_PERIOD, allowance, credits, decide, openWindow, paidWindow, record, refusalAfterClaim, spendPeriod } = await import('./usage')
const { planChange } = await import('./billing')

type Row = { userId: string; generationId: string; costMicros: number }

/** A database with just the `usage` lookup by generation id, counting how many lookups the query made. */
function fakeCtx(rows: Row[]) {
  let lookups = 0
  const db = {
    query: (table: string) => {
      expect(table).toBe('usage')
      return {
        withIndex: (index: string, range: (q: { eq: (field: string, value: string) => unknown }) => unknown) => {
          expect(index).toBe('by_generation')
          let id = ''
          range({ eq: (_field, value) => (id = value) })
          lookups += 1
          return { unique: async () => rows.find((r) => r.generationId === id) ?? null }
        },
      }
    },
  }
  return { ctx: { db }, lookups: () => lookups }
}

type Handler = (ctx: unknown, args: { generationIds: string[] }) => Promise<{ generationId: string; credits: number }[] | null>
const run = (ctx: unknown, generationIds: string[]) => (credits as unknown as { _handler: Handler })._handler(ctx, { generationIds })

const ROWS: Row[] = [
  { userId: 'alice', generationId: 'gen_a1', costMicros: 42_000 },
  { userId: 'alice', generationId: 'gen_a2', costMicros: 1_500 },
  { userId: 'bob', generationId: 'gen_b1', costMicros: 90_000 },
]

describe('usage:credits', () => {
  beforeEach(() => {
    auth.user = null
    delete process.env.CREDITS_PER_USD
  })

  it("returns the signed-in user's calls in credits", async () => {
    auth.user = { _id: 'alice' }
    const { ctx } = fakeCtx(ROWS)
    // 100 credits a dollar unless set: $0.042 is 4.2 credits
    expect(await run(ctx, ['gen_a1', 'gen_a2'])).toEqual([
      { generationId: 'gen_a1', credits: 4.2 },
      { generationId: 'gen_a2', credits: 0.15 },
    ])
  })

  it("never returns another user's calls, whatever ids are sent", async () => {
    auth.user = { _id: 'alice' }
    const { ctx } = fakeCtx(ROWS)
    expect(await run(ctx, ['gen_a1', 'gen_b1'])).toEqual([{ generationId: 'gen_a1', credits: 4.2 }])
    auth.user = { _id: 'bob' }
    expect(await run(ctx, ['gen_a1', 'gen_b1'])).toEqual([{ generationId: 'gen_b1', credits: 9 }])
  })

  it('takes the user from the token, never from the arguments', () => {
    const args = JSON.parse((credits as unknown as { exportArgs: () => string }).exportArgs())
    expect(Object.keys(args.value)).toEqual(['generationIds'])
  })

  it('returns null when signed out', async () => {
    const { ctx, lookups } = fakeCtx(ROWS)
    expect(await run(ctx, ['gen_a1'])).toBeNull()
    expect(lookups()).toBe(0)
  })

  it('leaves out calls whose row has not landed yet', async () => {
    auth.user = { _id: 'alice' }
    const { ctx } = fakeCtx(ROWS)
    expect(await run(ctx, ['gen_a1', 'gen_later'])).toEqual([{ generationId: 'gen_a1', credits: 4.2 }])
  })

  it('uses the deployment rate, and looks each id up once, up to the limit', async () => {
    auth.user = { _id: 'alice' }
    process.env.CREDITS_PER_USD = '200'
    const { ctx, lookups } = fakeCtx(ROWS)
    expect(await run(ctx, ['gen_a1', 'gen_a1'])).toEqual([{ generationId: 'gen_a1', credits: 8.4 }])
    expect(lookups()).toBe(1)
    await run(ctx, Array.from({ length: MAX_CREDIT_IDS + 50 }, (_, i) => `gen_${i}`))
    expect(lookups()).toBe(1 + MAX_CREDIT_IDS)
  })
})

const PRO = { status: 'active', productKey: 'pro', currentPeriodStart: '2026-11-01T00:00:00Z', currentPeriodEnd: '2026-12-01T12:00:00Z' }
const dollars = (n: number) => n * 1_000_000

describe('the credit check', () => {
  const paid = { limitMicros: dollars(10), spentMicros: dollars(2) }
  const starter = { credits: 100, limitMicros: dollars(1), spentMicros: dollars(0.25) }

  it('runs a paid plan on its period exactly as before, whatever Starter holds', () => {
    expect(decide({ sub: PRO, paid, starter: null })).toEqual({ ok: true, plan: 'pro', remainingMicros: dollars(8) })
    expect(decide({ sub: { ...PRO, status: 'trialing' }, paid, starter })).toMatchObject({ ok: true, plan: 'pro' })
    expect(decide({ sub: PRO, paid: { ...paid, spentMicros: dollars(10) }, starter })).toEqual({
      ok: false,
      plan: 'pro',
      status: 402,
      message: "You've used this period's credits. It renews on December 1.",
    })
    expect(decide({ sub: PRO, paid: { limitMicros: null, spentMicros: 0 }, starter })).toMatchObject({ ok: false, status: 503 })
  })

  it('runs on Starter with credits left', () => {
    expect(decide({ sub: null, paid, starter })).toEqual({ ok: true, plan: 'starter', remainingMicros: dollars(0.75) })
  })

  it('refuses Starter once its credits are used, pointing at Pro', () => {
    expect(decide({ sub: null, paid, starter: { ...starter, spentMicros: dollars(1) } })).toEqual({
      ok: false,
      plan: 'starter',
      status: 402,
      message: "You've used your 100 free credits. Upgrade to Pro in Settings > Plan to keep running prompts.",
    })
  })

  it('asks for a claim when there is no grant yet, with the message to use if none is issued', () => {
    expect(decide({ sub: null, paid, starter: null })).toEqual({
      ok: false,
      plan: 'starter',
      status: 402,
      message: "This account can't get free credits. Upgrade to Pro in Settings > Plan to run prompts.",
      claim: true,
    })
  })

  it('falls back to what Starter has left after Pro is cancelled, and says the plan ended once it is gone', () => {
    const ended = { ...PRO, status: 'canceled' }
    expect(decide({ sub: ended, paid, starter })).toEqual({ ok: true, plan: 'starter', remainingMicros: dollars(0.75) })
    expect(decide({ sub: ended, paid, starter: { ...starter, spentMicros: dollars(1) } })).toMatchObject({
      ok: false,
      status: 402,
      message: 'Your plan has ended. Subscribe again in Settings > Plan.',
    })
    expect(decide({ sub: { ...PRO, status: 'past_due' }, paid, starter: null })).toMatchObject({ message: expect.stringMatching(/^The last payment/), claim: true })
  })

  it('after a claim that issued nothing: says to try again only when the IP was missing', () => {
    const verdict = decide({ sub: null, paid, starter: null })
    expect(refusalAfterClaim(verdict, 'no_ip', false)).toMatchObject({ status: 503, message: expect.stringMatching(/^Free credits couldn't be set up/) })
    for (const reason of ['ip_cap', 'disposable', 'email_used', 'unverified'] as const) {
      const refusal = refusalAfterClaim(verdict, reason, false)
      expect(refusal).toEqual({ ok: false, plan: 'starter', status: 402, message: "This account can't get free credits. Upgrade to Pro in Settings > Plan to run prompts." })
      // The refusal never explains the rule
      expect(JSON.stringify(refusal)).not.toMatch(/IP|domain|disposable|address/i)
    }
  })
})

describe('the period a call counts toward', () => {
  it('follows the plan the proxy authorized', () => {
    expect(spendPeriod('starter', PRO)).toBe(STARTER_PERIOD)
    expect(spendPeriod('pro', PRO)).toBe(PRO.currentPeriodStart)
    expect(spendPeriod('pro', null)).toBe('none')
  })

  it('goes by the subscription for a report without a plan', () => {
    expect(spendPeriod(undefined, PRO)).toBe(PRO.currentPeriodStart)
    expect(spendPeriod(undefined, { ...PRO, status: 'canceled' })).toBe(STARTER_PERIOD)
    expect(spendPeriod(undefined, null)).toBe(STARTER_PERIOD)
  })
})

describe('usage:record', () => {
  type Args = { userId: string; generationId: string; model: string; costUsd: number; plan?: 'starter' | 'pro' }
  const run = (ctx: unknown, args: Args) => (record as unknown as { _handler: (ctx: unknown, args: Args) => Promise<void> })._handler(ctx, args)

  /** The `usage` and `spend` tables with the lookups the mutation makes. */
  function ledger() {
    const usage: Record<string, unknown>[] = []
    const spend: { _id: string; userId: string; periodStart: string; costMicros: number }[] = []
    const db = {
      query: (table: string) => ({
        withIndex: (_index: string, range: (q: { eq: (f: string, v: string) => unknown }) => unknown) => {
          const want: Record<string, string> = {}
          const q = { eq: (f: string, v: string) => ((want[f] = v), q) }
          range(q)
          const rows = (table === 'usage' ? usage : spend) as Record<string, unknown>[]
          // No Lab Pack seats in these tests
          return { unique: async () => rows.find((r) => Object.entries(want).every(([f, v]) => r[f] === v)) ?? null, collect: async () => [] }
        },
      }),
      insert: async (table: string, doc: Record<string, unknown>) => {
        if (table === 'usage') usage.push(doc)
        else spend.push({ ...(doc as (typeof spend)[number]), _id: `s${spend.length}` })
      },
      patch: async (id: string, patch: { costMicros: number }) => Object.assign(spend.find((r) => r._id === id)!, patch),
    }
    return { db, usage, spend }
  }

  beforeEach(() => {
    billing.sub = null
  })

  it('keeps Starter spend apart from a later Pro period, so Pro starts fresh', async () => {
    const { db, spend } = ledger()
    await run({ db }, { userId: 'ada', generationId: 'gen_1', model: 'm', costUsd: 0.4, plan: 'starter' })
    billing.sub = PRO
    await run({ db }, { userId: 'ada', generationId: 'gen_2', model: 'm', costUsd: 1.5, plan: 'pro' })
    expect(spend.map(({ periodStart, costMicros }) => ({ periodStart, costMicros }))).toEqual([
      { periodStart: 'starter', costMicros: 400_000 },
      { periodStart: PRO.currentPeriodStart, costMicros: 1_500_000 },
    ])
  })

  it('bills a generation once, however often it is reported', async () => {
    const { db, usage, spend } = ledger()
    for (let i = 0; i < 3; i++) await run({ db }, { userId: 'ada', generationId: 'gen_1', model: 'm', costUsd: 0.1, plan: 'starter' })
    expect(usage).toHaveLength(1)
    expect(spend).toEqual([expect.objectContaining({ periodStart: 'starter', costMicros: 100_000 })])
  })
})

describe('annual credit windows', () => {
  // A year from 31 January: windows start 31 Jan, 28 Feb, 31 Mar, 30 Apr...
  const ANNUAL = { status: 'active', productKey: 'pro_annual', recurringInterval: 'year', currentPeriodStart: '2026-01-31T00:00:00Z', currentPeriodEnd: '2027-01-31T00:00:00Z' }
  type Spend = { _id: string; userId: string; periodStart: string; costMicros: number; carryMicros?: number }

  function store(rows: Omit<Spend, '_id'>[]) {
    const spend: Spend[] = rows.map((r, i) => ({ ...r, _id: `s${i}` }))
    const db = {
      query: () => ({
        withIndex: (_index: string, range: (q: { eq: (f: string, v: string) => unknown }) => unknown) => {
          const want: Record<string, string> = {}
          const q = { eq: (f: string, v: string) => ((want[f] = v), q) }
          range(q)
          return { unique: async () => spend.find((r) => Object.entries(want).every(([f, v]) => (r as Record<string, unknown>)[f] === v)) ?? null, collect: async () => [] }
        },
      }),
      insert: async (_table: string, doc: Omit<Spend, '_id'>) => void spend.push({ ...doc, _id: `s${spend.length}` }),
      patch: async (id: string, patch: Partial<Spend>) => void Object.assign(spend.find((r) => r._id === id)!, patch),
    }
    return { db, spend }
  }
  const handler = <A, R>(fn: unknown) => (fn as { _handler: (ctx: unknown, args: A) => Promise<R> })._handler

  beforeEach(() => {
    billing.sub = ANNUAL
    delete process.env.CREDITS_PER_USD
    vi.stubEnv('POLAR_PRO_ANNUAL_CREDITS', '1000')
    vi.useFakeTimers({ now: Date.parse('2026-04-05T12:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it("rolls carry through a month nobody used, up to the cap, and stores it on the window's first touch", async () => {
    // January's window used 400 of 1,000 credits; February's nobody touched. March holds 1,000 + 600 + 1,000, capped at 2,000
    const { db, spend } = store([{ userId: 'ada', periodStart: ANNUAL.currentPeriodStart, costMicros: 4_000_000 }])
    const before = await paidWindow({ db } as never, 'ada', ANNUAL, Date.now())
    expect(before).toMatchObject({ window: { index: 2, start: '2026-03-31T00:00:00.000Z' }, allowanceMicros: 10_000_000, carryMicros: 10_000_000, stored: false })
    expect(await handler<{ userId: string }, unknown>(allowance)({ db }, { userId: 'ada' })).toMatchObject({ ok: true, plan: 'pro', remainingMicros: 20_000_000, openWindow: true })

    await handler(openWindow)({ db }, { userId: 'ada' })
    await handler(openWindow)({ db }, { userId: 'ada' })
    expect(spend.filter((r) => r.periodStart === '2026-03-31T00:00:00.000Z')).toEqual([expect.objectContaining({ costMicros: 0, carryMicros: 10_000_000 })])
    expect(await handler<{ userId: string }, unknown>(allowance)({ db }, { userId: 'ada' })).toEqual({ ok: true, plan: 'pro', remainingMicros: 20_000_000 })
  })

  it('rolls on from the latest stored carry, never below zero after an overspend', async () => {
    // February stored 600 carried in, then spent 1,700: 1,600 available, 100 over. March starts with nothing carried
    const { db } = store([
      { userId: 'ada', periodStart: ANNUAL.currentPeriodStart, costMicros: 4_000_000 },
      { userId: 'ada', periodStart: '2026-02-28T00:00:00.000Z', costMicros: 17_000_000, carryMicros: 6_000_000 },
    ])
    expect((await paidWindow({ db } as never, 'ada', ANNUAL, Date.now())).carryMicros).toBe(0)
  })

  it('counts calls toward the current month, and refuses with the reset date once it is used', async () => {
    expect(spendPeriod('pro', ANNUAL, Date.now())).toBe('2026-03-31T00:00:00.000Z')
    const { db } = store([{ userId: 'ada', periodStart: '2026-03-31T00:00:00.000Z', costMicros: 10_000_000, carryMicros: 0 }])
    expect(await handler<{ userId: string }, unknown>(allowance)({ db }, { userId: 'ada' })).toEqual({
      ok: false,
      plan: 'pro',
      status: 402,
      message: "You've used this month's credits. They reset on April 30.",
    })
  })

  it('keeps carry in dollars, so a new credit rate reprices it like the spend', async () => {
    vi.stubEnv('CREDITS_PER_USD', '200')
    const { db } = store([{ userId: 'ada', periodStart: '2026-03-31T00:00:00.000Z', costMicros: 0, carryMicros: 6_000_000 }])
    // 1,000 credits are now $5; the $6 carried stays $6, now 1,200 credits
    expect(await paidWindow({ db } as never, 'ada', ANNUAL, Date.now())).toMatchObject({ allowanceMicros: 5_000_000, carryMicros: 6_000_000, stored: true })
  })

  it('starts a renewed year with nothing carried', async () => {
    billing.sub = { ...ANNUAL, currentPeriodStart: '2027-01-31T00:00:00Z', currentPeriodEnd: '2028-01-31T00:00:00Z' }
    vi.setSystemTime(Date.parse('2027-02-05T00:00:00Z'))
    const { db } = store([{ userId: 'ada', periodStart: '2026-12-31T00:00:00.000Z', costMicros: 0, carryMicros: 10_000_000 }])
    expect(await paidWindow({ db } as never, 'ada', billing.sub as typeof ANNUAL, Date.now())).toMatchObject({ window: { index: 0 }, carryMicros: 0, stored: true })
  })

  it("never carries on a monthly plan, whose window is the period", async () => {
    const monthly = { ...PRO, recurringInterval: 'month' }
    const { db } = store([{ userId: 'ada', periodStart: PRO.currentPeriodStart, costMicros: 1_000_000 }])
    vi.stubEnv('POLAR_PRO_CREDITS', '1000')
    expect(await paidWindow({ db } as never, 'ada', monthly, Date.parse('2026-11-20T00:00:00Z'))).toMatchObject({ window: { start: PRO.currentPeriodStart, annual: false }, carryMicros: 0, spentMicros: 1_000_000, stored: true })
  })
})

describe('changing plans', () => {
  const ours = ['prod_monthly', 'prod_annual']

  it('opens a checkout without a current subscription', () => {
    expect(planChange(null, 'prod_annual', ours)).toBe('checkout')
    expect(planChange({ productId: 'prod_monthly', status: 'canceled' }, 'prod_annual', ours)).toBe('checkout')
  })

  it('switches a paid-up subscription in place between monthly and annual, never a second one', () => {
    expect(planChange({ productId: 'prod_monthly', status: 'active' }, 'prod_annual', ours)).toBe('switch')
    expect(planChange({ productId: 'prod_annual', status: 'trialing' }, 'prod_monthly', ours)).toBe('switch')
  })

  it('refuses the plan already held, and a change while a payment is failing', () => {
    expect(planChange({ productId: 'prod_annual', status: 'active' }, 'prod_annual', ours)).toEqual({ refuse: 'You already have this plan.' })
    expect(planChange({ productId: 'prod_monthly', status: 'past_due' }, 'prod_annual', ours)).toEqual({ refuse: expect.stringMatching(/^The last payment/) })
    expect(planChange({ productId: 'prod_other', status: 'active' }, 'prod_annual', ours)).toEqual({ refuse: expect.stringMatching(/Manage billing/) })
  })
})

describe("a plan's display price", () => {
  const price = (priceCurrency: string, priceAmount: number, isArchived = false) => ({ priceCurrency, priceAmount, isArchived })

  it('prefers US dollars, even when Polar lists another currency first', async () => {
    const { displayPrice } = await import('./billing')
    expect(displayPrice([price('cad', 2799), price('usd', 1999)])).toEqual(price('usd', 1999))
    expect(displayPrice([price('CAD', 2799), price('USD', 1999)])?.priceAmount).toBe(1999)
  })

  it('falls back to the first active price without a dollar one, and ignores archived prices', async () => {
    const { displayPrice } = await import('./billing')
    expect(displayPrice([price('cad', 2799), price('eur', 1899)])).toEqual(price('cad', 2799))
    expect(displayPrice([price('usd', 1500, true), price('cad', 2799), price('usd', 1999)])).toEqual(price('usd', 1999))
    expect(displayPrice([price('usd', 1500, true), price('eur', 1899)])).toEqual(price('eur', 1899))
    expect(displayPrice([price('usd', 1500, true)])).toBeUndefined()
  })
})
