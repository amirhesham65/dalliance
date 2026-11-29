import type { Metadata } from 'next'
import { Manrope } from 'next/font/google'
import { GeistSerif } from 'geist/font/serif/variable'
import { Demo } from '@/components/demo/Demo'
import { Showcase } from '@/components/v2/Showcase'
import { Articles, Careful, Closing, Faq, Footer, Models, NotCards, Pricing, Privacy, Prompts, Reproducible, Statement, TrustStrip } from '@/components/v2/Sections'
import { BigMark, Download, Nav, band, h1, serif, wrap } from '@/components/v2/parts'
import { DevMotionSwitch } from '@/components/v2/DevMotionSwitch'
import { listPosts } from '@/lib/blog'
import { site } from '@/lib/site'

// The preview's own voice: a rounded geometric sans for the page, while the app mockups keep Inter
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' })

export const metadata: Metadata = {
  title: 'Preview',
  description: 'You do the analysis, Dalliance writes the code. Ask questions about your data in plain English, and every result runs on your Mac with the steps to reproduce it.',
  alternates: { canonical: '/v2' },
  // A design exploration beside the real home page, so search engines keep to the real one
  robots: { index: false, follow: true },
}

export default async function V2() {
  const posts = (await listPosts()).filter((p) => !p.draft).slice(0, 3)
  return (
    <div className={`v2 ${manrope.variable} ${GeistSerif.variable} min-h-screen antialiased`}>
      <Nav />

      <main id="main">
        <section aria-labelledby="hero" className="pt-10 sm:pt-12">
          <div className={`${wrap} flex flex-col items-center pt-12 text-center sm:pt-16`}>
            {/* The hero lands in one sequence: the mark builds, then the pill, each headline line, the rest. See .v2-rise and .v2-fade */}
            <BigMark className="h-12" assemble />
            <p style={{ animationDelay: '250ms' }} className="v2-fade mt-8 rounded-full bg-(--v-tile) px-3 py-1 text-[13px] font-medium text-(--v-muted)">For researchers · {site.status}</p>
            {/* Geist Serif comes in one weight, so the headline stays at 400 rather than a faked bold */}
            <h1 id="hero" className={`${serif} mt-6 text-[clamp(36px,7.4vw,72px)] leading-[1.05] tracking-[-0.03em] text-balance text-(--v-ink)`}>
              {/* Each line balances on its own, so a narrow screen breaks "Dalliance writes / the code." rather than orphaning a word */}
              <span style={{ animationDelay: '350ms' }} className="v2-rise block">You do the analysis.</span>
              <span style={{ animationDelay: '470ms' }} className="v2-rise block">Dalliance writes the code.</span>
            </h1>
            <p style={{ animationDelay: '640ms' }} className="v2-fade mt-6 max-w-[500px] text-[16px] leading-[1.45] text-pretty text-(--v-muted) sm:text-[17px]">
              Ask questions about your data in plain English. Every result runs on your Mac and comes with the steps to reproduce it.
            </p>
            <div style={{ animationDelay: '740ms' }} className="v2-fade mt-11">
              <Download from="v2-hero" large />
            </div>
            <p style={{ animationDelay: '740ms' }} className="v2-fade mt-4 text-[13px] text-(--v-muted)">For Mac, with Python 3.9 or newer.</p>
          </div>

          {/* The working demo, on a soft grey stage */}
          <div id="demo" className="mt-20 scroll-mt-10 px-3 pt-20 pb-16 sm:mt-28 sm:px-10 sm:pt-32 sm:pb-28" style={{ background: 'var(--v-stage)' }}>
            <div className="mx-auto max-w-[1200px]">
              <Demo />
              <TrustStrip />
            </div>
          </div>
        </section>

        <Statement />

        <section id="how" aria-labelledby="showcase" className={`${band} scroll-mt-16`}>
          <div className={wrap}>
            <h2 id="showcase" className={`${h1} max-w-[14ch] sm:max-w-none`}>
              Ask in words. Check every step.
            </h2>
            <div className="mt-6 sm:mt-0">
              <Showcase />
            </div>
          </div>
        </section>

        <Reproducible />
        <Careful />
        <Privacy />
        <Prompts />
        <Models />
        <NotCards />
        <Pricing />
        <Faq />
        <Articles posts={posts} />
        <Closing />
      </main>

      <Footer />
      {process.env.NODE_ENV === 'development' && <DevMotionSwitch />}
    </div>
  )
}
