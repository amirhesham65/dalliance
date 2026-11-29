import type { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** What reached Convex. */
let sent: Headers[] = []

beforeEach(() => {
  sent = []
  vi.stubEnv('CONVEX_SITE_URL', 'https://convex.test')
  vi.stubEnv('AUTH_PROXY_SECRET', 'proxy-secret')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(new Headers(init.headers))
      return new Response('ok')
    }),
  )
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function call(path: string, headers: Record<string, string>) {
  vi.resetModules()
  const { GET } = await import('./route')
  await GET(new Request(`https://cloud.dalliance.io${path}`, { headers }) as unknown as NextRequest)
  return sent[0]
}

describe('the sign-up source through the auth proxy', () => {
  it("passes the website's attribution cookie on when a sign-in link is opened, sanitized", async () => {
    const headers = await call('/api/auth/magic-link/verify?token=t', { cookie: 'other=1; dalliance_ref=LI!', 'x-real-ip': '203.0.113.7' })
    expect(headers.get('x-dalliance-signup-source')).toBe('li')
    expect(headers.get('x-dalliance-client-ip')).toBe('203.0.113.7')
  })

  it("never passes it on any other request, like the app's", async () => {
    const headers = await call('/api/auth/get-session', { cookie: 'dalliance_ref=li' })
    expect(headers.has('x-dalliance-signup-source')).toBe(false)
  })

  it('drops a value the caller sent itself', async () => {
    const headers = await call('/api/auth/magic-link/verify?token=t', { 'x-dalliance-signup-source': 'forged' })
    expect(headers.has('x-dalliance-signup-source')).toBe(false)
    const both = (sent = [], await call('/api/auth/get-session', { 'x-dalliance-signup-source': 'forged' }))
    expect(both.has('x-dalliance-signup-source')).toBe(false)
  })
})
