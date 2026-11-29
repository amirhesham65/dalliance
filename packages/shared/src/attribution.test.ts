import { describe, expect, it } from 'vitest'
import { attributionDomain, consentOf, landingSource, readCookie, sanitizeSource, withSource } from './attribution'

describe('a source', () => {
  it('is lowercase, a-z 0-9 . _ - only, and at most 32 characters', () => {
    expect(sanitizeSource(' LI ')).toBe('li')
    expect(sanitizeSource('LinkedIn Ads!')).toBe('linkedinads')
    expect(sanitizeSource('news.ycombinator.com')).toBe('news.ycombinator.com')
    expect(sanitizeSource('<script>alert(1)</script>')).toBe('scriptalert1script')
    expect(sanitizeSource('x'.repeat(40))).toHaveLength(32)
    expect(sanitizeSource('ünï')).toBe('n')
    expect(sanitizeSource('  ')).toBeNull()
    expect(sanitizeSource(null)).toBeNull()
  })
})

describe('where a landing came from', () => {
  it('takes ?ref= first, then utm_source, then the referring host', () => {
    expect(landingSource({ ref: 'li', utmSource: 'newsletter', referrer: 'https://www.google.com/' })).toBe('li')
    expect(landingSource({ utmSource: 'Newsletter', referrer: 'https://www.google.com/' })).toBe('newsletter')
    expect(landingSource({ referrer: 'https://www.google.com/search?q=dalliance' })).toBe('google.com')
    expect(landingSource({ ref: '***', referrer: 'https://old.reddit.com/r/x' })).toBe('old.reddit.com')
  })

  it("is nothing for a direct visit or a click within Dalliance's own sites", () => {
    expect(landingSource({})).toBeNull()
    expect(landingSource({ referrer: 'https://dalliance.io/blog' })).toBeNull()
    expect(landingSource({ referrer: 'https://cloud.dalliance.io/sign-in' })).toBeNull()
    expect(landingSource({ referrer: 'https://preview-abc.vercel.app/', self: 'preview-abc.vercel.app' })).toBeNull()
    expect(landingSource({ referrer: 'not a url' })).toBeNull()
  })
})

describe('the cookie', () => {
  it('is shared with the cloud site on dalliance.io, and stays on its host anywhere else', () => {
    expect(attributionDomain('dalliance.io')).toBe('dalliance.io')
    expect(attributionDomain('www.dalliance.io')).toBe('dalliance.io')
    expect(attributionDomain('cloud.dalliance.io')).toBe('dalliance.io')
    expect(attributionDomain('localhost:3100')).toBeUndefined()
    expect(attributionDomain('evil-dalliance.io')).toBeUndefined()
    expect(attributionDomain('dalliance.io.example.com')).toBeUndefined()
  })

  it('is read by name from a cookie header', () => {
    expect(readCookie('a=1; dalliance_ref=li; b=2', 'dalliance_ref')).toBe('li')
    expect(readCookie('xdalliance_ref=li', 'dalliance_ref')).toBeNull()
    expect(readCookie(null, 'dalliance_ref')).toBeNull()
  })
})

describe('consent', () => {
  it('is accepted, declined, or not given', () => {
    expect(consentOf('accepted')).toBe('accepted')
    expect(consentOf('declined')).toBe('declined')
    expect(consentOf('yes')).toBeNull()
    expect(consentOf(null)).toBeNull()
  })
})

describe("a download link before the visitor has answered", () => {
  const origin = 'https://dalliance.io'

  it("carries the session's source as ?ref=", () => {
    expect(withSource('/download?from=hero&os=mac', 'li', origin)).toBe('/download?from=hero&os=mac&ref=li')
    expect(withSource('https://dalliance.io/download', 'Reddit!', origin)).toBe('/download?ref=reddit')
  })

  it('leaves every other link, a link with its own source, and a missing source alone', () => {
    expect(withSource('/blog', 'li', origin)).toBeNull()
    expect(withSource('https://example.com/download', 'li', origin)).toBeNull()
    expect(withSource('/download?ref=x', 'li', origin)).toBeNull()
    expect(withSource('/download', null, origin)).toBeNull()
  })
})
