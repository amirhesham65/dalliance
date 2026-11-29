import type { Metadata } from 'next'
import { Demo } from '@/components/demo/Demo'
import { Showcase } from '@/components/home/Showcase'
import { Articles, Careful, Closing, Faq, FreeStart, Pricing, Privacy, Prompts, Reproducible, Statement, TrustStrip, Versus } from '@/components/home/Sections'
import { faqs } from '@/lib/faqs'
import { BigMark, Footer, Nav, Platforms } from '@/components/site/ui'
import { Download } from '@/components/site/Download'
import { band, h1, serif, wrap } from '@/components/site/styles'
import { feedAlternate, listPosts } from '@/lib/blog'
import { jsonLdScript, publisher } from '@/lib/seo'
import { site } from '@/lib/site'
import heroShot from '@/assets/shots/hero-light.png'

// The layout's title and description are the home page's; this only pins the canonical and keeps the feed link
export const metadata: Metadata = {
  alternates: { canonical: '/', types: feedAlternate },
}

// The headline is two sentences, one per line
const [lead, rest] = site.headline.split(/(?<=\.) /)

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${site.url}/#website`,
      url: `${site.url}/`,
      name: site.name,
      description: site.description,
      inLanguage: 'en',
      publisher: { '@id': publisher['@id'] },
    },
    publisher,
    {
      '@type': 'SoftwareApplication',
      '@id': `${site.url}/#app`,
      name: site.name,
      description: site.description,
      url: `${site.url}/`,
      applicationCategory: 'BusinessApplication',
      applicationSubCategory: 'Data analysis',
      operatingSystem: 'macOS, Windows',
      downloadUrl: `${site.url}/download`,
      screenshot: `${site.url}${heroShot.src}`,
      // The plans, as Pricing on this page states them, from site.pricing
      offers: offers(),
      featureList: [
        'Plain English questions, one notebook cell at a time',
        'Runs and checks its own code before answering',
        'Underlines every assumption it made',
        'One-click Verify reruns the notebook from a clean start',
        'Records package versions and data file fingerprints',
        'Saves standard Jupyter notebooks',
        ...(site.zeroDataRetention ? ['Zero data retention on every model call'] : []),
      ],
      fileFormat: 'application/x-ipynb+json',
      author: { '@type': 'Person', name: site.author },
      publisher: { '@id': publisher['@id'] },
    },
    {
      '@type': 'FAQPage',
      '@id': `${site.url}/#faq`,
      mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ],
}

/** Starter, Pro Monthly and Pro Annual as schema.org Offers. Pro's price is per month or per year (`MON`, `ANN`) */
function offers() {
  const { currency, starterCredits, proMonthly, proAnnual } = site.pricing
  const url = `${site.url}/#pricing`
  const recurring = (name: string, price: number, unitCode: 'MON' | 'ANN') => ({
    '@type': 'Offer',
    name,
    url,
    price: price.toFixed(2),
    priceCurrency: currency,
    priceSpecification: { '@type': 'UnitPriceSpecification', price: price.toFixed(2), priceCurrency: currency, referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode } },
  })
  return [
    { '@type': 'Offer', name: 'Starter', description: `${starterCredits} one-time credits, no credit card required`, url, price: '0.00', priceCurrency: currency },
    recurring('Pro Monthly', proMonthly, 'MON'),
    recurring('Pro Annual', proAnnual, 'ANN'),
  ]
}

export default async function Home() {
  const posts = (await listPosts()).filter((p) => !p.draft).slice(0, 3)
  return (
    <>
      {jsonLdScript(jsonLd)}
      <Nav />

      <main id="main">
        <section aria-labelledby="hero" className="pt-10 sm:pt-12">
          <div className={`${wrap} flex flex-col items-center pt-12 text-center sm:pt-16`}>
            {/* The hero lands in one sequence: the mark builds, then each headline line, then the rest. See .site-rise and .site-fade */}
            <BigMark className="h-12" assemble />
            {/* Geist Serif comes in one weight, so the headline stays at 400 rather than a faked bold */}
            <h1 id="hero" className={`${serif} mt-10 text-[clamp(36px,7.4vw,72px)] leading-[1.05] tracking-[-0.03em] text-balance text-(--s-ink)`}>
              {/* Each line balances on its own, so a narrow screen breaks "Dalliance writes / the code." rather than orphaning a word */}
              <span style={{ animationDelay: '350ms' }} className="site-rise block">
                {lead}
              </span>
              <span style={{ animationDelay: '470ms' }} className="site-rise block">
                {rest}
              </span>
            </h1>
            <p style={{ animationDelay: '640ms' }} className="site-fade mt-6 max-w-[500px] text-[16px] leading-[1.45] text-pretty text-(--s-muted) sm:text-[17px]">
              {site.tagline}
            </p>
            <div style={{ animationDelay: '740ms' }} className="site-fade mt-11">
              <Download from="hero" large />
            </div>
            <div style={{ animationDelay: '740ms' }} className="site-fade mt-4 flex flex-col items-center gap-2">
              <FreeStart />
              <Platforms from="hero" />
            </div>
          </div>

          {/* The working demo, on a soft grey stage */}
          <div id="demo" className="mt-20 scroll-mt-10 px-3 pt-20 pb-16 sm:mt-28 sm:px-10 sm:pt-32 sm:pb-28" style={{ background: 'var(--s-stage)' }}>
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
        <Versus />
        <Pricing />
        <Faq />
        <Articles posts={posts} />
        <Closing />
      </main>

      <Footer />
    </>
  )
}
