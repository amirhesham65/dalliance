import { describe, expect, it, vi } from 'vitest'

vi.mock('./billing', async (importOriginal) => ({ ...(await importOriginal<typeof import('./billing')>()), polar: {} }))

const { recordSignup, subscriptionChange, subscriptionSeen } = await import('./funnel')
const { webhookUser } = await import('./billing')

type Row = Record<string, unknown> & { _id: string }

/** The tables the webhook mutation touches, with equality lookups. */
function fakeDb(grants: Row[] = []) {
  const tables: Record<string, Row[]> = { grants, funnelEvents: [], subscriptionPlans: [] }
  const lookup = (table: string, range: (q: unknown) => unknown) => {
    const want: Record<string, unknown> = {}
    const q = { eq: (f: string, v: unknown) => ((want[f] = v), q) }
    range(q)
    return tables[table].filter((r) => Object.entries(want).every(([f, v]) => r[f] === v))
  }
  const db = {
    query: (table: string) => ({
      withIndex: (_i: string, range: (q: unknown) => unknown) => ({
        unique: async () => lookup(table, range)[0] ?? null,
        first: async () => lookup(table, range)[0] ?? null,
      }),
    }),
    insert: async (table: string, doc: Record<string, unknown>) => void tables[table].push({ ...doc, _id: `${table}${tables[table].length}` }),
    patch: async (id: string, patch: Record<string, unknown>) => void Object.assign(Object.values(tables).flat().find((r) => r._id === id)!, patch),
  }
  return { db, tables }
}

type Args = { subscriptionId: string; userId: string | null; plan: string | null }
const seen = (ctx: unknown, args: Args) => (subscriptionSeen as unknown as { _handler: (ctx: unknown, args: Args) => Promise<void> })._handler(ctx, args)

describe('subscription webhooks in the funnel', () => {
  it('tell a new subscriber, a plan change and a repeat apart', () => {
    expect(subscriptionChange(undefined, 'pro')).toEqual({ kind: 'subscribed', plan: 'pro' })
    expect(subscriptionChange('pro', 'pro_annual')).toEqual({ kind: 'plan_changed', from: 'pro', plan: 'pro_annual' })
    expect(subscriptionChange('pro', 'pro')).toBeNull()
    expect(subscriptionChange(undefined, null)).toBeNull()
  })

  it('record a Starter conversion once, then a switch to annual, however often Polar retries', async () => {
    const { db, tables } = fakeDb([{ _id: 'g', userId: 'ada', kind: 'starter' }])
    for (let i = 0; i < 2; i++) await seen({ db }, { subscriptionId: 'sub_1', userId: 'ada', plan: 'pro' })
    for (let i = 0; i < 2; i++) await seen({ db }, { subscriptionId: 'sub_1', userId: null, plan: 'pro_annual' })
    expect(tables.funnelEvents.map(({ kind, userId, plan, from, fromStarter }) => ({ kind, userId, plan, from, fromStarter }))).toEqual([
      { kind: 'subscribed', userId: 'ada', plan: 'pro', from: undefined, fromStarter: true },
      { kind: 'plan_changed', userId: 'ada', plan: 'pro_annual', from: 'pro', fromStarter: undefined },
    ])
  })

  it("marks a subscriber who never had Starter, and skips a product that isn't ours", async () => {
    const { db, tables } = fakeDb()
    await seen({ db }, { subscriptionId: 'sub_2', userId: 'bob', plan: 'pro_annual' })
    await seen({ db }, { subscriptionId: 'sub_3', userId: 'bob', plan: null })
    expect(tables.funnelEvents).toEqual([expect.objectContaining({ kind: 'subscribed', fromStarter: false })])
  })

  it('find the user in the subscription metadata our checkout set, or the customer', () => {
    expect(webhookUser({ metadata: { userId: 'ada' } })).toBe('ada')
    expect(webhookUser({ metadata: {}, customer: { metadata: { userId: 'bob' } } })).toBe('bob')
    expect(webhookUser({ metadata: {}, customer: { metadata: {}, externalId: 'cat' } })).toBe('cat')
    expect(webhookUser({ metadata: { userId: 7 } })).toBeNull()
  })
})

describe('signupSource', () => {
  type Args = { userId: string; source: string | null }
  const record = (ctx: unknown, args: Args) => (recordSignup as unknown as { _handler: (ctx: unknown, args: Args) => Promise<void> })._handler(ctx, args)

  it('is written once at creation, sanitized, and never overwritten', async () => {
    const rows: Record<string, unknown>[] = []
    const db = {
      query: () => ({ withIndex: (_i: string, range: (q: { eq: (f: string, v: string) => unknown }) => unknown) => {
        let id = ''
        range({ eq: (_f, v) => (id = v) })
        return { first: async () => rows.find((r) => r.userId === id) ?? null }
      } }),
      insert: async (_t: string, doc: Record<string, unknown>) => void rows.push(doc),
    }
    await record({ db }, { userId: 'ada', source: 'LI' })
    await record({ db }, { userId: 'ada', source: 'rd' })
    await record({ db }, { userId: 'bob', source: null })
    await record({ db }, { userId: 'cat', source: '<<>>' })
    expect(rows.map(({ userId, source }) => ({ userId, source }))).toEqual([
      { userId: 'ada', source: 'li' },
      { userId: 'bob', source: 'direct' },
      { userId: 'cat', source: 'direct' },
    ])
  })
})
