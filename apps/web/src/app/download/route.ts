import { ATTRIBUTION_COOKIE, landingSource, sanitizeSource } from '@dalliance/shared/attribution'
import { Redis } from '@upstash/redis'
import { after, type NextRequest, userAgent } from 'next/server'
import { site } from '@/lib/site'

// Temporary: logs each download until there is a better home for it. Reads the Upstash Marketplace
// integration's KV_REST_API_* variables or UPSTASH_REDIS_REST_*; with neither set it only redirects
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
const redis = url && token ? new Redis({ url, token }) : null
/** The log keeps the newest entries only, so the free plan's storage never fills up */
const KEEP = 10_000

/**
 * Which installer: `os` and `arch` when a link names them, otherwise the visitor's system from the user agent. Windows
 * defaults to x64, which also runs on Arm PCs; browsers don't say which a PC has unless asked
 */
function installer(request: NextRequest, os: string | undefined): keyof typeof site.downloads {
  const params = request.nextUrl.searchParams
  const windows = (params.get('os') ?? (os === 'Windows' ? 'windows' : 'mac')) === 'windows'
  if (!windows) return 'mac'
  return params.get('arch') === 'arm64' ? 'windows-arm64' : 'windows-x64'
}

export function GET(request: NextRequest) {
  const ua = userAgent(request)
  const chosen = installer(request, ua.os.name)
  if (redis && !ua.isBot) {
    const h = request.headers
    const entry = {
      t: new Date().toISOString(),
      installer: chosen,
      from: request.nextUrl.searchParams.get('from'),
      // Where the visitor first came from: the attribution cookie, or this request's own source when it's the first landing
      source: attributionOf(request),
      // Vercel's geo headers; the city arrives URL-encoded. No IP is stored
      country: h.get('x-vercel-ip-country'),
      region: h.get('x-vercel-ip-country-region'),
      city: decode(h.get('x-vercel-ip-city')),
      referrer: source(h.get('referer'), request.nextUrl.host),
      browser: ua.browser.name ?? null,
      os: ua.os.name ?? null,
      device: ua.device.type ?? 'desktop',
    }
    // After the response, so a slow or failing write never holds up the download. One transaction, so the
    // list is trimmed in the same step it grows
    after(() =>
      redis
        .multi()
        .lpush('downloads', entry)
        .ltrim('downloads', 0, KEEP - 1)
        .exec()
        .catch((error) => console.error('download log failed', error)),
    )
  }
  return Response.redirect(site.downloads[chosen], 307)
}

/** The first-touch source, sanitized: the cookie the proxy set, or this request's own source. */
function attributionOf(request: NextRequest) {
  const stored = sanitizeSource(request.cookies.get(ATTRIBUTION_COOKIE)?.value)
  if (stored) return stored
  const params = request.nextUrl.searchParams
  return landingSource({ ref: params.get('ref'), utmSource: params.get('utm_source'), referrer: request.headers.get('referer'), self: request.nextUrl.hostname })
}

/** The page's path when the click came from this site, otherwise only the other site's host, never a query */
function source(referrer: string | null, self: string) {
  if (!referrer) return null
  try {
    const from = new URL(referrer)
    return from.host === self ? from.pathname : from.host
  } catch {
    return null
  }
}

function decode(value: string | null) {
  if (!value) return null
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
