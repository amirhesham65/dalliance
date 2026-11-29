import { describe, expect, it, vi } from 'vitest'

vi.mock('./billing', () => ({ polar: {} }))

const { summarize } = await import('./metrics')

const NOW = Date.parse('2026-10-04T15:00:00Z')
const at = (iso: string) => Date.parse(iso)

const sub = (status: string, amount: number | null, recurringInterval: string | null = 'month', cancelAtPeriodEnd = false) => ({
  status,
  amount,
  recurringInterval,
  cancelAtPeriodEnd,
})

describe('metrics:summarize', () => {
  it('buckets the range by UTC day, today included', () => {
    const m = summarize(7, NOW, [], [], [])
    expect(m.series.map((d) => d.day)).toEqual(['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'])
  })

  it('counts signups within the range and every account in the total', () => {
    const users = [
      { id: 'a', createdAt: at('2026-08-01T00:00:00Z'), emailVerified: true },
      { id: 'b', createdAt: at('2026-10-03T09:00:00Z'), emailVerified: true },
      { id: 'c', createdAt: at('2026-10-04T01:00:00Z'), emailVerified: false },
    ]
    const m = summarize(7, NOW, users, [], [])
    expect(m.users).toEqual({ total: 3, verified: 2, new: 2 })
    expect(m.series.at(-2)?.signups).toBe(1)
    expect(m.series.at(-1)?.signups).toBe(1)
  })

  it('adds up calls, cost and distinct active users per day and over the range', () => {
    const calls = [
      { userId: 'a', model: 'anthropic/claude-opus-5-5', costMicros: 120_000, at: at('2026-10-04T10:00:00Z') },
      { userId: 'a', model: 'anthropic/claude-opus-5-5', costMicros: 80_000, at: at('2026-10-04T11:00:00Z') },
      { userId: 'b', model: 'anthropic/claude-haiku-4-5', costMicros: 5_000, at: at('2026-10-03T11:00:00Z') },
      // Before the first day of the range
      { userId: 'c', model: 'anthropic/claude-haiku-4-5', costMicros: 9_000, at: at('2026-09-27T23:00:00Z') },
    ]
    const m = summarize(7, NOW, [], [], calls)
    expect(m.usage).toEqual({ calls: 3, costUsd: 0.205, activeUsers: 2 })
    expect(m.series.at(-1)).toMatchObject({ calls: 2, activeUsers: 1, costUsd: 0.2 })
    expect(m.models.map((x) => x.model)).toEqual(['anthropic/claude-opus-5-5', 'anthropic/claude-haiku-4-5'])
    expect(m.models[1]).toEqual({ model: 'anthropic/claude-haiku-4-5', calls: 1, costUsd: 0.005 })
  })

  it('counts paying plans and monthly revenue, with yearly plans a twelfth and trials free', () => {
    const subs = [sub('active', 2000), sub('active', 24000, 'year', true), sub('trialing', 2000), sub('past_due', 2000), sub('canceled', 2000)]
    const m = summarize(30, NOW, [], subs, [])
    expect(m.subscriptions).toEqual({ paying: 3, trialing: 1, pastDue: 1, canceling: 1, mrrUsd: 40 })
  })
})

describe('metrics:summarize, the funnel', () => {
  const users = [
    { id: 'a', createdAt: at('2026-10-01T00:00:00Z'), emailVerified: true },
    { id: 'b', createdAt: at('2026-10-02T00:00:00Z'), emailVerified: true },
    { id: 'c', createdAt: at('2026-10-03T00:00:00Z'), emailVerified: true },
    { id: 'old', createdAt: at('2026-08-01T00:00:00Z'), emailVerified: true },
  ]
  const call = (userId: string, costMicros: number, iso: string, plan: 'starter' | 'pro' = 'starter') => ({ userId, model: 'm', costMicros, at: at(iso), plan })
  const calls = [
    call('a', 30_000, '2026-10-01T00:30:00Z'),
    call('a', 2_000_000, '2026-10-02T00:00:00Z', 'pro'),
    call('b', 4_000, '2026-10-03T12:00:00Z'),
    call('old', 120_000_000, '2026-10-04T09:00:00Z', 'pro'),
  ]
  const funnel = {
    grants: [
      { userId: 'a', createdAt: at('2026-10-01T00:30:00Z') },
      { userId: 'b', createdAt: at('2026-10-03T12:00:00Z') },
      { userId: 'old', createdAt: at('2026-08-02T00:00:00Z') },
    ],
    events: [
      { kind: 'checkout_started', userId: 'a', plan: 'pro', at: at('2026-10-01T23:00:00Z') },
      { kind: 'subscribed', userId: 'a', plan: 'pro', fromStarter: true, at: at('2026-10-01T23:30:00Z') },
      { kind: 'switch_started', userId: 'old', plan: 'pro_annual', at: at('2026-10-03T00:00:00Z') },
      { kind: 'plan_changed', userId: 'old', plan: 'pro_annual', from: 'pro', at: at('2026-10-03T00:01:00Z') },
      { kind: 'subscribed', userId: 'z', plan: 'pro_annual', fromStarter: false, at: at('2026-10-04T00:00:00Z') },
      // Before the range
      { kind: 'subscribed', userId: 'y', plan: 'pro', fromStarter: true, at: at('2026-09-01T00:00:00Z') },
    ],
    firstCalls: [
      { userId: 'a', at: at('2026-10-01T00:30:00Z') },
      { userId: 'b', at: at('2026-10-03T12:00:00Z') },
      { userId: 'old', at: at('2026-08-03T00:00:00Z') },
    ],
    sources: [
      { userId: 'a', source: 'li' },
      { userId: 'z', source: 'li' },
    ],
    creditsPerUsd: 100,
  }
  const m = summarize(7, NOW, users, [], calls, funnel)

  it('counts Starter grants, Starter spend and first calls within the range', () => {
    expect(m.funnel.starterGrants).toEqual({ total: 3, inRange: 2 })
    expect(m.funnel.starterCostUsd).toBeCloseTo(0.034)
    // The old account's first call was before the range
    expect(m.funnel.firstCalls).toBe(2)
  })

  it('measures sign-up to first call for the accounts that signed up in the range', () => {
    // a: half an hour, b: 36 hours, c: no call yet
    expect(m.funnel.signupToFirstCall).toEqual({
      medianHours: 18.25,
      waiting: 1,
      buckets: [
        { label: 'Under an hour', count: 1 },
        { label: '1 to 24 hours', count: 0 },
        { label: '1 to 7 days', count: 1 },
        { label: '7 to 30 days', count: 0 },
        { label: 'Over 30 days', count: 0 },
      ],
    })
    expect(m.funnel.signupToFirstCall.medianHours).toBeCloseTo(0.5 + (36 - 0.5) / 2)
  })

  it('counts checkouts, subscribers, Starter conversions and plan switches from the events', () => {
    expect(m.funnel).toMatchObject({ checkoutsStarted: 1, switchesStarted: 1, subscribed: 2, starterToPro: 1, monthlyToAnnual: 1, annualToMonthly: 0 })
  })

  it('spreads spend per account into buckets and names the top spenders by id only', () => {
    expect(m.spend.buckets).toEqual([
      { label: 'Under 1 credit', count: 1 },
      { label: '1 to 10', count: 0 },
      { label: '10 to 100', count: 0 },
      { label: '100 to 1,000', count: 1 },
      { label: '1,000 or more', count: 1 },
    ])
    expect(m.spend.top.map((t) => t.userId)).toEqual(['old', 'a', 'b'])
    expect(m.spend.top[1]).toMatchObject({ userId: 'a', calls: 2, costUsd: 2.03 })
    expect(m.spend.top[1].credits).toBeCloseTo(203)
    expect(JSON.stringify(m.spend)).not.toMatch(/@/)
  })

  it('breaks sign-ups, first calls and conversions down by source, direct without one', () => {
    expect(m.sources).toEqual([
      { source: 'direct', signups: 2, firstCalls: 1, conversions: 0 },
      { source: 'li', signups: 1, firstCalls: 1, conversions: 2 },
    ])
  })

  it('has nothing to say without the records', () => {
    const empty = summarize(7, NOW, [], [], [])
    expect(empty.funnel.signupToFirstCall).toMatchObject({ medianHours: null, waiting: 0 })
    expect(empty.spend.top).toEqual([])
    expect(empty.sources).toEqual([])
  })
})

describe('metrics:summarize, revenue', () => {
  it('counts Pro Annual at a twelfth of its price', () => {
    const m = summarize(30, NOW, [], [sub('active', 1999), sub('active', 19900, 'year')], [])
    expect(m.subscriptions.mrrUsd).toBeCloseTo(19.99 + 16.58, 2)
  })
})

describe('metrics:summarize, Lab Packs', () => {
  it('lists running seats by end date, and counts grants and revocations in the range', () => {
    const seat = (userId: string, endsAt: string) => ({ userId, label: 'Lab', startsAt: '2026-09-01T00:00:00.000Z', endsAt, spentCredits: 120, availableCredits: 1500 })
    const m = summarize(7, NOW, [], [], [], {
      grants: [],
      events: [
        { kind: 'lab_pack_granted', userId: 'a', plan: 'lab_pack', from: 'Lab', at: at('2026-10-02T00:00:00Z') },
        { kind: 'lab_pack_revoked', userId: 'b', plan: 'lab_pack', from: 'Lab', at: at('2026-10-03T00:00:00Z') },
      ],
      firstCalls: [],
      sources: [],
      creditsPerUsd: 100,
      labSeats: [seat('b', '2027-09-01T00:00:00.000Z'), seat('a', '2027-03-01T00:00:00.000Z')],
    })
    expect(m.labSeats.map((s) => s.userId)).toEqual(['a', 'b'])
    expect(m.funnel).toMatchObject({ labPacksGranted: 1, labPacksRevoked: 1 })
  })
})
