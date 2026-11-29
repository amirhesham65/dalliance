'use client'

import { CONSENT_COOKIE, type Consent, PENDING_SOURCE_KEY, consentOf, landingSource, readCookie, withSource } from '@dalliance/shared/attribution'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { pill } from './styles'

/** Dispatched by "Cookie settings" links to open the banner again. */
export const COOKIE_SETTINGS_EVENT = 'dalliance:cookie-settings'

const session = {
  get: () => {
    try {
      return sessionStorage.getItem(PENDING_SOURCE_KEY)
    } catch {
      return null
    }
  },
  set: (value: string) => {
    try {
      sessionStorage.setItem(PENDING_SOURCE_KEY, value)
    } catch {}
  },
  clear: () => {
    try {
      sessionStorage.removeItem(PENDING_SOURCE_KEY)
    } catch {}
  },
}

const answer = (choice: 'accept' | 'decline', source?: string | null) =>
  fetch('/api/consent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ choice, source: source ?? undefined }) }).catch(() => null)

/**
 * Asks once whether the site may keep, in a cookie for 90 days, which link brought the visitor. Until the visitor
 * accepts, the source stays in this tab's sessionStorage only, so a download in the same visit still counts it. Not
 * modal: the page works around it. See docs/website.md#attribution
 */
const noSubscription = () => () => {}

export function CookieBanner() {
  // The stored answer. The server and the first render don't know it, so nothing shows until the browser says
  const cookie = useSyncExternalStore(noSubscription, () => readCookie(document.cookie, CONSENT_COOKIE) ?? '', () => null)
  const [answered, setAnswered] = useState<Consent | null>(null)
  const [reopened, setReopened] = useState(false)
  const heading = useRef<HTMLParagraphElement>(null)
  const consent = answered ?? consentOf(cookie)

  useEffect(() => {
    const stored = consentOf(readCookie(document.cookie, CONSENT_COOKIE))
    const params = new URLSearchParams(location.search)
    const source = landingSource({ ref: params.get('ref'), utmSource: params.get('utm_source'), referrer: document.referrer, self: location.hostname })
    // Accepted: a landing with a source sets the cookie if there's none yet. Undecided: keep it for this tab only
    if (stored === 'accepted' && source) void answer('accept', source)
    else if (stored == null && source && !session.get()) session.set(source)

    const reopen = () => {
      setReopened(true)
      requestAnimationFrame(() => heading.current?.focus())
    }
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen)
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen)
  }, [])

  // Before an answer, a download link in this visit carries the tab's source as ?ref=. Nothing is stored for it
  useEffect(() => {
    if (cookie === null || consent !== null) return
    const carry = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      const href = link && withSource(link.getAttribute('href') ?? '', session.get(), location.origin)
      if (link && href) link.setAttribute('href', href)
    }
    document.addEventListener('click', carry, true)
    return () => document.removeEventListener('click', carry, true)
  }, [cookie, consent])

  const choose = async (choice: 'accept' | 'decline') => {
    const source = session.get()
    session.clear()
    setAnswered(choice === 'accept' ? 'accepted' : 'declined')
    setReopened(false)
    await answer(choice, source)
  }

  if (cookie === null || (consent != null && !reopened)) return null
  const button = `${pill} h-10 flex-1 px-5 text-[14px]`
  return (
    <section
      aria-labelledby="cookie-banner-title"
      className="fixed inset-x-4 bottom-4 z-30 rounded-2xl bg-(--s-card) p-5 text-[14px] leading-[1.55] text-(--s-soft) shadow-(--s-card-shadow) sm:right-auto sm:left-6 sm:bottom-6 sm:max-w-[380px]"
    >
      <p id="cookie-banner-title" ref={heading} tabIndex={-1} className="font-semibold text-(--s-ink) outline-none">
        One cookie, if you agree
      </p>
      <p className="mt-1.5">
        May we remember which link brought you here? It&apos;s one first-party cookie for 90 days, only to count which links bring visitors and sign-ups.
        No tracking across sites.{' '}
        <a href="/privacy#site" className="text-(--s-ink) underline underline-offset-4 hover:no-underline">
          Privacy
        </a>
      </p>
      {consent && <p className="mt-1.5 text-(--s-muted)">Your current choice: {consent === 'accepted' ? 'accepted' : 'declined'}.</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" className={button} onClick={() => void choose('accept')}>
          Accept
        </button>
        <button type="button" className={button} onClick={() => void choose('decline')}>
          Decline
        </button>
      </div>
    </section>
  )
}

/** Opens the banner again, to change the answer. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))}>
      Cookie settings
    </button>
  )
}
