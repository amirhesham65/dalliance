import { ATTRIBUTION_COOKIE, ATTRIBUTION_MAX_AGE, CONSENT_COOKIE, CONSENT_MAX_AGE, attributionDomain, sanitizeSource } from '@dalliance/shared/attribution'
import { type NextRequest, NextResponse } from 'next/server'

// The cookie banner's answer. Accept sets the attribution cookie, first touch only, and remembers the answer; Decline
// removes it and remembers the answer. Cookies are set here, on the server, so the attribution cookie can be
// HttpOnly. See docs/website.md#attribution
export async function POST(request: NextRequest) {
  // Only this site's own pages, never a form or script on another site
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response('Forbidden', { status: 403 })
  const body = (await request.json().catch(() => null)) as { choice?: unknown; source?: unknown } | null
  if (body?.choice !== 'accept' && body?.choice !== 'decline') return new Response('Bad request', { status: 400 })

  const domain = attributionDomain(request.nextUrl.hostname)
  const shared = { domain, path: '/', sameSite: 'lax' as const, secure: true }
  const response = new NextResponse(null, { status: 204 })
  // Strictly necessary: only the answer, so the banner doesn't ask again
  response.cookies.set(CONSENT_COOKIE, body.choice === 'accept' ? 'accepted' : 'declined', { ...shared, maxAge: CONSENT_MAX_AGE })
  if (body.choice === 'decline') {
    response.cookies.set(ATTRIBUTION_COOKIE, '', { ...shared, httpOnly: true, maxAge: 0 })
    return response
  }
  // First touch wins: a source already kept stays
  const source = sanitizeSource(typeof body.source === 'string' ? body.source : null)
  if (source && !request.cookies.has(ATTRIBUTION_COOKIE)) response.cookies.set(ATTRIBUTION_COOKIE, source, { ...shared, httpOnly: true, maxAge: ATTRIBUTION_MAX_AGE })
  return response
}
