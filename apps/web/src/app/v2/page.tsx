import type { Metadata } from 'next'
import { Manrope } from 'next/font/google'
import { GeistSerif } from 'geist/font/serif/variable'
import { Demo } from '@/components/demo/Demo'
import { Showcase } from '@/components/v2/Showcase'
import { Articles, Bento, Closing, Faq, Footer, Models, NotCards, Prompts, Statement } from '@/components/v2/Sections'
import { BigMark, Download, Nav, band, h1, serif, wrap } from '@/components/v2/parts'
import { listPosts } from '@/lib/blog'
import { site } from '@/lib/site'

// The preview's own voice: a rounded geometric sans for the page, while the app mockups keep Inter
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' })

export const metadata: Metadata = {
  title: 'Preview',
  description: site.description,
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
            <p className="mt-8 rounded-full bg-(--v-tile) px-3 py-1 text-[13px] font-medium text-(--v-muted)">{site.status} · For Mac</p>
            {/* Geist Serif comes in one weight, so the headline stays at 400 rather than a faked bold */}
            <h1 id="hero" className={`${serif} mt-6 text-[46px] leading-[1.08] tracking-[-0.03em] text-balance text-(--v-ink) sm:text-[68px] sm:leading-[1.05]`}>
              Coding agent
              <br />
              for your research.
            </h1>
            <p className="mt-6 max-w-[470px] text-[16px] leading-[1.45] text-pretty text-(--v-muted) sm:text-[17px]">
              Write each notebook cell in plain language. Dalliance writes the Python, runs it, and keeps the code that works.
            </p>
            <div className="mt-11">
              <Download from="v2-hero" large />
            </div>
            <p className="mt-4 text-[13px] text-(--v-muted)">Sign in with your email. Models come with your plan, no API keys.</p>
          </div>

          {/* The working demo, on a soft grey stage */}
          <div id="demo" className="mt-20 scroll-mt-10 px-3 pt-20 pb-16 sm:mt-28 sm:px-10 sm:pt-32 sm:pb-28" style={{ background: 'var(--v-stage)' }}>
            <div className="mx-auto max-w-[1200px]">
              <Demo />
            </div>
          </div>
        </section>

        <Statement />

        <section aria-labelledby="showcase" className={band}>
          <div className={wrap}>
            <h2 id="showcase" className={`${h1} max-w-[14ch] sm:max-w-none`}>
              Ask in words. Check every step.
            </h2>
            <div className="mt-6 sm:mt-0">
              <Showcase />
            </div>
          </div>
        </section>

        <Prompts />
        <Bento />
        <NotCards />
        <Models />
        <Faq />
        <Articles posts={posts} />
        <Closing />
      </main>

      <Footer />
    </div>
  )
}
