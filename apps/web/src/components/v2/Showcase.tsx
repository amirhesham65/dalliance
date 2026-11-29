'use client'

import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { focusRing } from '@dalliance/brand/ui'
import { Python } from '../demo/Python'

/** A tile's own drawing of one part of the app, in the app's palette (.demo) */
const card = 'demo rounded-xl bg-(--a-bg) text-(--a-fg) shadow-(--a-shadow) font-sans'

const code = `from lifelines import KaplanMeierFitter

km = KaplanMeierFitter()
for arm, group in df.groupby('arm'):
    km.fit(group['months'], group['died'], label=arm)
    km.plot_survival_function(ax=ax)`

const tiles: { lead: string; body: string; art: ReactNode }[] = [
  {
    lead: 'Ask in words.',
    body: 'An answer, its table and its code.',
    art: (
      <div className={`${card} w-full max-w-[300px] p-5 text-[12px] leading-[1.55]`}>
        <p className="text-[14px] font-medium">Median survival by arm</p>
        <p className="mt-2 text-(--a-muted)">
          Survival measured <u className="decoration-(--a-ref) decoration-dotted underline-offset-2">from randomisation</u>, in{' '}
          <u className="decoration-(--a-ref) decoration-dotted underline-offset-2">all patients</u>, compared with a{' '}
          <u className="decoration-(--a-ref) decoration-dotted underline-offset-2">log-rank test</u>.
        </p>
        <p className="mt-3 font-serif text-[14px] leading-[1.45]">Patients on the new regimen lived longer, and the gap holds at two years.</p>
        <div className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md bg-(--a-border) text-[11px]">
          {/* From the hero demo's data.json: survival from randomisation, all patients */}
          {['Arm', 'Median', '2-year', 'New regimen', '31.1 mo', '57%', 'Standard', '21.6 mo', '46%'].map((c, i) => (
            <span key={i} className={`bg-(--a-bg) px-2 py-1 ${i < 3 ? 'text-(--a-muted)' : 'tabular-nums'}`}>
              {c}
            </span>
          ))}
        </div>
      </div>
    ),
  },
  {
    lead: 'It asks first.',
    body: 'When a guess would change the result.',
    art: (
      <div className={`${card} w-full max-w-[300px] p-5 text-[12.5px] leading-[1.55]`}>
        <p className="text-(--a-muted)">Before I write the code:</p>
        <p className="mt-2 text-[14px] font-medium leading-[1.45]">31 patients switched arms. Count them by intention to treat or per protocol?</p>
        <div className="mt-4 flex flex-col gap-2">
          <span className="rounded-lg bg-(--a-ink) px-3 py-2 text-center text-[12px] font-medium text-(--a-bg)">Intention to treat</span>
          <span className="rounded-lg border border-(--a-border) px-3 py-2 text-center text-[12px] font-medium">Per protocol</span>
        </div>
      </div>
    ),
  },
  {
    lead: 'Fix a guess.',
    body: 'Click an underlined assumption and pick another reading.',
    art: (
      <div className="relative w-full max-w-[300px]">
        <div className={`${card} p-5 text-[12.5px] leading-[1.6] text-(--a-muted)`}>
          Survival measured <span className="rounded-sm bg-(--a-ref)/12 text-(--a-ref) underline decoration-dotted underline-offset-2">from randomisation</span>, in all patients.
        </div>
        <div className={`${card} absolute top-[62px] left-10 w-[200px] p-1.5 text-[12px] shadow-(--a-pop-shadow)`}>
          <span className="block rounded-md px-2.5 py-1.5 text-(--a-muted)">from randomisation</span>
          <span className="flex items-center justify-between rounded-md bg-(--a-hover) px-2.5 py-1.5 font-medium">
            from first dose <span className="text-(--a-go)">✓</span>
          </span>
          <span className="block rounded-md px-2.5 py-1.5 text-(--a-faint)">Type your own…</span>
        </div>
      </div>
    ),
  },
  {
    lead: 'Read the code.',
    body: 'Every cell keeps the exact Python that ran.',
    art: (
      <pre className={`${card} w-full max-w-[310px] overflow-hidden p-4 font-mono text-[10.5px] leading-[1.65]`}>
        <Python code={code} />
      </pre>
    ),
  },
  {
    lead: 'Go back.',
    body: 'Up to twelve working versions per cell.',
    art: (
      <ol className={`${card} w-full max-w-[280px] p-2 text-[12px]`}>
        {[
          ['Kaplan-Meier, censored', 'now', true],
          ['Adds the 2-year column', '2 min', false],
          ['Plain median, ignores censoring', '9 min', false],
          ['First version', '12 min', false],
        ].map(([title, when, current]) => (
          <li key={String(title)} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${current ? 'bg-(--a-hover) font-medium' : 'text-(--a-muted)'}`}>
            <span className="flex items-center gap-2">
              <span className={`size-1.5 rounded-full ${current ? 'bg-(--a-go)' : 'bg-(--a-border)'}`} />
              {title}
            </span>
            <span className="text-(--a-faint) tabular-nums">{when}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    lead: 'Any model.',
    body: 'Claude, Gemini, GPT and more, on your Dalliance plan.',
    art: (
      <div className={`${card} w-full max-w-[260px] p-2 text-[12px]`}>
        {[
          ['Anthropic', ['Claude Sonnet 5.5', 'Claude Opus 5.5']],
          ['Google', ['Gemini 4 Neon']],
          ['OpenAI', ['GPT-6.2 Sol']],
        ].map(([maker, models]) => (
          <div key={String(maker)} className="pb-1">
            <p className="px-3 pt-2 pb-1 text-[10.5px] font-medium tracking-[0.06em] text-(--a-faint) uppercase">{maker}</p>
            {(models as string[]).map((m) => (
              <p key={m} className={`flex justify-between rounded-md px-3 py-1.5 ${m === 'Claude Sonnet 5.5' ? 'bg-(--a-hover) font-medium' : ''}`}>
                {m}
                {m === 'Claude Sonnet 5.5' && <span className="text-(--a-go)">✓</span>}
              </p>
            ))}
          </div>
        ))}
      </div>
    ),
  },
]

const reduceQuery = '(prefers-reduced-motion: reduce)'
function subscribeMotion(onChange: () => void) {
  const query = matchMedia(reduceQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** A row of square tiles that advances on its own while it is on screen, with dots and a pause button. */
export function Showcase() {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  // Plays by default, unless the visitor asked for reduced motion; the button overrides either way
  const reduced = useSyncExternalStore(subscribeMotion, () => matchMedia(reduceQuery).matches, () => false)
  const [choice, setChoice] = useState<boolean | null>(null)
  const playing = choice ?? !reduced
  const [visible, setVisible] = useState(false)
  const [held, setHeld] = useState(false)

  useEffect(() => {
    const el = track.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const step = useCallback(() => {
    const el = track.current
    const first = el?.children[0] as HTMLElement | undefined
    return first ? first.offsetWidth + parseFloat(getComputedStyle(el!).columnGap || '0') : 1
  }, [])

  const go = useCallback(
    (i: number) => {
      const el = track.current
      if (!el) return
      const max = el.scrollWidth - el.clientWidth
      el.scrollTo({ left: Math.min(i * step(), max), behavior: 'smooth' })
    },
    [step],
  )

  useEffect(() => {
    if (!playing || !visible || held) return
    const timer = setInterval(() => {
      const el = track.current
      if (!el) return
      const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 4
      go(atEnd ? 0 : Math.round(el.scrollLeft / step()) + 1)
    }, 3800)
    return () => clearInterval(timer)
  }, [playing, visible, held, go, step])

  const onScroll = () => {
    const el = track.current
    if (!el) return
    const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 4
    setIndex(atEnd ? tiles.length - 1 : Math.round(el.scrollLeft / step()))
  }

  return (
    <div>
      <div className="mb-10 flex items-center justify-end gap-4 lg:-mt-[55px] lg:mb-16">
        <div className="flex items-center gap-2" role="group" aria-label="Choose a feature">
          {tiles.map((t, i) => (
            <button
              key={t.lead}
              type="button"
              aria-label={t.lead.replace(/\.$/, '')}
              aria-current={i === index}
              onClick={() => go(i)}
              className={`relative h-2 rounded-full transition-[width,background-color] duration-300 after:absolute after:-inset-x-1 after:-inset-y-4 after:content-[''] ${i === index ? 'w-7 bg-(--v-ink)' : 'w-2 bg-(--v-muted)/60 hover:bg-(--v-muted)'} ${focusRing}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setChoice(!playing)}
          aria-label={playing ? 'Pause' : 'Play'}
          className={`grid size-10 place-items-center rounded-full bg-(--v-tile) text-(--v-ink) transition-colors hover:bg-(--v-line) ${focusRing}`}
        >
          {playing ? (
            <svg viewBox="0 0 16 16" className="size-3.5 fill-current" aria-hidden>
              <rect x="3" y="2" width="3.5" height="12" rx="1" />
              <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" className="size-3.5 fill-current" aria-hidden>
              <path d="M4 2.5v11a.5.5 0 0 0 .76.43l9-5.5a.5.5 0 0 0 0-.86l-9-5.5A.5.5 0 0 0 4 2.5Z" />
            </svg>
          )}
        </button>
      </div>
      <div
        ref={track}
        onScroll={onScroll}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-6 overflow-x-auto px-4 sm:-mx-10 sm:scroll-px-10 sm:px-10"
      >
        {tiles.map((t) => (
          <figure key={t.lead} className="w-[min(82vw,360px)] shrink-0 snap-start">
            <div className="grid aspect-square place-items-center rounded-[15px] bg-(--v-tile) p-6">{t.art}</div>
            <figcaption className="mt-4 text-[16px] leading-[1.45] font-medium sm:text-[17px]">
              <span className="text-(--v-ink)">{t.lead}</span> <span className="text-(--v-muted)">{t.body}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
