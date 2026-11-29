import { ATTRIBUTION_COOKIE, ATTRIBUTION_MAX_AGE, attributionDomain, landingSource } from '@dalliance/shared/attribution'
import { type NextRequest, NextResponse } from 'next/server'

// Where a visitor came from, kept in one first-party cookie so the cloud site can count which links bring sign-ups.
// The first landing that carries a source sets it, and nothing overwrites it. No script, no third party: the
// response sets it. See docs/website.md#attribution
export function proxy(request: NextRequest) {
  const response = NextResponse.next()
  if (request.cookies.has(ATTRIBUTION_COOKIE)) return response
  const params = request.nextUrl.searchParams
  const source = landingSource({ ref: params.get('ref'), utmSource: params.get('utm_source'), referrer: request.headers.get('referer'), self: request.nextUrl.hostname })
  if (!source) return response
  response.cookies.set(ATTRIBUTION_COOKIE, source, {
    domain: attributionDomain(request.nextUrl.hostname),
    path: '/',
    maxAge: ATTRIBUTION_MAX_AGE,
    sameSite: 'lax',
    secure: true,
    // The pages never read it; only the servers do
    httpOnly: true,
  })
  return response
}

export const config = {
  // Pages and /download, never Next's own files, images or the feed
  matcher: ['/((?!_next/|api/|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|avif|txt|xml|webmanifest|woff2?)$).*)'],
}
