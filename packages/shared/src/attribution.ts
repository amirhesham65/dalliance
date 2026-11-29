/**
 * Where a visitor came from, for counting which links bring visitors and sign-ups. The website records it once, on
 * the first landing that carries a source, in one first-party cookie on the parent domain, so the cloud site, where
 * sign-in happens, reads the same cookie. No third party sees it, and the desktop app never sends it. See
 * docs/website.md#attribution.
 */

/** The cookie's name. Its value is a source, sanitized. */
export const ATTRIBUTION_COOKIE = 'dalliance_ref'

/** How long the cookie lasts: 90 days. */
export const ATTRIBUTION_MAX_AGE = 90 * 24 * 60 * 60

/** The parent domain of dalliance.io and cloud.dalliance.io, which the cookie is set on so both can read it. */
export const ATTRIBUTION_DOMAIN = 'dalliance.io'

/** What a sign-up without a source counts as. */
export const DIRECT = 'direct'

/** A source as stored: lowercase, only `a-z`, `0-9`, `.`, `_` and `-`, at most 32 characters. Null when nothing is left. */
export function sanitizeSource(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32)
  return clean || null
}

/** True for dalliance.io and its subdomains: a click within Dalliance isn't a source. */
const ours = (host: string) => host === ATTRIBUTION_DOMAIN || host.endsWith(`.${ATTRIBUTION_DOMAIN}`)

/**
 * The source of a landing: `?ref=` (short channel codes like `li`, `bx`, `x`, `rd`), else `utm_source`, else the
 * referring site's host without `www.`, unless that's Dalliance itself. Null for a direct visit.
 */
export function landingSource(input: { ref?: string | null; utmSource?: string | null; referrer?: string | null; self?: string | null }): string | null {
  const ref = sanitizeSource(input.ref)
  if (ref) return ref
  const utm = sanitizeSource(input.utmSource)
  if (utm) return utm
  if (!input.referrer) return null
  let host: string
  try {
    host = new URL(input.referrer).hostname.toLowerCase()
  } catch {
    return null
  }
  if (ours(host) || host === input.self?.toLowerCase() || host === 'localhost') return null
  return sanitizeSource(host.replace(/^www\./, ''))
}

/**
 * The cookie's `Domain` for a request to `host`: the parent domain on dalliance.io and its subdomains, so the
 * cloud site shares it. Anywhere else, like a preview deployment or localhost, none, so it stays on that host.
 */
export function attributionDomain(host: string | null | undefined): string | undefined {
  const name = host?.toLowerCase().replace(/:\d+$/, '')
  return name && ours(name) ? ATTRIBUTION_DOMAIN : undefined
}

/** A cookie header's value for one name, or null. */
export function readCookie(header: string | null | undefined, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim())
      } catch {
        return null
      }
    }
  }
  return null
}
