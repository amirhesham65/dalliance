import Link from 'next/link'
import type { ReactNode } from 'react'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { site } from '@/lib/site'
import { Download } from './Download'
import { eyebrow, serif, wrap } from './styles'
import { CookieSettingsButton } from './CookieBanner'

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

/** Every installer by name, under a download button, so a visitor can pick another system or Windows on Arm */
export function Platforms({ from, className = '' }: { from: string; className?: string }) {
  const link = 'text-(--s-ink) underline decoration-(--s-faint) underline-offset-2 transition-colors hover:decoration-(--s-ink)'
  return (
    <p className={`text-[13px] text-(--s-muted) ${className}`}>
      For{' '}
      <a className={link} href={`/download?from=${from}&os=mac`}>
        Mac
      </a>{' '}
      and Windows (
      <a className={link} href={`/download?from=${from}&os=windows&arch=x64`}>
        x64
      </a>
      ,{' '}
      <a className={link} href={`/download?from=${from}&os=windows&arch=arm64`}>
        Arm
      </a>
      ).
    </p>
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
    ['Product', [...sections.map(([label, href]): [string, string] => [label, href]), ['Download for Mac', '/download?from=footer&os=mac'], ['Download for Windows', '/download?from=footer&os=windows']]],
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
              {title === 'Information' && (
                <li>
                  <CookieSettingsButton className="cursor-pointer transition-colors hover:text-(--s-ink)" />
                </li>
              )}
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
