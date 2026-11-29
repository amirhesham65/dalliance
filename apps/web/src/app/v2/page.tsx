import type { Metadata } from 'next'
import { Manrope } from 'next/font/google'
import { GeistSerif } from 'geist/font/serif/variable'
import { Demo } from '@/components/demo/Demo'
import { Showcase } from '@/components/v2/Showcase'
import { Articles, Careful, Closing, Faq, Footer, Models, NotCards, Pricing, Privacy, Prompts, Reproducible, Statement, TrustStrip } from '@/components/v2/Sections'
import { BigMark, Download, Nav, band, h1, serif, wrap } from '@/components/v2/parts'
import { listPosts } from '@/lib/blog'
import { site } from '@/lib/site'

// The preview's own voice: a rounded geometric sans for the page, while the app mockups keep Inter
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' })

export const metadata: Metadata = {
  title: 'Preview',
  description: 'Ask your data questions in plain English and get answers you can rerun. Dalliance writes, runs and checks the Python on your Mac, and keeps the code.',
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
            <BigMark className="h-12" />
            <p className="mt-8 rounded-full bg-(--v-tile) px-3 py-1 text-[13px] font-medium text-(--v-muted)">For researchers · {site.status}</p>
            {/* Geist Serif comes in one weight, so the headline stays at 400 rather than a faked bold */}
            <h1 id="hero" className={`${serif} mt-6 text-[46px] leading-[1.08] tracking-[-0.03em] text-balance text-(--v-ink) sm:text-[68px] sm:leading-[1.05]`}>
              Ask your data questions.
              <br />
              Get answers you can rerun.
            </h1>
            <p className="mt-6 max-w-[540px] text-[16px] leading-[1.45] text-pretty text-(--v-muted) sm:text-[17px]">
              Describe each step in plain English. Dalliance writes the Python, runs it on your Mac, checks the result and keeps the code, so anyone can reproduce it.
            </p>
            <div className="mt-11">
              <Download from="v2-hero" large />
            </div>
            <p className="mt-4 text-[13px] text-(--v-muted)">No coding needed. For Mac, with Python 3.9 or newer.</p>
          </div>

          {/* The working demo, on a soft grey stage */}
          <div id="demo" className="mt-20 scroll-mt-10 px-3 pt-20 pb-16 sm:mt-28 sm:px-10 sm:pt-32 sm:pb-28" style={{ background: 'var(--v-stage)' }}>
            <div className="mx-auto max-w-[1200px]">
              <Demo />
            </div>
          </div>
        </section>

        <TrustStrip />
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
    </div>
  )
}
