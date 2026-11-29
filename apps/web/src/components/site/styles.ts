import { focusRing } from '@dalliance/brand/ui'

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
