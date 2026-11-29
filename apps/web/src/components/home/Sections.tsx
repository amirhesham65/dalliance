import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { CoverImage } from '../CoverImage'
import { formatDate, type Post } from '@/lib/blog'
import { faqs } from '@/lib/faqs'
import { site } from '@/lib/site'
import { ClaudeLogo, GeminiLogo, MoreMakers, MoreMakersChip, OpenAILogo } from '../site/ModelLogos'
import { BigMark, Platforms } from '../site/ui'
import { Download } from '../site/Download'
import { band, eyebrow, h1, h2, serif, wrap } from '../site/styles'

const card = 'demo rounded-xl bg-(--a-bg) text-(--a-fg) shadow-(--a-shadow) font-sans'
const lede = 'mx-auto mt-4 max-w-[52ch] text-[17px] leading-[1.5] text-pretty text-(--s-muted)'

// Every privacy line reads this one switch, so the page never claims zero data retention while the cloud site has it off
const zdr = site.zeroDataRetention

/* ------------------------------------------------------------------ Trust strip */

// Thin line icons on a 24 grid, drawn in the page's ink
const icons = {
  mac: (
    <>
      <rect x="3.5" y="4.5" width="17" height="11" rx="1.5" />
      <path d="M2 19.5h20M9.5 15.5l-.5 4M14.5 15.5l.5 4" />
    </>
  ),
  rerun: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v3.5H16" />
      <path d="M9.5 12.2l1.8 1.8 3.4-3.6" />
    </>
  ),
  check: (
    <>
      <path d="M6.5 3.5h7l4 4v13h-11z" />
      <path d="M13.5 3.5v4h4M9.5 13.5l1.8 1.8 3.2-3.3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z" />
      <circle cx="12" cy="11.5" r="2.6" />
    </>
  ),
}

const trust: { icon: keyof typeof icons; title: string; body: string }[] = [
  { icon: 'mac', title: 'Stays on your computer', body: 'Your files and calculations stay local. Only what the assistant reads is sent.' },
  { icon: 'rerun', title: 'Same numbers every rerun', body: "Saved code reruns with no AI involved, so results don't drift." },
  zdr
    ? { icon: 'shield', title: 'Zero data retention', body: "The model's provider keeps nothing from your prompts." }
    : { icon: 'check', title: 'Anyone can check it', body: 'Standard Jupyter files, with the code that ran inside.' },
]

/** Three promises as a caption row under the demo window, inside its grey stage, lined up with the window's edges */
export function TrustStrip() {
  return (
    <ul aria-label="What you can count on" className="mt-10 grid gap-8 sm:mt-14 sm:grid-cols-3 sm:gap-10">
      {trust.map((t) => (
        <li key={t.title} className="border-t border-(--s-ink)/15 pt-5">
          <h2 className="flex items-center gap-2.5 text-[16px] font-semibold tracking-[-0.01em] text-(--s-ink)">
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {icons[t.icon]}
            </svg>
            {t.title}
          </h2>
          <p className="mt-2 max-w-[34ch] text-[15px] leading-[1.5] text-pretty text-(--s-soft)">{t.body}</p>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ Statement */

/**
 * A card drifting around the statement. `depth` sets the parallax: near cards are full size and travel furthest as
 * the page scrolls, far ones are smaller, fainter and barely move. `x`/`y` place it from the sm breakpoint up; `m`
 * places it on a phone, where only cards with one show. `wide` cards need the lg layout to clear the sentence.
 */
type Float = { x: string; y: string; depth: 1 | 2 | 3; r0: number; r1: number; node: ReactNode; m?: [string, string]; wide?: boolean }

const DEPTH = {
  1: { dy: 50, scale: 0.8, opacity: 0.5 },
  2: { dy: 140, scale: 0.9, opacity: 0.8 },
  3: { dy: 260, scale: 1, opacity: 1 },
} as const

const chip = `${card} flex items-center gap-2 px-3.5 py-2.5 text-[12.5px] font-medium whitespace-nowrap`
const dot = (tone: string) => <span className={`size-1.5 rounded-full ${tone}`} />

const floats: Float[] = [
  { x: '3%', y: '7%', depth: 1, r0: -6, r1: -2, node: <span className={chip}><FileGlyph tone="text-(--a-go)" />patients.csv</span>, m: ['4%', '3%'] },
  { x: '13%', y: '19%', depth: 3, r0: -5, r1: 2, node: <MiniPrompt /> },
  { x: '35%', y: '5%', depth: 2, r0: 3, r1: -2, node: <span className={chip}>log-rank <span className="font-mono text-(--a-code-n)">p = .004</span></span>, m: ['52%', '8%'] },
  { x: '57%', y: '10%', depth: 1, r0: 4, r1: 0, node: <span className={chip}><span className="font-mono text-[11px] text-(--a-faint)">pandas</span>2.2.3</span> },
  { x: '73%', y: '15%', depth: 3, r0: 5, r1: -3, node: <MiniTable /> },
  { x: '4%', y: '45%', depth: 2, r0: -3, r1: 3, node: <span className={chip}><FileGlyph tone="text-(--a-warn)" />Project notes</span>, wide: true },
  { x: '82%', y: '43%', depth: 1, r0: 6, r1: 2, node: <span className={chip}>{dot('bg-(--a-go)')}Verified, 8 of 8 the same</span>, wide: true },
  { x: '7%', y: '68%', depth: 3, r0: 4, r1: -4, node: <MiniBars /> },
  { x: '77%', y: '64%', depth: 3, r0: -4, r1: 5, node: <MiniChart /> },
  { x: '26%', y: '88%', depth: 1, r0: -2, r1: 3, node: <span className={chip}><FileGlyph tone="text-(--a-go)" />plate_reader.xlsx</span>, m: ['6%', '91%'] },
  { x: '43%', y: '82%', depth: 2, r0: 2, r1: -3, node: <MiniAssumption />, m: ['30%', '84%'] },
  { x: '64%', y: '88%', depth: 1, r0: 3, r1: -1, node: <span className={chip}>HR <span className="font-mono">0.68</span><span className="text-(--a-faint)">(0.52–0.89)</span></span> },
]

const AWAY = 'A chat answers once and scrolls away.'
const KEPT = 'Dalliance keeps every answer next to the code that produced it.'

/**
 * The statement, acted out as the page scrolls: the second sentence inks in word by word as it reaches the middle,
 * then the first drifts up and fades, the way a chat scrolls away. Research things float around it at three depths.
 * Without scroll timelines or with reduced motion it's a still sentence, the first half muted. See .site-ink, .site-away
 *
 * The section clips with overflow-clip, never overflow-hidden: hidden makes it a scroll container, and view()
 * timelines then follow that container, which never scrolls, so nothing would move.
 */
export function Statement() {
  return (
    <section aria-label="What Dalliance is for" className="relative flex min-h-[560px] items-center overflow-clip py-28 sm:min-h-[960px] sm:py-56">
      {floats.map((f, i) => {
        const d = DEPTH[f.depth]
        return (
          <div
            key={i}
            aria-hidden
            className={`pointer-events-none absolute top-(--my) left-(--mx) sm:top-(--y) sm:left-(--x) ${f.m ? '' : 'max-sm:hidden'} ${f.wide ? 'max-lg:hidden' : ''}`}
            style={{ '--x': `min(${f.x}, calc(100% - 250px))`, '--y': f.y, '--mx': `min(${f.m?.[0] ?? f.x}, calc(100% - 250px))`, '--my': f.m?.[1] ?? f.y } as CSSProperties}
          >
            <div
              className="site-float origin-center"
              style={{ scale: d.scale, opacity: d.opacity, rotate: `${f.r0}deg`, '--s-dy': `${d.dy}px`, '--s-r0': `${f.r0}deg`, '--s-r1': `${f.r1}deg` } as CSSProperties}
            >
              {f.node}
            </div>
          </div>
        )
      })}
      <div className={`${wrap} relative z-10 flex flex-col items-center text-center`}>
        <p className={`${serif} max-w-[760px] text-[30px] leading-[1.25] tracking-[-0.015em] text-balance sm:text-[44px]`}>
          <span className="site-away block text-(--s-muted)">{AWAY}</span>
          <span className="mt-1 block text-(--s-ink)">
            {KEPT.split(' ').map((w, i) => (
              <span key={i} className="site-ink" style={{ '--i': i } as CSSProperties}>
                {w}{' '}
              </span>
            ))}
          </span>
        </p>
      </div>
    </section>
  )
}

function FileGlyph({ tone }: { tone: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`size-4 ${tone}`} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <path d="M4 1.75h5l3.25 3.25v9.25H4z" strokeLinejoin="round" />
      <path d="M9 1.75V5h3.25" strokeLinejoin="round" />
    </svg>
  )
}

function MiniChart() {
  return (
    <div className={`${card} w-[190px] p-3`}>
      <p className="text-[11px] font-medium">Survival by arm</p>
      <svg viewBox="0 0 160 80" className="mt-2 w-full" fill="none" strokeWidth="1.6" aria-hidden>
        <path d="M0 6 H22 V14 H46 V22 H70 V30 H96 V38 H124 V44 H160" className="stroke-(--a-code-f)" />
        <path d="M0 6 H16 V20 H34 V34 H54 V46 H80 V56 H110 V64 H160" className="stroke-(--a-code-n)" />
        <path d="M0 79.5 H160" className="stroke-(--a-border)" />
      </svg>
    </div>
  )
}

function MiniPrompt() {
  return (
    <div className={`${card} w-[230px] p-3.5 text-[12px] leading-[1.5]`}>
      <p className="text-(--a-faint)">[3]</p>
      <p className="font-medium">Which sites enrolled slowest, and why?</p>
    </div>
  )
}

function MiniTable() {
  return (
    <div className={`${card} w-[220px] p-3 text-[11.5px]`}>
      <p className="text-[11px] font-medium">Median survival</p>
      <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-1 tabular-nums">
        <span className="text-(--a-faint)">Arm</span>
        <span className="text-(--a-faint)">n</span>
        <span className="text-right text-(--a-faint)">Months</span>
        <span>New regimen</span>
        <span>206</span>
        <span className="text-right font-medium">31.1</span>
        <span>Standard care</span>
        <span>206</span>
        <span className="text-right font-medium">21.6</span>
      </div>
    </div>
  )
}

function MiniBars() {
  return (
    <div className={`${card} w-[200px] p-3`}>
      <p className="text-[11px] font-medium">Enrolment by site</p>
      <div className="mt-2.5 flex h-[60px] items-end gap-1.5">
        {[70, 92, 48, 80, 26, 64, 55].map((h, i) => (
          <span key={i} className={`flex-1 rounded-t-sm ${i === 4 ? 'bg-(--a-code-n)' : 'bg-(--a-code-f)/70'}`} style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  )
}

function MiniAssumption() {
  return (
    <div className={`${card} w-[230px] px-3.5 py-3 text-[12px] leading-[1.5] text-(--a-muted)`}>
      Survival measured{' '}
      <span className="rounded-sm bg-(--a-ref)/12 text-(--a-ref) underline decoration-dotted underline-offset-2">from first dose</span>, in all patients.
    </div>
  )
}

/* ------------------------------------------------------------------ Tiles */

function Tile({ title, note, className = '', children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`relative flex min-h-[380px] flex-col overflow-hidden rounded-[15px] bg-(--s-tile) sm:min-h-[440px] ${className}`}>
      <div className="grid flex-1 place-items-center p-6 sm:p-10">{children}</div>
      <div className="px-6 pb-6 sm:px-8 sm:pb-8">
        <p className="text-[18px] font-medium text-(--s-ink)">{title}</p>
        {note && <p className="mt-1 max-w-[46ch] text-[15px] leading-[1.5] text-(--s-muted)">{note}</p>}
      </div>
    </div>
  )
}

function Step({ tone = 'text-(--a-faint)', children }: { tone?: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className={`mt-[3px] ${tone}`}>
        <svg viewBox="0 0 12 12" className="size-3 fill-current" aria-hidden>
          <circle cx="6" cy="6" r="3" />
        </svg>
      </span>
      {children}
    </li>
  )
}

function Row({ k, v, tone = '' }: { k: string; v: ReactNode; tone?: string }) {
  return (
    <p className="flex items-center justify-between gap-4 rounded-lg bg-(--a-raised) px-3 py-2">
      <span className="text-(--a-muted)">{k}</span>
      <span className={`text-right tabular-nums ${tone}`}>{v}</span>
    </p>
  )
}

/* ------------------------------------------------------------------ Reproducible */

/** The core promise for researchers: a result is code, and code reruns the same */
export function Reproducible() {
  return (
    <section id="reproducible" aria-labelledby="reproducible-h" className={`${band} scroll-mt-16`}>
      <div className={wrap}>
        <div className="text-center">
          <h2 id="reproducible-h" className={h1}>
            <span className="block">Rerun it next year.</span>
            <span className="block">Get the same numbers.</span>
          </h2>
          <p className={lede}>The AI writes the code once. After that it&apos;s ordinary Python, saved in your notebook, and it reruns without asking a model anything.</p>
        </div>

        <div className="mt-14 grid gap-4 sm:mt-24 lg:grid-cols-3">
          <Tile title="Verify the whole notebook" note="One click restarts Python and reruns every cell from a clean start, the way a colleague would. It tells you what changed.">
            <div className={`${card} w-full max-w-[300px] p-5 text-[13px]`}>
              <p className="font-medium">Restart Python and rerun every cell</p>
              <p className="mt-1 text-[12px] text-(--a-muted)">Saved code only. No AI calls.</p>
              <div className="mt-4 space-y-2">
                {[
                  ['Same', 7, 'bg-(--a-go)'],
                  ['Changed', 1, 'bg-(--a-warn)'],
                  ['Failed', 0, 'bg-(--a-border)'],
                ].map(([label, n, dot]) => (
                  <p key={String(label)} className="flex items-center justify-between rounded-lg bg-(--a-raised) px-3 py-2">
                    <span className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${dot}`} />
                      {label}
                    </span>
                    <span className="tabular-nums">{n}</span>
                  </p>
                ))}
              </div>
              <p className="mt-3 text-[11.5px] leading-[1.45] text-(--a-warn)">Cell 5 draws a random sample with no fixed seed.</p>
            </div>
          </Tile>

          <Tile title="Results don&apos;t drift" note="A working cell reruns its saved code. Models can change and your numbers won&apos;t. Only a new question asks the AI again.">
            <div className={`${card} w-full max-w-[300px] p-5 text-[13px]`}>
              <p className="text-[11px] text-(--a-faint)">[3]</p>
              <p className="font-medium">Median survival by arm</p>
              <div className="mt-4 space-y-2 text-[12.5px]">
                <Row k="Ran" v="Saved code" />
                <Row k="AI calls" v="None" tone="text-(--a-go)" />
                <Row k="Result" v="Same as last time" tone="text-(--a-go)" />
              </div>
            </div>
          </Tile>

          <Tile title="Versions and files on record" note="The notebook notes the Python and package versions it ran with, and a fingerprint of each data file. Verify checks them first.">
            <div className={`${card} w-full max-w-[300px] p-5 font-mono text-[11.5px] leading-[1.7]`}>
              <p className="text-(--a-faint)">Ran with</p>
              <p className="mt-1 flex justify-between"><span>Python</span><span className="text-(--a-muted)">3.12.4</span></p>
              <p className="flex justify-between"><span>pandas</span><span className="text-(--a-muted)">2.2.3</span></p>
              <p className="flex justify-between"><span>lifelines</span><span className="text-(--a-muted)">0.30.0</span></p>
              <p className="mt-3 text-(--a-faint)">Read</p>
              <p className="mt-1 flex justify-between"><span>patients.csv</span><span className="text-(--a-muted)">48 KB · 9f86d0…</span></p>
              <p className="mt-3 flex items-center gap-2 font-sans text-[12px] text-(--a-go)">
                <span className="size-1.5 rounded-full bg-(--a-go)" />
                Matches this computer
              </p>
            </div>
          </Tile>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <Tile title="A record of how each cell was made" note="Saved inside the file: your question, the model that answered, each attempt and the files it read.">
            <div className={`${card} w-full max-w-[320px] p-5 text-[12.5px]`}>
              <div className="space-y-2">
                <Row k="Question" v="Survival by arm, from first dose" />
                <Row k="Model" v="Claude Sonnet 5.5" />
                <Row k="Attempts" v="2, the first failed" />
                <Row k="Read" v="patients.csv" />
              </div>
            </div>
          </Tile>

          <Tile title="Your statistician can check it" note="Notebooks are ordinary Jupyter files. Send one to a reviewer or archive it with your data, and it opens with the code, outputs and versions inside.">
            <div className="flex w-full max-w-[520px] flex-col items-center gap-5 sm:flex-row sm:gap-8">
              <span className={`${card} flex w-max shrink-0 items-center gap-2 px-3.5 py-2.5 text-[13px] font-medium`}>
                <FileGlyph tone="text-(--a-code-f)" />
                Survival analysis.ipynb
              </span>
              <ul className={`${card} w-full max-w-[240px] space-y-2 p-4 text-[12.5px]`}>
                {['The code that ran', 'Every table and chart', 'Package versions', 'How each cell was made'].map((x) => (
                  <li key={x} className="flex items-center gap-2.5">
                    <span className="text-(--a-go)">✓</span>
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          </Tile>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Careful */

/** How the assistant behaves while it works: it tests, reads your notes, looks at the data and at its own charts */
export function Careful() {
  return (
    <section id="features" aria-labelledby="careful-h" className={`${band} scroll-mt-16`}>
      <div className={wrap}>
        <div className="text-center">
          <h2 id="careful-h" className={h1}>
            Careful with your analysis.
          </h2>
          <p className={lede}>Nothing lands in your notebook until it has run and worked. When it had to guess, it says so.</p>
        </div>
        <div className="mt-14 grid gap-4 sm:mt-24 lg:grid-cols-2">
          <Tile title="Runs until it works" note="It runs its own code, reads the error and fixes it before you see anything.">
            <div className="w-full max-w-[320px] space-y-3 font-sans">
              <p className={`${card} ml-auto w-fit max-w-[240px] px-4 py-2.5 text-[13px]`}>Survival by arm, from first dose</p>
              <ul className="demo space-y-2 px-1 text-[12.5px] text-(--a-muted)">
                <Step>Read patients.csv, 412 rows</Step>
                <Step tone="text-(--a-warn)">Tried it: there is no column called dose_date</Step>
                <Step>Checked the columns, found first_dose</Step>
                <Step tone="text-(--a-go)">Ran it again. The cell works.</Step>
              </ul>
            </div>
          </Tile>
          <Tile title="Follows your project notes" note="Write down how your study works in a plain text file in the project folder. It reads it before every cell.">
            <div className="relative w-full max-w-[300px]">
              <div className={`${card} p-5 text-[12.5px] leading-[1.7]`}>
                <p className="text-[11px] font-medium tracking-[0.06em] text-(--a-faint) uppercase">Project notes</p>
                <p className="mt-2">Months are from randomisation, not diagnosis.</p>
                <p className="mt-1">Exclude site 14, it closed early.</p>
                <p className="mt-1">Plots use the arm colours.</p>
              </div>
              <span className={`${card} absolute -bottom-5 left-6 flex items-center gap-2 px-3 py-2 text-[12px] shadow-(--a-pop-shadow)`}>
                <span className="size-1.5 rounded-full bg-(--a-go)" />
                Read before every cell
              </span>
            </div>
          </Tile>
          <Tile title="Looks before it writes" note="It checks the data first. Those quick looks stay out of your notebook, and only the code that answers goes in the cell.">
            <pre className={`${card} w-full max-w-[300px] overflow-hidden p-4 font-mono text-[11.5px] leading-[1.7]`}>
              <span className="text-(--a-faint)">{'>>> '}</span>
              {`df['arm'].value_counts()`}
              <span className="mt-2 block text-(--a-muted)">{`New regimen    206
Standard care  206`}</span>
            </pre>
          </Tile>
          <Tile title="Checks its own charts" note="It looks at every chart it draws and fixes one that doesn&apos;t show what you asked for.">
            <div className={`${card} w-full max-w-[300px] p-4`}>
              <MiniChartWide />
              <p className="mt-3 flex items-start gap-2 text-[12px] leading-[1.45] text-(--a-muted)">
                <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-(--a-go)" />
                Relabelled the x axis in months to match your notes.
              </p>
            </div>
          </Tile>
        </div>
      </div>
    </section>
  )
}

function MiniChartWide() {
  return (
    <svg viewBox="0 0 260 110" className="w-full" fill="none" strokeWidth="1.8" aria-hidden>
      <path d="M8 10 H40 V22 H76 V34 H112 V46 H150 V56 H196 V64 H252" className="stroke-(--a-code-f)" />
      <path d="M8 10 H30 V30 H62 V48 H92 V62 H134 V74 H178 V82 H252" className="stroke-(--a-code-n)" />
      <path d="M8 96.5 H252" className="stroke-(--a-border)" />
      {[0, 6, 12, 18, 24].map((m, i) => (
        <text key={m} x={8 + i * 61} y="108" className="fill-(--a-faint) text-[8px]">
          {m}
        </text>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ Privacy */

/** One picture of what crosses from the computer to the model. The full list lives in the FAQ and on /privacy */
export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-h" className={`${band} scroll-mt-16`}>
      <div className={wrap}>
        <div className="text-center">
          <h2 id="privacy-h" className={h1}>
            Your files stay on your computer.
          </h2>
          <p className={lede}>
            {zdr
              ? 'Only your question and what the assistant reads go to the model, through Dalliance Cloud with zero data retention.'
              : 'Only your question and what the assistant reads go to the model, through Dalliance Cloud.'}
          </p>
        </div>

        <div className="mt-14 rounded-[30px] bg-(--s-tile) px-5 py-12 sm:mt-20 sm:px-12 sm:py-20">
          <div className="mx-auto flex max-w-[960px] flex-col items-center lg:flex-row">
            <div className={`${card} w-full max-w-[320px] p-5 text-[13px]`}>
              <p className="flex items-center justify-between text-[11px] font-medium tracking-[0.06em] text-(--a-faint) uppercase">
                On your computer
                <span className="flex items-center gap-1.5 tracking-normal normal-case">
                  <span className="size-1.5 rounded-full bg-(--a-go)" />
                  Local
                </span>
              </p>
              <ul className="mt-4 space-y-2">
                <li className="flex items-center gap-2.5 rounded-lg bg-(--a-raised) px-3 py-2">
                  <FileGlyph tone="text-(--a-go)" />
                  patients.csv
                </li>
                <li className="flex items-center gap-2.5 rounded-lg bg-(--a-raised) px-3 py-2">
                  <FileGlyph tone="text-(--a-code-f)" />
                  Survival analysis.ipynb
                </li>
                <li className="flex items-center gap-2.5 rounded-lg bg-(--a-raised) px-3 py-2">
                  <span className="grid size-4 place-items-center font-mono text-[10px] text-(--a-code-n)">py</span>
                  Python and every calculation
                </li>
              </ul>
            </div>

            {/* The one thing that crosses: a dashed line with its label riding on it */}
            <div className="relative flex h-24 w-full items-center justify-center lg:h-auto lg:flex-1 lg:self-stretch">
              <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-(--s-faint) lg:inset-x-0 lg:inset-y-auto lg:top-1/2 lg:left-0 lg:border-t lg:border-l-0" aria-hidden />
              <svg viewBox="0 0 10 10" className="absolute bottom-0 left-1/2 size-2.5 -translate-x-1/2 rotate-90 text-(--s-faint) lg:top-1/2 lg:right-0 lg:bottom-auto lg:left-auto lg:translate-x-0 lg:-translate-y-1/2 lg:rotate-0" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                <path d="M3 1.5L7 5L3 8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="relative rounded-full bg-(--s-card) px-4 py-2 text-[13px] font-medium whitespace-nowrap text-(--s-ink) shadow-(--s-card-shadow)">
                Your question + what it reads
              </span>
            </div>

            {/* Dalliance Cloud wraps the model: every call passes through it, and that's where zero data retention is set */}
            <div className={`demo w-full max-w-[340px] rounded-[22px] border p-2.5 ${zdr ? 'border-(--a-go)/35 bg-(--a-go)/[0.07]' : 'border-(--s-line) bg-(--s-canvas)/70'}`}>
              <div className="flex items-center justify-between gap-3 px-2.5 pt-1.5 pb-3">
                <span className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.06em] whitespace-nowrap text-(--s-ink) uppercase">
                  <BigMark className="h-3.5" />
                  Dalliance Cloud
                </span>
                {zdr && (
                  <span className="flex items-center gap-1.5 rounded-full bg-(--a-go) px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-(--a-bg)">
                    <ShieldIcon className="size-3.5" />
                    Zero data retention
                  </span>
                )}
              </div>
              <div className={`${card} p-5 text-[13px]`}>
                <p className="text-[11px] font-medium tracking-[0.06em] text-(--a-faint) uppercase">The model</p>
                <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] font-medium">
                  <li className="flex items-center gap-1.5">
                    <ClaudeLogo className="size-4" />
                    Claude
                  </li>
                  <li className="flex items-center gap-1.5">
                    <GeminiLogo className="size-4" />
                    Gemini
                  </li>
                  <li className="flex items-center gap-1.5">
                    <OpenAILogo className="size-4" />
                    GPT
                  </li>
                </ul>
                <MoreMakers className="mt-3" />
                {zdr && (
                  <p className="mt-4 flex items-center gap-2 text-[13px] font-medium text-(--a-go)">
                    <ShieldIcon className="size-4 shrink-0" />
                    Keeps nothing. Never trains on it.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-8 text-center text-[14px] text-(--s-muted)">Dalliance never stores your prompts or answers.</p>
      </div>
    </section>
  )
}

function ShieldIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l7 2.6v5.6c0 4.4-3 7.6-7 8.8-4-1.2-7-4.4-7-8.8V5.6z" />
      <path d="M9 12l2 2 4-4.2" />
    </svg>
  )
}

/* ------------------------------------------------------------------ Prompts */

type Art = 'line' | 'bars' | 'table' | 'dots' | 'curve'
const prompts: [string, string, Art][] = [
  ['Clinical', 'Kaplan-Meier curves by arm', 'line'],
  ['Lab', 'Fit a dose-response curve and report the IC50', 'curve'],
  ['Genomics', 'Volcano plot of the differential expression results', 'dots'],
  ['Lab', 'qPCR fold change with ΔΔCt, against GAPDH', 'bars'],
  ['Survey', 'Clean the survey export and flag duplicates', 'table'],
  ['Statistics', 't-test or Mann-Whitney? Check the data first', 'bars'],
  ['Lab', 'Normalise the plate reader data to the controls', 'table'],
  ['Clinical', 'Hazard ratio, adjusted for age and sex', 'dots'],
  ['Genomics', 'Top 20 genes by adjusted p-value', 'table'],
  ['Epidemiology', 'Weekly cases by region, with a 7-day average', 'line'],
]

/** Example prompts across life science, drifting past as a hint of what a first cell can say */
export function Prompts() {
  return (
    <section aria-labelledby="prompts" className={band}>
      <div className={`${wrap} flex items-end justify-between gap-6`}>
        <h2 id="prompts" className={h2}>
          Start from your question.
        </h2>
        <a href="#demo" className="shrink-0 text-[16px] font-medium text-(--s-muted) transition-colors hover:text-(--s-ink)">
          Try the demo
        </a>
      </div>
      <div className="mt-14 overflow-hidden">
        <ul className="site-marquee flex w-max gap-5 pl-5">
          {[...prompts, ...prompts].map(([field, text, art], i) => (
            <li key={i} aria-hidden={i >= prompts.length} className="w-[260px] shrink-0 sm:w-[300px]">
              <div className="grid h-[190px] place-items-center rounded-[30px] bg-(--s-tile) px-8 sm:h-[210px]">
                <PromptArt art={art} />
              </div>
              <p className="mt-4 px-2 text-[12px] font-semibold tracking-[0.06em] text-(--s-muted) uppercase">{field}</p>
              <p className="mt-1 px-2 text-[15px] font-medium text-(--s-ink)">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function PromptArt({ art }: { art: Art }) {
  const box = 'demo w-full max-w-[200px] rounded-xl bg-(--a-bg) p-3 shadow-(--a-shadow)'
  if (art === 'table')
    return (
      <div className={`${box} grid grid-cols-3 gap-1.5`}>
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className={`h-2 rounded-full ${i < 3 ? 'bg-(--a-fg)/70' : i % 5 === 1 ? 'bg-(--a-warn)/60' : 'bg-(--a-border)'}`} />
        ))}
      </div>
    )
  if (art === 'bars')
    return (
      <div className={`${box} flex h-[96px] items-end gap-2`}>
        {[40, 72, 55, 88, 30, 64, 48].map((h, i) => (
          <span key={i} className={`flex-1 rounded-t-sm ${i === 4 ? 'bg-(--a-code-n)' : 'bg-(--a-code-f)/70'}`} style={{ height: `${h}%` }} />
        ))}
      </div>
    )
  if (art === 'dots')
    return (
      <svg viewBox="0 0 180 90" className={box} aria-hidden>
        {[[14, 70], [30, 62], [44, 66], [58, 50], [70, 54], [86, 40], [98, 44], [112, 30], [126, 34], [140, 22], [154, 26], [166, 14]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="3.2" className="fill-(--a-code-f)/80" />
        ))}
        <path d="M8 74 L172 12" className="stroke-(--a-code-n)" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
    )
  if (art === 'curve')
    return (
      <svg viewBox="0 0 180 90" className={box} fill="none" aria-hidden>
        <path d="M6 80 C60 80, 70 12, 120 10 S170 10, 176 10" className="stroke-(--a-code-f)" strokeWidth="2" />
        {[[14, 79], [40, 76], [62, 62], [80, 40], [98, 22], [124, 12], [156, 10]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="3" className="fill-(--a-code-n)" />
        ))}
        <path d="M80 86 V40" className="stroke-(--a-border)" strokeDasharray="2 3" />
      </svg>
    )
  return (
    <svg viewBox="0 0 180 90" className={box} fill="none" strokeWidth="2" aria-hidden>
      <path d="M4 8 H30 V18 H60 V28 H92 V38 H128 V46 H176" className="stroke-(--a-code-f)" />
      <path d="M4 8 H22 V26 H46 V42 H72 V56 H108 V66 H176" className="stroke-(--a-code-n)" />
    </svg>
  )
}

/* ------------------------------------------------------------------ Versus */

// Written for Dalliance, but every line about Claude Code and Codex has to stay true: they run code and edit notebooks
// too. The left column says what using them is like for a researcher, never what they can't do
const versus: [string, string, string][] = [
  ['Made for', 'Software engineers', 'Researchers. No coding needed.'],
  ['How you ask', 'Prompts in a terminal, changes across files', 'Plain English, one notebook cell at a time'],
  ['What you get', 'Code changes to read and approve', 'The answer, its chart and its table, with the code underneath'],
  ['Is it right?', 'Yours to check in the code', 'It tests every cell, checks its own charts and flags each assumption'],
  ['A year from now', 'Depends on your scripts and setup', 'One click reruns everything and tells you what changed'],
  ['Getting started', 'Install a command-line tool, set up Git and Python yourself', 'Download the app for Mac or Windows. It sets up Python and the science libraries for you.'],
]

/** Dalliance next to the coding agents researchers may have heard of, as a plain table */
export function Versus() {
  return (
    <section aria-labelledby="versus-h" className={band}>
      <div className={wrap}>
        <div className="max-w-[780px]">
          <h2 id="versus-h" className={h1}>
            Coding agents write software.
            <br />
            <span className="text-(--s-muted)">Dalliance answers questions.</span>
          </h2>
          <p className="mt-5 max-w-[58ch] text-[17px] leading-[1.5] text-(--s-muted)">
            Claude Code and Codex are brilliant for building apps. Dalliance brings the same models to your data, with no terminal, no code to review and results you can reproduce.
          </p>
        </div>

        <div className="mt-14 sm:mt-20">
          {/* Column heads, from sm up. On a phone each row stacks and names its own columns */}
          <div className="hidden grid-cols-[1fr_1.4fr_1.6fr] gap-6 pb-4 text-[13px] font-semibold tracking-[0.06em] uppercase sm:grid">
            <span />
            <span className="flex items-center gap-4 text-(--s-muted)">
              <span className="flex items-center gap-1.5">
                <ClaudeLogo mono className="size-4" />
                Claude Code
              </span>
              <span className="flex items-center gap-1.5">
                <OpenAILogo className="size-4" />
                Codex
              </span>
            </span>
            <span className="flex items-center gap-2 text-(--s-ink)">
              <BigMark className="h-3.5" />
              Dalliance
            </span>
          </div>
          <dl className="border-b border-(--s-line)">
            {versus.map(([label, them, us]) => (
              <div key={label} className="grid gap-x-6 gap-y-2 border-t border-(--s-line) py-6 sm:grid-cols-[1fr_1.4fr_1.6fr] sm:items-baseline">
                <dt className="text-[14px] font-medium text-(--s-muted)">{label}</dt>
                <dd className="text-[16px] leading-[1.5] text-(--s-muted)">
                  <span className="sr-only">Claude Code and Codex: </span>
                  <span className="mr-2 inline-flex translate-y-[2px] items-center gap-1 sm:hidden" aria-hidden>
                    <ClaudeLogo mono className="size-3.5" />
                    <OpenAILogo className="size-3.5" />
                  </span>
                  {them}
                </dd>
                <dd className="text-[17px] leading-[1.5] font-medium text-(--s-ink)">
                  <span className="sr-only">Dalliance: </span>
                  <span className="mr-2 inline-flex translate-y-[1px] sm:hidden" aria-hidden>
                    <BigMark className="h-3.5" />
                  </span>
                  {us}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Pricing */

const usd = (n: number) => (Number.isInteger(n) ? `$${n.toLocaleString('en-US')}` : `$${n.toFixed(2)}`)
const { pricing } = site

/** The line under the main download buttons, in the hero and the closing call */
export function FreeStart({ className = '' }: { className?: string }) {
  return <p className={`text-[13px] text-(--s-muted) ${className}`}>Includes {pricing.starterCredits} free starter credits. No credit card required. Saved notebooks rerun free forever.</p>
}

/**
 * Starter and Pro side by side, with a Monthly / Annual switch over Pro's price. The switch is two radio buttons and
 * CSS (`:has()`), so it works without JavaScript and the page stays static; the server renders Annual checked.
 */
export function Pricing() {
  const card = 'flex flex-col rounded-[24px] bg-(--s-card) p-7 shadow-(--s-card-shadow) sm:p-9'
  const option =
    'flex cursor-pointer items-center rounded-full px-4 py-1.5 text-[14px] text-(--s-muted) transition-colors has-checked:bg-(--s-card) has-checked:text-(--s-ink) has-checked:shadow-(--s-card-shadow) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--s-ink) motion-reduce:transition-none'
  // Shown only for one billing choice, by which radio is checked
  const annualOnly = 'group-has-[#billing-monthly:checked]/pricing:hidden'
  const monthlyOnly = 'hidden group-has-[#billing-monthly:checked]/pricing:block'
  // Annual shown as what it comes to per month, from the yearly price, so a price change flows through
  const perMonth = Math.round((pricing.proAnnual / 12) * 100) / 100
  return (
    <section id="pricing" aria-labelledby="pricing-h" className={`${band} group/pricing scroll-mt-16`}>
      <div className={wrap}>
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className={eyebrow}>Pricing</p>
            <h2 id="pricing-h" className={`${h1} mt-5`}>
              Start free.
              <br />
              <span className="text-(--s-muted)">Go Pro for your thesis.</span>
            </h2>
          </div>
          <fieldset className="flex flex-col items-start gap-2">
            <legend className="sr-only">Billing</legend>
            <div className="flex rounded-full bg-(--s-tile) p-1">
              <label className={option}>
                <input type="radio" name="billing" id="billing-monthly" value="monthly" className="sr-only" />
                Monthly
              </label>
              <label className={option}>
                <input type="radio" name="billing" id="billing-annual" value="annual" className="sr-only" defaultChecked />
                Annual
              </label>
            </div>
            <p className="pl-2 text-[13px] font-semibold text-(--s-ink)">Save 17% · 2 months free</p>
          </fieldset>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          <article aria-labelledby="plan-starter" className={card}>
            <h3 id="plan-starter" className="text-[19px] font-semibold text-(--s-ink)">
              Starter
            </h3>
            <p className={`${serif} mt-4 text-[48px] leading-none tracking-[-0.03em] text-(--s-ink)`}>$0</p>
            <p className="mt-3 text-[16px] text-(--s-muted)">Test Dalliance on your own dataset</p>
            <PlanList
              items={[
                `${pricing.starterCredits} one-time credits on verified email`,
                'No credit card required',
                'Local Python',
                'Clickable assumptions',
                'Verify',
                'Standard .ipynb files',
                'Saved cells rerun free forever',
              ]}
            />
            <div className="mt-auto pt-9">
              <Download from="pricing-starter" large />
            </div>
          </article>

          <article aria-labelledby="plan-pro" className={card}>
            <h3 id="plan-pro" className="text-[19px] font-semibold text-(--s-ink)">
              Pro
            </h3>
            {/* One price per billing choice, the same height either way. The hidden one is display: none, so a screen
                reader hears only the shown one, read from its sr-only sentence rather than the "/mo" shorthand */}
            <div className={annualOnly}>
              <ProPrice amount={usd(perMonth)} billed={`Billed ${usd(pricing.proAnnual)} yearly`} />
            </div>
            <div className={monthlyOnly}>
              <ProPrice amount={usd(pricing.proMonthly)} billed="Billed monthly" />
            </div>
            <p className="mt-3 text-[16px] text-(--s-muted)">For thesis, lab, and paper work</p>
            <PlanList
              items={[
                `${pricing.proCredits.toLocaleString('en-US')} credits every month`,
                `Unused credits roll over up to ${pricing.rolloverCap.toLocaleString('en-US')} on Annual`,
                'All models from 18+ providers, including Opus',
                'Single annual PDF invoice for grant and university purchasing card reimbursement',
              ]}
            />
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-[14px] text-(--s-soft)">
              <span className="flex items-center gap-2">
                <ClaudeLogo className="size-4" />
                Claude
              </span>
              <span className="flex items-center gap-2">
                <GeminiLogo className="size-4" />
                Gemini
              </span>
              <span className="flex items-center gap-2">
                <OpenAILogo className="size-4" />
                GPT
              </span>
              <MoreMakersChip />
            </div>
            <div className="mt-auto pt-9">
              <Download from="pricing-pro" large />
            </div>
          </article>
        </div>

        <p className="mt-6 text-[13px] text-(--s-muted)">Prices in US dollars. Saved cells always rerun, even when a month&apos;s credits run out.</p>
        <p className="mt-8 rounded-2xl bg-(--s-tile) px-6 py-4 text-[15px] text-(--s-soft)">
          Buying for a lab or need a DPA?{' '}
          <a
            href={`mailto:${site.supportEmail}?subject=Lab%20Pack%20Invoice`}
            className="font-semibold text-(--s-ink) underline decoration-(--s-faint) underline-offset-4 transition-colors hover:decoration-(--s-ink)"
          >
            {pricing.labPack.seats}-seat Lab Packs start at {usd(pricing.labPack.perYear)}/year with a single grant invoice
          </a>
        </p>
      </div>
    </section>
  )
}

/** Pro's price per month, and how it's billed under it */
function ProPrice({ amount, billed }: { amount: string; billed: string }) {
  return (
    <>
      <p aria-hidden className={`${serif} mt-4 text-[48px] leading-none tracking-[-0.03em] text-(--s-ink)`}>
        {amount}
        <span className="text-[20px] text-(--s-muted)">/mo</span>
      </p>
      <p aria-hidden className="mt-2 text-[14px] text-(--s-muted)">
        {billed}
      </p>
      <p className="sr-only">
        {amount} per month, {billed.charAt(0).toLowerCase() + billed.slice(1)}
      </p>
    </>
  )
}

function PlanList({ items }: { items: string[] }) {
  return (
    <ul className="mt-7 space-y-3 border-t border-(--s-line) pt-7 text-[15px] leading-[1.45] text-(--s-soft)">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <svg aria-hidden viewBox="0 0 16 16" className="mt-[3px] size-4 shrink-0 text-(--s-ink)" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3.5 8.5l3 3 6-7" />
          </svg>
          {item}
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ FAQ */

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-h" className={`${band} scroll-mt-16`}>
      <div className={`${wrap} grid gap-10 lg:grid-cols-[1fr_1.9fr]`}>
        <h2 id="faq-h" className={h1}>
          Questions
        </h2>
        <div className="border-t border-(--s-line)">
          {faqs.map(([q, a]) => (
            <details key={q} className="group border-b border-(--s-line)">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-7 text-[18px] font-medium text-(--s-ink) sm:text-[20px] [&::-webkit-details-marker]:hidden">
                {q}
                <svg viewBox="0 0 16 16" className="size-4 shrink-0 stroke-(--s-muted) transition-transform duration-200 group-open:rotate-45" strokeWidth="1.5" aria-hidden>
                  <path d="M8 2v12M2 8h12" />
                </svg>
              </summary>
              <p className="-mt-2 max-w-[62ch] pb-7 text-[16px] leading-[1.65] text-(--s-muted)">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Articles */

export function Articles({ posts }: { posts: Post[] }) {
  if (posts.length === 0) return null
  return (
    <section aria-labelledby="articles" className={band}>
      <div className={wrap}>
        <div className="flex items-end justify-between gap-6">
          <h2 id="articles" className={h2}>
            From the blog.
          </h2>
          <Link href="/blog" className="text-[16px] font-medium text-(--s-muted) transition-colors hover:text-(--s-ink)">
            See all
          </Link>
        </div>
        <ul className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="group block">
                <div className="aspect-[16/10] overflow-hidden rounded-[15px] bg-(--s-tile)">
                  {p.cover ? (
                    <CoverImage cover={p.cover} sizes="(min-width: 1000px) 400px, 92vw" eager={false} className="block size-full object-cover transition-transform duration-500 group-hover:scale-[1.02] [&_img]:size-full [&_img]:object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-(--s-faint)">
                      <BigMark className="h-10" />
                    </div>
                  )}
                </div>
                <p className="mt-4 flex gap-3 text-[13px] font-medium text-(--s-muted)">
                  <span className="rounded-full bg-(--s-tile) px-2.5 py-0.5">Blog</span>
                  <time dateTime={p.date}>{formatDate(p.date)}</time>
                </p>
                <h3 className={`${serif} mt-2 text-[23px] leading-[1.25] tracking-[-0.01em] text-balance text-(--s-ink)`}>{p.title}</h3>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Closing */

/** The mark drawn in dots and crosses: each of its squares becomes a small cluster on the dotted ground */
/**
 * As the mark scrolls into view, each square's cluster lands along the same diagonal the hero's mark builds on, then
 * its crosses (questions) turn into dots (proof): every cross has a hidden dot at its place that grows in as it goes.
 * `--d` is the square's step along the diagonal. Still, with the crosses, without scroll timelines or with reduced
 * motion. See .site-cluster, .site-cross and .site-settle in globals.css
 */
function DotMark({ className = '', scale = 4 }: { className?: string; scale?: number }) {
  return (
    <svg viewBox={`-1 -1 ${6 * scale + 1} ${7 * scale + 1}`} className={`site-mark block ${className}`} aria-hidden>
      {MARK_SQUARES.map(([sx, sy]) => (
        <g key={`${sx}-${sy}`} className="site-cluster" style={{ '--d': sx + sy } as CSSProperties}>
          {Array.from({ length: scale * scale }, (_, n) => {
            const i = n % scale
            const j = Math.floor(n / scale)
            const x = sx * scale + i
            const y = sy * scale + j
            return (i + j + sx + sy) % 3 === 0 ? (
              <g key={n}>
                <path d={`M${x - 0.22} ${y}H${x + 0.22}M${x} ${y - 0.22}V${y + 0.22}`} className="site-cross stroke-(--s-muted)" strokeWidth="0.09" />
                <circle cx={x} cy={y} r="0.13" className="site-settle fill-(--s-ink)" />
              </g>
            ) : (
              <circle key={n} cx={x} cy={y} r="0.13" className="fill-(--s-ink)" />
            )
          })}
        </g>
      ))}
    </svg>
  )
}

export function Closing() {
  return (
    <section aria-labelledby="closing" className="p-4 sm:p-8">
      <div className="site-dots relative overflow-clip rounded-[30px] bg-(--s-tile)">
        <DotMark className="absolute bottom-0 left-[3%] h-[62%] max-lg:opacity-40 max-sm:hidden" scale={4} />
        <DotMark className="absolute right-[18%] bottom-0 h-[24%] max-sm:hidden" scale={2} />
        <div className="relative flex min-h-[420px] flex-col items-center justify-center px-6 py-20 text-center sm:min-h-[520px]">
          <h2 id="closing" className={`${serif} max-w-[16ch] text-[40px] leading-[1.08] tracking-[-0.03em] text-balance text-(--s-ink) sm:text-[56px]`}>
            Ask the question. Keep the proof.
          </h2>
          <div className="mt-8">
            <Download from="end" large />
          </div>
          <FreeStart className="mt-4" />
          <Platforms from="end" className="mt-2" />
        </div>
      </div>
    </section>
  )
}
