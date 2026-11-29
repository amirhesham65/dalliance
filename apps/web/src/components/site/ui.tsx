import Link from 'next/link'
import type { ReactNode } from 'react'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { focusRing } from '@dalliance/brand/ui'
import { site } from '@/lib/site'

/** The black pill every call to action uses */
export const pill = `inline-flex items-center justify-center rounded-full bg-(--s-btn) font-semibold whitespace-nowrap text-(--s-btn-fg) transition-[background-color,transform] duration-150 ease-out hover:bg-(--s-btn-hover) active:scale-[0.98] motion-reduce:transition-none ${focusRing}`

/** Geist Serif, for every heading, the statement and the wordmarks. It has one weight, so never bold */
export const serif = 'font-(family-name:--font-geist-serif) font-normal'

/** Section headings: the big one opens a band, the smaller one sits over a row of cards */
export const h1 = `${serif} text-[34px] leading-[1.1] tracking-[-0.03em] text-balance text-(--s-ink) sm:text-[58px] sm:leading-[1.15]`
export const h2 = `${serif} text-[34px] leading-[1.15] tracking-[-0.025em] text-balance text-(--s-ink) sm:text-[44px]`

/** Every band shares one width and one vertical rhythm */
export const wrap = 'mx-auto w-full max-w-[1280px] px-4 sm:px-10'
export const band = 'py-20 sm:py-36'

/** The small uppercase label over a heading */
export const eyebrow = 'text-[13px] font-semibold tracking-[0.06em] text-(--s-muted) uppercase'

/** The mark at any size: sixteen squares on a 6 by 7 grid. `assemble` builds it square by square on load, in a
 * diagonal sweep from the top left, as .site-assemble in globals.css draws it. With reduced motion it's simply there. */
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
          className={assemble ? 'site-assemble' : undefined}
          style={assemble ? { animationDelay: `${(x + y) * 35}ms` } : undefined}
        />
      ))}
    </svg>
  )
}

function AppleLogo() {
  return (
    // Sized to the cap height, and nudged up a hair so the leaf does not sit low against the label
    <svg className="-mt-[0.12em] mr-[0.45em] size-[0.9em] shrink-0 fill-current" viewBox="0 0 814 1000" aria-hidden>
      <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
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

/** Links into the home page's sections, absolute so they work from the blog and the privacy page too */
const sections = [
  ['How it works', '/#how'],
  ['Reproducibility', '/#reproducible'],
  ['Privacy', '/#privacy'],
  ['Pricing', '/#pricing'],
  ['FAQ', '/#faq'],
] as const

export function Nav() {
  return (
    <header className="sticky top-0 z-30 bg-(--s-canvas)/85 backdrop-blur-md">
      <nav aria-label="Primary" className="relative flex h-[68px] items-center justify-between px-4 sm:px-8">
        <Link href="/" aria-label="Dalliance home" className="flex items-center gap-2.5 text-(--s-ink)">
          <BigMark className="h-6" />
          <span className={`${serif} text-[21px] tracking-[-0.02em]`}>Dalliance</span>
        </Link>
        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-8 text-[15px] font-medium text-(--s-muted) lg:flex">
          {sections.map(([label, href]) => (
            <li key={href}>
              <Link className="transition-colors duration-150 hover:text-(--s-ink)" href={href}>
                {label}
              </Link>
            </li>
          ))}
          <li>
            <Link className="transition-colors duration-150 hover:text-(--s-ink)" href="/blog">
              Blog
            </Link>
          </li>
        </ul>
        <Download from="bar" />
      </nav>
    </header>
  )
}

export function Footer() {
  const groups: [string, [string, string, boolean?][]][] = [
    ['Product', [...sections.map(([label, href]): [string, string] => [label, href]), ['Download for Mac', '/download?from=footer']]],
    ['Resources', [['Blog', '/blog'], ['RSS feed', '/blog/rss.xml'], ['Releases', 'https://github.com/amirhesham65/dalliance-releases/releases', true]]],
    ['Information', [['Support', `mailto:${site.supportEmail}`], ['Privacy policy', '/privacy']]],
  ]
  return (
    <footer className="overflow-hidden px-6 pt-16 sm:px-8 sm:pt-24">
      <div className="grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 lg:grid-cols-[repeat(3,1fr)_1.2fr]">
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-[18px] font-medium text-(--s-ink)">{title}</h2>
            <ul className="mt-5 space-y-3.5 text-[16px] text-(--s-muted)">
              {links.map(([label, href, external]) => (
                <li key={label}>
                  <a href={href} className="transition-colors hover:text-(--s-ink)" {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div className="col-span-2 text-[16px] leading-[1.6] text-(--s-muted) sm:col-span-1">
          <p>
            Designed and built by <span className="text-(--s-ink)">{site.author}</span>
          </p>
          <p className="mt-4">© 2026</p>
        </div>
      </div>
      <p
        aria-hidden
        className={`pointer-events-none mt-20 -mb-[0.24em] text-center ${serif} text-[23vw] leading-[0.9] tracking-[-0.04em] text-(--s-tile) select-none`}
      >
        dalliance
      </p>
    </footer>
  )
}

/** The opening of an inner page: a small label, the serif headline and a line under it */
export function PageHeader({ eyebrow: label, title, children }: { eyebrow?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className={`${wrap} pt-16 pb-12 sm:pt-28 sm:pb-16`}>
      {label && <p className={`${eyebrow} mb-5`}>{label}</p>}
      <h1 className={`${serif} max-w-[20ch] text-[40px] leading-[1.08] tracking-[-0.03em] text-balance text-(--s-ink) sm:text-[64px]`}>{title}</h1>
      {children && <div className="mt-6 max-w-[56ch] text-[17px] leading-[1.55] text-pretty text-(--s-muted) sm:text-[19px]">{children}</div>}
    </div>
  )
}

/** Nav, the page and the footer, for every page but the home page, which lays out its own hero */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav />
      <main id="main">{children}</main>
      <Footer />
    </>
  )
}
