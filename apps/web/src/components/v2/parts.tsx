import Link from 'next/link'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { focusRing } from '@dalliance/brand/ui'
import { AppleLogo } from '../Chrome'

/** The black pill every call to action on /v2 uses */
export const pill = `inline-flex items-center justify-center rounded-full bg-(--v-btn) font-semibold whitespace-nowrap text-(--v-btn-fg) transition-[background-color,transform] duration-150 ease-out hover:bg-(--v-btn-hover) active:scale-[0.98] motion-reduce:transition-none ${focusRing}`

/** Geist Serif, for every heading, the statement and the wordmarks. It has one weight, so never bold */
export const serif = 'font-(family-name:--font-geist-serif) font-normal'

/** Section headings: the big one opens a band, the smaller one sits over a row of cards */
export const h1 = `${serif} text-[40px] leading-[1.1] tracking-[-0.03em] text-balance text-(--v-ink) sm:text-[58px] sm:leading-[1.15]`
export const h2 = `${serif} text-[34px] leading-[1.15] tracking-[-0.025em] text-balance text-(--v-ink) sm:text-[44px]`

/** Every band shares one width and one vertical rhythm */
export const wrap = 'mx-auto w-full max-w-[1280px] px-4 sm:px-10'
export const band = 'py-20 sm:py-36'

/**
 * The mark at any size: sixteen squares on a 6 by 7 grid. `assemble` builds it square by square on load, in a
 * diagonal sweep from the top left, as .v2-assemble in globals.css draws it. With reduced motion it's simply there.
 */
export function BigMark({ className = '', assemble = false }: { className?: string; assemble?: boolean }) {
  return (
    <svg className={`block w-auto shrink-0 fill-current ${className}`} viewBox="0 0 6 7" shapeRendering="crispEdges" aria-hidden>
      {MARK_SQUARES.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={1}
          height={1}
          className={assemble ? 'v2-assemble' : undefined}
          style={assemble ? { animationDelay: `${(x + y) * 35}ms` } : undefined}
        />
      ))}
    </svg>
  )
}

/** `from` tells the download log which button was pressed. See docs/website.md */
export function Download({ from, large = false }: { from: string; large?: boolean }) {
  return (
    <a className={`${pill} ${large ? 'h-[46px] px-6 text-[16px]' : 'h-9 px-4 text-[14px]'}`} href={`/download?from=${from}`}>
      <AppleLogo />
      Download for Mac
    </a>
  )
}

export function Nav() {
  const links = [
    ['How it works', '#how'],
    ['Reproducibility', '#reproducible'],
    ['Privacy', '#privacy'],
    ['Pricing', '#pricing'],
    ['FAQ', '#faq'],
  ] as const
  return (
    <header className="sticky top-0 z-30 bg-(--v-canvas)/85 backdrop-blur-md">
      <nav aria-label="Primary" className="relative flex h-[68px] items-center justify-between px-4 sm:px-8">
        <Link href="/v2" aria-label="Dalliance home" className="flex items-center gap-2.5 text-(--v-ink)">
          <BigMark className="h-6" />
          <span className={`${serif} text-[21px] tracking-[-0.02em]`}>Dalliance</span>
        </Link>
        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-8 text-[15px] font-medium text-(--v-muted) lg:flex">
          {links.map(([label, href]) => (
            <li key={href}>
              <a className="transition-colors duration-150 hover:text-(--v-ink)" href={href}>
                {label}
              </a>
            </li>
          ))}
          <li>
            <Link className="transition-colors duration-150 hover:text-(--v-ink)" href="/blog">
              Blog
            </Link>
          </li>
        </ul>
        <div className="flex items-center gap-2">
          <Download from="v2-bar" />
        </div>
      </nav>
    </header>
  )
}
