import type { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Billing runs after the response. The tests that look at it run the queued work themselves
const afterTasks = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('next/server', () => ({ after: (task: () => unknown) => afterTasks.push(task) }))

const sees = { modalities: { input: ['text', 'image'], output: ['text'] } }
const price = (input: string, output: string) => ({ pricing: { input, output } })
const MODELS = [
  { id: 'anthropic/claude-sonnet-5.5', zdr: 'all', ...sees, ...price('0.000002', '0.00001') },
  { id: 'openai/gpt-6-luna', zdr: 'some', ...sees, ...price('0.0000001', '0.0000005') },
  { id: 'anthropic/claude-opus-5.5', zdr: 'all', ...sees, ...price('0.000004', '0.00002') },
  { id: 'anthropic/claude-fable-5.1', zdr: 'none', ...sees, ...price('0.00001', '0.00005') },
  { id: 'zai/glm-5', zdr: 'all', modalities: { input: ['text'], output: ['text'] } },
]

/** What reached the gateway's language-model endpoint. */
let sent: unknown[] = []
/** The plan Convex answers with, and what each authorize call carried. */
let plan = 'pro'
let authorized: Headers[] = []
let authorizeUrls: string[] = []
/** What the proxy reported to Convex after a call. */
let reported: unknown[] = []

function gateway(url: string, init?: RequestInit): Response {
  if (new URL(url).pathname === '/gateway/authorize') {
    authorized.push(new Headers(init?.headers))
    authorizeUrls.push(url)
    return Response.json({ ok: true, userId: 'user_1', plan })
  }
  if (new URL(url).pathname === '/gateway/report') {
    reported.push(JSON.parse(String(init?.body)))
    return Response.json({ ok: true })
  }
  if (url.includes('/v1/generation?')) return Response.json({ data: { total_cost: 0.0123 } })
  if (url.endsWith('/v1/models')) return Response.json({ data: MODELS })
  if (url.endsWith('/v4/ai/config')) return Response.json({ models: MODELS.map(({ id }) => ({ id, name: id })) })
  if (url.endsWith('/v4/ai/language-model')) {
    sent.push(JSON.parse(String(init?.body)))
    return new Response('data: {"type":"finish"}\n\n', { headers: { 'content-type': 'text/event-stream' } })
  }
  return new Response('not found', { status: 404 })
}

async function route() {
  vi.resetModules()
  return import('./route')
}

function call(path: string, init: { model?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const get = path === 'config' || path === 'access'
  const request = new Request(`https://cloud.test/api/ai/${path}`, {
    method: get ? 'GET' : 'POST',
    headers: { authorization: 'Bearer token', 'content-type': 'application/json', ...(init.model ? { 'ai-language-model-id': init.model } : {}), ...init.headers },
    body: get ? undefined : JSON.stringify(init.body ?? { prompt: [] }),
  })
  return { request: request as unknown as NextRequest, context: { params: Promise.resolve({ path: [path] }) } }
}

beforeEach(() => {
  sent = []
  plan = 'pro'
  authorized = []
  authorizeUrls = []
  reported = []
  afterTasks.length = 0
  vi.stubEnv('CONVEX_SITE_URL', 'https://convex.test')
  vi.stubEnv('AUTH_PROXY_SECRET', 'proxy-secret')
  vi.stubEnv('AI_GATEWAY_API_KEY', 'gateway-key')
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => gateway(String(input), init)))
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('model calls through the proxy', () => {
  it('reach the gateway with zero data retention on, even when the app turned it off', async () => {
    const { POST } = await route()
    const body = { prompt: [], providerOptions: { gateway: { zeroDataRetention: false }, openai: { reasoningEffort: 'low' } } }
    const { request, context } = call('language-model', { model: 'openai/gpt-6-luna', body })
    const res = await POST(request, context)
    expect(res.status).toBe(200)
    expect(sent).toEqual([{ prompt: [], providerOptions: { gateway: { zeroDataRetention: true }, openai: { reasoningEffort: 'low' } } }])
  })

  it('carry the flag when the app sent no options at all', async () => {
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5' })
    await POST(request, context)
    expect(sent).toEqual([{ prompt: [], providerOptions: { gateway: { zeroDataRetention: true } } }])
  })

  it('refuse a model with no zero-data-retention provider, without calling the gateway', async () => {
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-fable-5.1' })
    const res = await POST(request, context)
    expect(res.status).toBe(403)
    expect((await res.json()).error.type).toBe('dalliance_account')
    expect(sent).toEqual([])
  })

  it("refuse a model that can't read images, and leave it out of the list", async () => {
    const { GET, POST } = await route()
    const glm = call('language-model', { model: 'zai/glm-5' })
    const res = await POST(glm.request, glm.context)
    expect(res.status).toBe(403)
    expect((await res.json()).error.message).toMatch(/read images/)
    expect(sent).toEqual([])
    const list = call('config')
    const ids = ((await (await GET(list.request, list.context)).json()) as { models: { id: string }[] }).models.map((m) => m.id)
    expect(ids).toEqual(['anthropic/claude-sonnet-5.5', 'openai/gpt-6-luna', 'anthropic/claude-opus-5.5'])
  })

  it('refuse a gateway fallback to such a model', async () => {
    const { POST } = await route()
    const body = { prompt: [], providerOptions: { gateway: { models: ['anthropic/claude-fable-5.1'] } } }
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5', body })
    expect((await POST(request, context)).status).toBe(403)
    expect(sent).toEqual([])
  })

  it("refuse every call while the model list can't be read", async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => (String(input).endsWith('/v1/models') ? new Response('down', { status: 503 }) : gateway(String(input), init))))
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5' })
    expect((await POST(request, context)).status).toBe(502)
    expect(sent).toEqual([])
  })
})

describe('with zero data retention switched off on the deployment', () => {
  it('sends calls without the flag, and still only offers qualifying models', async () => {
    vi.stubEnv('ZERO_DATA_RETENTION', 'off')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5' })
    expect((await POST(request, context)).status).toBe(200)
    expect(sent).toEqual([{ prompt: [] }])
    const fable = call('language-model', { model: 'anthropic/claude-fable-5.1' })
    expect((await POST(fable.request, fable.context)).status).toBe(403)
  })

  it('keeps the flag for any other value', async () => {
    vi.stubEnv('ZERO_DATA_RETENTION', 'false')
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5' })
    await POST(request, context)
    expect(sent).toEqual([{ prompt: [], providerOptions: { gateway: { zeroDataRetention: true } } }])
  })
})

describe('gateway refusals', () => {
  it('turn the paid-plan refusal of zero data retention into a message about the service, not the key', async () => {
    const body = { error: { message: 'Zero Data Retention (ZDR) is only available for Pro and Enterprise plans. Current plan: hobby.', type: 'permission_denied', param: { name: 'ZdrUnauthorizedError' } } }
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => (String(input).endsWith('/v4/ai/language-model') ? Response.json(body, { status: 403 }) : gateway(String(input), init))))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5' })
    const res = await POST(request, context)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: { message: expect.stringMatching(/^Hosted models aren't available right now/), type: 'dalliance_account' } })
  })

  it('pass any other gateway error through as it came', async () => {
    const body = { error: { message: 'Rate limited', type: 'rate_limit_exceeded' } }
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => (String(input).endsWith('/v4/ai/language-model') ? Response.json(body, { status: 429 }) : gateway(String(input), init))))
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5' })
    const res = await POST(request, context)
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual(body)
  })
})

describe('the model list through the proxy', () => {
  it('only offers models with a zero-data-retention provider', async () => {
    const { GET } = await route()
    const { request, context } = call('config')
    const res = await GET(request, context)
    expect(res.status).toBe(200)
    expect((await res.json()).models.map((m: { id: string }) => m.id)).toEqual(['anthropic/claude-sonnet-5.5', 'openai/gpt-6-luna', 'anthropic/claude-opus-5.5'])
  })
})

describe('plans', () => {
  it('let Pro run every offered model', async () => {
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-opus-5.5' })
    expect((await POST(request, context)).status).toBe(200)
    expect(sent).toHaveLength(1)
  })

  it('let Starter run the default model and cheaper ones', async () => {
    plan = 'starter'
    const { POST } = await route()
    for (const model of ['anthropic/claude-sonnet-5.5', 'openai/gpt-6-luna']) {
      const { request, context } = call('language-model', { model })
      expect((await POST(request, context)).status).toBe(200)
    }
    expect(sent).toHaveLength(2)
  })

  it('refuse a Pro model on Starter, without calling the gateway', async () => {
    plan = 'starter'
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-opus-5.5' })
    const res = await POST(request, context)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: { message: expect.stringMatching(/^This model is on Dalliance Pro/), type: 'dalliance_account' } })
    expect(sent).toEqual([])
  })

  it('refuse a Pro model reached through a gateway fallback on Starter', async () => {
    plan = 'starter'
    const { POST } = await route()
    const body = { prompt: [], providerOptions: { gateway: { models: [{ model: 'anthropic/claude-opus-5.5' }] } } }
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5', body })
    expect((await POST(request, context)).status).toBe(403)
    expect(sent).toEqual([])
  })

  it('treat a plan Convex left out as Starter', async () => {
    plan = 'unknown'
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-opus-5.5' })
    expect((await POST(request, context)).status).toBe(403)
  })

  it("tell the app the caller's plan and the listed models it can't run", async () => {
    plan = 'starter'
    const { GET } = await route()
    const { request, context } = call('access')
    expect(await (await GET(request, context)).json()).toEqual({ plan: 'starter', locked: ['anthropic/claude-opus-5.5'] })
    plan = 'pro'
    const again = call('access')
    expect(await (await GET(again.request, again.context)).json()).toEqual({ plan: 'pro', locked: [] })
    // Both only check the sign-in, so an account with no credits left still sees its plan
    expect(authorizeUrls).toEqual(['https://convex.test/gateway/authorize?check=account', 'https://convex.test/gateway/authorize?check=account'])
  })

  it("send Convex Vercel's caller address, never one the app made up", async () => {
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'anthropic/claude-sonnet-5.5', headers: { 'x-real-ip': '203.0.113.7', 'x-dalliance-client-ip': '10.0.0.1' } })
    await POST(request, context)
    expect(authorized[0].get('x-dalliance-client-ip')).toBe('203.0.113.7')
    const bare = call('language-model', { model: 'anthropic/claude-sonnet-5.5', headers: { 'x-dalliance-client-ip': '10.0.0.1' } })
    await POST(bare.request, bare.context)
    expect(authorized[1].has('x-dalliance-client-ip')).toBe(false)
  })

  it('report the cost against the plan the call was authorized on', async () => {
    plan = 'starter'
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/v4/ai/language-model') ? new Response('data: {"type":"finish","providerMetadata":{"gateway":{"generationId":"gen_abc"}}}\n\n') : gateway(String(input), init),
    ))
    const { POST } = await route()
    const { request, context } = call('language-model', { model: 'openai/gpt-6-luna' })
    const res = await POST(request, context)
    await res.text()
    await Promise.all(afterTasks.map((task) => task()))
    expect(reported).toEqual([{ userId: 'user_1', generationId: 'gen_abc', model: 'openai/gpt-6-luna', costUsd: 0.0123, plan: 'starter' }])
  })
})
