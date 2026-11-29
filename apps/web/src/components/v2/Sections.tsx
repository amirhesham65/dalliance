import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { CoverImage } from '../CoverImage'
import { InstallCommand } from '../InstallCommand'
import { formatDate, type Post } from '@/lib/blog'
import { site } from '@/lib/site'
import { BigMark, Download, band, h1, h2, serif, wrap } from './parts'

const card = 'demo rounded-xl bg-(--a-bg) text-(--a-fg) shadow-(--a-shadow) font-sans'

/* ------------------------------------------------------------------ Statement */

type Float = { x: string; y: string; dy: number; r0: number; r1: number; node: ReactNode; hide?: boolean }

const chip = `${card} flex items-center gap-2 px-3.5 py-2.5 text-[12.5px] font-medium whitespace-nowrap`

const floats: Float[] = [
  { x: '8%', y: '10%', dy: 160, r0: -8, r1: -2, node: <span className={chip}><FileGlyph tone="text-(--a-go)" />patients.csv</span> },
  { x: '70%', y: '6%', dy: 220, r0: 6, r1: -4, node: <span className={chip}><FileGlyph tone="text-(--a-code-f)" />Survival analysis.ipynb</span> },
  { x: '78%', y: '58%', dy: 120, r0: 4, r1: 9, node: <MiniChart /> },
  { x: '4%', y: '62%', dy: 260, r0: -6, r1: 3, node: <MiniPrompt /> },
  { x: '22%', y: '84%', dy: 90, r0: 3, r1: -5, node: <span className={chip}><FileGlyph tone="text-(--a-warn)" />AGENTS.md</span>, hide: true },
  { x: '62%', y: '88%', dy: 180, r0: -3, r1: 4, node: <span className={chip}><span className="size-1.5 rounded-full bg-(--a-go)" />Python ready</span>, hide: true },
]

/** The big mark with notebook things drifting past it, in place of a feature list */
export function Statement() {
  return (
    <section aria-label="What Dalliance is for" className="relative overflow-hidden py-28 sm:py-48">
      {floats.map((f, i) => (
        <div
          key={i}
          aria-hidden
          className={`v2-float pointer-events-none absolute ${f.hide ? 'max-sm:hidden' : ''}`}
          style={{ left: f.x, top: f.y, rotate: `${f.r0}deg`, '--v-dy': `${f.dy}px`, '--v-r0': `${f.r0}deg`, '--v-r1': `${f.r1}deg` } as CSSProperties}
        >
          {f.node}
        </div>
      ))}
      <div className={`${wrap} relative flex flex-col items-center text-center`}>
        <BigMark className="v2-grow h-20 text-(--v-ink) sm:h-28" />
        <p className={`${serif} mt-12 max-w-[720px] text-[28px] leading-[1.3] tracking-[-0.015em] text-balance text-(--v-muted) sm:text-[38px]`}>
          A chat answers once and scrolls away. <span className="text-(--v-ink)">Dalliance keeps every answer next to the code that proved it.</span>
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

/* ------------------------------------------------------------------ Prompts */

type Art = 'line' | 'bars' | 'table' | 'dots'
const prompts: [string, Art][] = [
  ['Kaplan-Meier curves by arm', 'line'],
  ['Clean the survey export', 'table'],
  ['Which sites enrol slowest?', 'bars'],
  ['Fit a mixed model for visits', 'dots'],
  ['Flag duplicate patient IDs', 'table'],
  ['Weekly enrolment by country', 'bars'],
  ['Hazard ratio, adjusted for age', 'dots'],
  ['Compare arms with a log-rank test', 'line'],
  ['Summarise the missing values', 'table'],
]

/** Example prompts drifting past, as a hint of what a first cell can say */
export function Prompts() {
  return (
    <section aria-labelledby="prompts" className={band}>
      <div className={`${wrap} flex items-end justify-between gap-6`}>
        <h2 id="prompts" className={h2}>
          Start from a question.
        </h2>
        <a href="#demo" className="shrink-0 text-[16px] font-medium text-(--v-muted) transition-colors hover:text-(--v-ink)">
          Try the demo
        </a>
      </div>
      <div className="mt-14 overflow-hidden">
        <ul className="v2-marquee flex w-max gap-5 pl-5">
          {[...prompts, ...prompts].map(([text, art], i) => (
            <li key={i} aria-hidden={i >= prompts.length} className="w-[260px] shrink-0 sm:w-[300px]">
              <div className="grid h-[190px] place-items-center rounded-[30px] bg-(--v-tile) px-8 sm:h-[210px]">
                <PromptArt art={art} />
              </div>
              <p className="mt-4 px-2 text-[15px] font-medium text-(--v-ink)">{text}</p>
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
  return (
    <svg viewBox="0 0 180 90" className={box} fill="none" strokeWidth="2" aria-hidden>
      <path d="M4 8 H30 V18 H60 V28 H92 V38 H128 V46 H176" className="stroke-(--a-code-f)" />
      <path d="M4 8 H22 V26 H46 V42 H72 V56 H108 V66 H176" className="stroke-(--a-code-n)" />
    </svg>
  )
}

/* ------------------------------------------------------------------ Bento */

function Tile({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={`relative flex min-h-[380px] flex-col overflow-hidden rounded-[15px] bg-(--v-tile) sm:min-h-[460px] ${className}`}>
      <div className="grid flex-1 place-items-center p-6 pb-16 sm:p-10 sm:pb-20">{children}</div>
      <p className="absolute bottom-6 left-6 text-[18px] font-medium text-(--v-muted) sm:left-8">{title}</p>
    </div>
  )
}

/** The notebook features that keep an analysis honest, as a grid of tiles */
export function Bento() {
  return (
    <section id="features" aria-labelledby="bento" className={`${band} scroll-mt-16`}>
      <div className={wrap}>
        <h2 id="bento" className={`${h1} text-center`}>
          Built for real analysis.
        </h2>
        <div className="mt-14 grid gap-4 sm:mt-24 lg:grid-cols-3">
          <Tile title="Runs until it works">
            <div className="w-full max-w-[320px] space-y-3 font-sans">
              <p className={`${card} ml-auto w-fit max-w-[240px] px-4 py-2.5 text-[13px]`}>Survival by arm, from first dose</p>
              <ul className="demo space-y-2 px-1 text-[12.5px] text-(--a-muted)">
                <Step>Read patients.csv, 412 rows</Step>
                <Step tone="text-(--a-warn)">Ran it: KeyError &apos;dose_date&apos;</Step>
                <Step>Checked the columns, found first_dose</Step>
                <Step tone="text-(--a-go)">Ran it again. The cell works.</Step>
              </ul>
            </div>
          </Tile>
          <Tile title="Verify">
            <div className={`${card} w-full max-w-[300px] p-5 text-[13px]`}>
              <p className="font-medium">Restart Python and rerun every cell</p>
              <p className="mt-1 text-[12px] text-(--a-muted)">Saved code only. No model calls.</p>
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
            </div>
          </Tile>
          <Tile title="Reads your brief">
            <div className="relative w-full max-w-[300px]">
              <div className={`${card} p-5 font-mono text-[11.5px] leading-[1.7]`}>
                <p className="text-(--a-faint)"># AGENTS.md</p>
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
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
          <Tile title="Saves as .ipynb">
            <div className="flex w-full max-w-[560px] flex-col items-center gap-5 sm:flex-row sm:gap-8">
              <span className={`${card} flex w-max shrink-0 items-center gap-2 px-3.5 py-2.5 text-[13px] font-medium`}>
                <FileGlyph tone="text-(--a-code-f)" />
                Survival analysis.ipynb
              </span>
              <div className="w-full max-w-[300px] space-y-3">
                <pre className={`${card} overflow-hidden p-4 font-mono text-[11px] leading-[1.7] text-(--a-muted)`}>
                  {`{
  "nbformat": 4,
  "cells": [ … ],
  "metadata": {
    "dalliance": { … }
  }
}`}
                </pre>
                <p className="px-1 text-[13px] text-(--v-muted)">Opens in Jupyter as it is. Nothing to export.</p>
              </div>
            </div>
          </Tile>
          <Tile title="Looks before it writes">
            <div className="w-full max-w-[300px] space-y-3">
              <pre className={`${card} overflow-hidden p-4 font-mono text-[11.5px] leading-[1.7]`}>
                <span className="text-(--a-faint)">{'>>> '}</span>
                {`df['arm'].value_counts()`}
                <span className="mt-2 block text-(--a-muted)">{`New regimen    206
Standard care  206`}</span>
              </pre>
              <p className="px-1 text-[13px] text-(--v-muted)">Quick checks on the data stay out of your notebook. Only the code that answers goes in the cell.</p>
            </div>
          </Tile>
        </div>
      </div>
    </section>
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

/* ------------------------------------------------------------------ Models */

export function Models() {
  return (
    <section id="models" aria-labelledby="models-h" className={`${band} scroll-mt-16`}>
      <div className={`${wrap} text-center`}>
        <h2 id="models-h" className={h1}>
          Every major model. No keys.
        </h2>
        <p className="mx-auto mt-4 max-w-[46ch] text-[17px] leading-[1.5] text-(--v-muted)">
          Claude, Gemini, GPT and more run through Dalliance Cloud on your plan, paid for in credits.
        </p>
        <div className="mt-14 grid min-h-[380px] place-items-center rounded-[30px] bg-(--v-tile) px-6 py-16 sm:mt-20">
          <div className="flex flex-col items-center gap-10">
            <ul className="flex flex-wrap items-center justify-center gap-x-12 gap-y-4 text-[28px] font-bold tracking-[-0.02em] text-(--v-ink) sm:text-[36px]">
              <li>Anthropic</li>
              <li className="text-(--v-faint)" aria-hidden>
                ·
              </li>
              <li>Google</li>
              <li className="text-(--v-faint)" aria-hidden>
                ·
              </li>
              <li>OpenAI</li>
            </ul>
            <ul className="flex max-w-[640px] flex-wrap justify-center gap-2">
              {['Claude Opus 5.5', 'Claude Sonnet 5.5', 'Claude Haiku 5.5', 'Gemini 4 Neon', 'Gemini 3.8 Flash', 'GPT-6.2 Sol', 'GPT-6.1 Terra'].map((m) => (
                <li key={m} className="rounded-full bg-(--v-card) px-3.5 py-1.5 text-[13px] font-medium text-(--v-soft) shadow-(--v-card-shadow)">
                  {m}
                </li>
              ))}
            </ul>
            <p className="max-w-[44ch] text-[14px] text-(--v-muted)">Sign in with your email. There are no API keys to manage, and the app sends no telemetry.</p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ What it is not */

const nots: { title: string; sub: string; body: string; glyph: string }[] = [
  { title: 'Not a chat', sub: 'A notebook you can rerun', glyph: '[ ]', body: 'Each answer stays next to its code and its outputs, in cells you can rerun top to bottom tomorrow, or next year.' },
  { title: 'Not a black box', sub: 'Every line in view', glyph: '</>', body: 'Every cell has a Code tab with the exact Python that ran. Edit it yourself and your version stays.' },
  { title: 'Not in the cloud', sub: 'Python runs on your Mac', glyph: '~/', body: 'Your notebooks and the Python kernel stay on your machine. Only your prompt and the context the agent reads go to the model, through Dalliance Cloud.' },
  { title: 'Not locked in', sub: 'Plain .ipynb files', glyph: '.nb', body: 'Notebooks save as standard nbformat 4. Open them in Jupyter, put them in git, send them to a colleague.' },
  { title: 'Not another API bill', sub: 'One plan', glyph: '$', body: 'Pro is $19.99 a month and includes the models. No API keys, no accounts with each provider.' },
  { title: 'Not finished', sub: 'Early preview', glyph: '0.4', body: 'Expect rough edges. Because the notebooks are plain files, trying it costs you nothing you cannot take with you.' },
]

export function NotCards() {
  return (
    <section aria-labelledby="not" className={band}>
      <div className={wrap}>
        <h2 id="not" className={h2}>
          What it is not
        </h2>
        <div className="mt-14 gap-4 sm:mt-24 sm:columns-2 lg:columns-3">
          {nots.map((n) => (
            <article key={n.title} className="mb-4 break-inside-avoid rounded-[15px] bg-(--v-tile) p-8">
              <header className="flex items-center gap-5">
                <span className="grid size-[58px] shrink-0 place-items-center rounded-full bg-(--v-card) font-mono text-[14px] font-medium text-(--v-ink)" aria-hidden>
                  {n.glyph}
                </span>
                <div>
                  <h3 className={`${serif} text-[21px] leading-[1.25] text-(--v-ink)`}>{n.title}</h3>
                  <p className="text-[16px] text-(--v-muted)">{n.sub}</p>
                </div>
              </header>
              <p className="mt-7 text-[17px] leading-[1.6] text-(--v-ink)">{n.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ FAQ */

const faqs: [string, ReactNode][] = [
  [
    'What is Dalliance for?',
    'Analysing data in a notebook without writing every line yourself. You describe a cell in plain language, the agent writes the Python, runs it on a local kernel, fixes it until it works and keeps the code.',
  ],
  [
    'How is this different from a chat assistant or Jupyter with AI?',
    'The agent runs and checks its own code before anything lands in your notebook, writes down how it read your prompt with every assumption underlined, and asks you when a wrong guess would change the result. An unchanged cell reruns its saved code without calling a model.',
  ],
  ['What does it cost?', 'Models run on a Dalliance plan. Pro is $19.99 a month and includes 1,000 credits of model use each month, where a credit is about a cent. Polar handles checkout and invoices, and Dalliance never sees your card.'],
  [
    'What do I need to run it?',
    'A Mac, Python and a Dalliance account. Notebook cells need Python 3.9 or newer, and Dalliance can set up a private environment with pandas, NumPy and matplotlib for you.',
  ],
  [
    'Where does my data go?',
    "Your notebooks and the Python kernel stay on your Mac. Your prompt and the notebook context the agent reads go through Dalliance Cloud to the model's provider. For each call Dalliance records the model and what it cost, never the prompt or the answer. The app sends no telemetry.",
  ],
  ['Can I edit the code it writes?', 'Yes. Every cell has a Code tab. Edit it and your version stays; the agent only regenerates when you change the prompt or correct an assumption.'],
  ['Can I open my notebooks in Jupyter?', 'Yes. Notebooks save as ordinary .ipynb files. Dalliance keeps its own fields under metadata, so Jupyter opens them unchanged.'],
]

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-h" className={`${band} scroll-mt-16`}>
      <div className={`${wrap} grid gap-10 lg:grid-cols-[1fr_1.9fr]`}>
        <h2 id="faq-h" className={h1}>
          Questions
        </h2>
        <div className="border-t border-(--v-line)">
          {faqs.map(([q, a]) => (
            <details key={q} className="group border-b border-(--v-line)">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-7 text-[18px] font-medium text-(--v-ink) sm:text-[20px] [&::-webkit-details-marker]:hidden">
                {q}
                <svg viewBox="0 0 16 16" className="size-4 shrink-0 stroke-(--v-muted) transition-transform duration-200 group-open:rotate-45" strokeWidth="1.5" aria-hidden>
                  <path d="M8 2v12M2 8h12" />
                </svg>
              </summary>
              <p className="-mt-2 max-w-[62ch] pb-7 text-[16px] leading-[1.65] text-(--v-muted)">{a}</p>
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
          <Link href="/blog" className="text-[16px] font-medium text-(--v-muted) transition-colors hover:text-(--v-ink)">
            See all
          </Link>
        </div>
        <ul className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="group block">
                <div className="aspect-[16/10] overflow-hidden rounded-[15px] bg-(--v-tile)">
                  {p.cover ? (
                    <CoverImage cover={p.cover} sizes="(min-width: 1000px) 400px, 92vw" eager={false} className="block size-full object-cover transition-transform duration-500 group-hover:scale-[1.02] [&_img]:size-full [&_img]:object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-(--v-faint)">
                      <BigMark className="h-10" />
                    </div>
                  )}
                </div>
                <p className="mt-4 flex gap-3 text-[13px] font-medium text-(--v-muted)">
                  <span className="rounded-full bg-(--v-tile) px-2.5 py-0.5">Blog</span>
                  <time dateTime={p.date}>{formatDate(p.date)}</time>
                </p>
                <h3 className={`${serif} mt-2 text-[23px] leading-[1.25] tracking-[-0.01em] text-balance text-(--v-ink)`}>{p.title}</h3>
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
function DotMark({ className = '', scale = 4 }: { className?: string; scale?: number }) {
  const cells: [number, number, boolean][] = []
  for (const [x, y] of MARK_SQUARES) {
    for (let i = 0; i < scale; i++) for (let j = 0; j < scale; j++) cells.push([x * scale + i, y * scale + j, (i + j + x + y) % 3 === 0])
  }
  return (
    <svg viewBox={`-1 -1 ${6 * scale + 1} ${7 * scale + 1}`} className={`block ${className}`} aria-hidden>
      {cells.map(([x, y, cross]) =>
        cross ? (
          <path key={`${x}-${y}`} d={`M${x - 0.22} ${y}H${x + 0.22}M${x} ${y - 0.22}V${y + 0.22}`} className="stroke-(--v-muted)" strokeWidth="0.09" />
        ) : (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="0.13" className="fill-(--v-ink)" />
        ),
      )}
    </svg>
  )
}

export function Closing() {
  return (
    <section aria-labelledby="closing" className="p-4 sm:p-8">
      <div className="v2-dots relative overflow-hidden rounded-[30px] bg-(--v-tile)">
        <DotMark className="absolute bottom-0 left-[3%] h-[62%] max-lg:opacity-40" scale={4} />
        <DotMark className="absolute right-[18%] bottom-0 h-[24%] max-sm:hidden" scale={2} />
        <div className="relative flex min-h-[420px] flex-col items-center justify-center px-6 py-20 text-center sm:min-h-[520px]">
          <h2 id="closing" className={`${serif} max-w-[16ch] text-[40px] leading-[1.08] tracking-[-0.03em] text-balance text-(--v-ink) sm:text-[56px]`}>
            Write the question. Keep the code.
          </h2>
          <div className="mt-8">
            <Download from="v2-end" large />
          </div>
          <InstallCommand centred />
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Footer */

export function Footer() {
  const groups: [string, [string, string, boolean?][]][] = [
    ['Product', [['Features', '#features'], ['Models', '#models'], ['FAQ', '#faq'], ['Download for Mac', '/download?from=v2-footer']]],
    ['Resources', [['Blog', '/blog'], ['RSS feed', '/blog/rss.xml'], ['Install script', '/install.sh'], ['Releases', 'https://github.com/amirhesham65/dalliance-releases/releases', true]]],
    ['Information', [['Privacy', '/privacy'], ['Current site', '/']]],
  ]
  return (
    <footer className="overflow-hidden px-6 pt-16 sm:px-8 sm:pt-24">
      <div className="grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 lg:grid-cols-[repeat(3,1fr)_1.2fr]">
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-[18px] font-medium text-(--v-ink)">{title}</h2>
            <ul className="mt-5 space-y-3.5 text-[16px] text-(--v-muted)">
              {links.map(([label, href, external]) => (
                <li key={label}>
                  <a href={href} className="transition-colors hover:text-(--v-ink)" {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div className="col-span-2 text-[16px] leading-[1.6] text-(--v-muted) sm:col-span-1">
          <p>
            Designed and built by <span className="text-(--v-ink)">{site.author}</span>
          </p>
          <p className="mt-4">© 2026</p>
        </div>
      </div>
      <p
        aria-hidden
        className={`pointer-events-none mt-20 -mb-[0.24em] text-center ${serif} text-[23vw] leading-[0.9] tracking-[-0.04em] text-(--v-tile) select-none`}
      >
        dalliance
      </p>
    </footer>
  )
}
