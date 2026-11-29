import type { Metadata } from 'next'
import { PageHeader, Shell } from '@/components/site/ui'
import { serif, wrap } from '@/components/site/styles'
import { feedAlternate } from '@/lib/blog'
import { site } from '@/lib/site'
import { CookieSettingsButton } from '@/components/site/CookieBanner'

const description = 'What this site counts, what Dalliance keeps on your computer, what your account holds, what goes to the model, and who handles it.'

export const metadata: Metadata = {
  title: 'Privacy',
  description,
  alternates: { canonical: '/privacy', types: feedAlternate },
  // Metadata merges shallowly, so the page restates the whole Open Graph block rather than only the url
  openGraph: { type: 'website', siteName: site.name, locale: 'en_US', title: `Privacy · ${site.name}`, description, url: '/privacy' },
  twitter: { card: 'summary_large_image', title: `Privacy · ${site.name}`, description },
}

const sections: { id: string; label: string; rows: { k: string; v: string }[] }[] = [
  {
    id: 'site',
    label: 'This website',
    rows: [
      { k: 'Page views.', v: 'Counted with Vercel Web Analytics: the page, the site that sent you, your country, browser, operating system and device type.' },
      { k: 'Downloads.', v: 'Each download is logged with the time, the installer, the button or link it came from, the page it was on, where you first came from (see below), your country, region and city, browser, operating system and device type. Not your IP address. Only the latest 10,000 downloads are kept.' },
      {
        k: 'Link sources.',
        v: 'When you arrive from a link that says where it came from, such as a short code like "li" for LinkedIn, a campaign tag, or another site linking here, the site notes that one word, to count which links bring visitors and sign-ups. A banner asks whether it may keep it.',
      },
      {
        k: 'Before you answer.',
        v: "The word stays in this browser tab's session storage only, and is gone when you close the tab. A download in the same visit is logged with it. No cookie is set.",
      },
      {
        k: 'If you accept.',
        v: 'The site keeps the first such word in a first-party cookie called dalliance_ref for 90 days. Later visits never change it. Only dalliance.io and cloud.dalliance.io read it: downloads are logged with it, and an account created in that browser keeps it as where it came from. No third party sees it, and it is not used to follow you across sites or link your visits.',
      },
      {
        k: 'If you decline.',
        v: 'Nothing is kept, the word is dropped, and an account you create counts as "direct".',
      },
      {
        k: 'Your answer.',
        v: 'Either way, a cookie called dalliance_consent remembers your answer for 180 days, so the banner does not ask again. It holds only "accepted" or "declined". Change your answer any time with Cookie settings, below or in the footer. Declining later also removes dalliance_ref.',
      },
    ],
  },
  {
    id: 'local',
    label: 'On your computer',
    rows: [
      { k: 'Your work.', v: 'Notebooks, data files and code stay on your computer. Python runs there, and nothing is uploaded except what a model request carries.' },
      { k: 'Sign-in.', v: "Your session is encrypted with your system's own protection, the Keychain on a Mac and Windows data protection on a PC, and stays in the app." },
      { k: 'Logs.', v: 'Kept in the app data folder. Never uploaded.' },
    ],
  },
  {
    id: 'account',
    label: 'Your account',
    rows: [
      { k: 'Who you are.', v: 'Your email address. You sign in with a link sent to it.' },
      { k: 'Where you came from.', v: 'When your account is created, it keeps the dalliance_ref cookie\'s value if you accepted it on this site, or "direct". It is set once and never changed, and the app never sends it.' },
      { k: 'Your plan.', v: 'Polar handles checkout, payment, invoices and sales tax as the merchant of record. Dalliance keeps your subscription and never sees your card.' },
      { k: 'Usage.', v: 'For each model call: when it ran, the model, and the credits it used. Never the prompt or the answer.' },
      {
        k: 'Free credits.',
        v: "When your account first runs a model, Dalliance records that it got its free credits: when, your email address in a standard form (lowercase, without a +tag, and for Gmail without dots), and a keyed hash of your IP address, so each address and network gets them only so often. Your IP address isn't stored, only a keyed hash of it.",
      },
    ],
  },
  {
    id: 'model',
    label: 'Model requests',
    rows: [
      { k: 'What is sent.', v: 'Your question and what the assistant reads to answer it: column names and table sizes, up to 15 rows of a table it prints, the charts it draws, and files it opens in your project folder.' },
      {
        k: 'Where.',
        v: site.zeroDataRetention
          ? "Through Dalliance Cloud to Vercel AI Gateway, which sends it to the model's provider. Every call runs with zero data retention, so the provider doesn't keep it or train on it, and Dalliance doesn't log it."
          : "Through Dalliance Cloud to Vercel AI Gateway, which sends it to the model's provider under that provider's API terms. Dalliance doesn't log it.",
      },
      { k: 'Reruns.', v: 'A cell that already works reruns its saved code and never calls a model.' },
      { k: 'Titles.', v: 'A small model names each cell. You can turn this off.' },
      { k: '.env files.', v: "The assistant's file reader skips them. Code it runs can still open them." },
      { k: 'Patient data.', v: 'Dalliance has no HIPAA business associate agreement. Keep identifiable health information out of what the assistant reads, and use de-identified data.' },
    ],
  },
  {
    id: 'services',
    label: 'Who handles it',
    rows: [
      { k: 'Vercel.', v: 'Hosts this website and Dalliance Cloud, and runs the AI gateway that forwards model requests.' },
      { k: 'Model providers.', v: 'Anthropic, Google, OpenAI and the other makers whose models you choose answer the requests.' },
      { k: 'Convex.', v: 'Stores your account, your subscription and the usage ledger.' },
      { k: 'Polar.', v: 'Takes payments and sends invoices.' },
      { k: 'Resend.', v: 'Sends the sign-in emails.' },
    ],
  },
  {
    id: 'telemetry',
    label: 'Telemetry',
    rows: [
      { k: 'None.', v: 'The app sends no analytics, crash reports or usage data.' },
      { k: 'Update checks.', v: 'When it starts, and every six hours while it runs, the app reads the latest version number from GitHub, where releases are published. Nothing about you or your work is sent.' },
    ],
  },
]

const updated = site.privacyUpdated
const formatted = new Date(`${updated}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function Privacy() {
  return (
    <Shell>
      <PageHeader eyebrow={<time dateTime={updated}>Updated {formatted}</time>} title="Privacy">
        This site counts visits without tracking you, and asks before keeping one first-party cookie for where you came from. The app keeps your work on your computer and sends nothing about how you use it.
      </PageHeader>
      <div className={`${wrap} pb-20 sm:pb-36`}>
        {sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="grid scroll-mt-24 gap-4 border-t border-(--s-line) py-10 sm:grid-cols-[1fr_2fr] sm:gap-12 sm:py-14">
            <h2 id={`${s.id}-h`} className={`${serif} text-[26px] leading-[1.2] tracking-[-0.015em] text-(--s-ink) sm:text-[30px]`}>
              {s.label}
            </h2>
            <div className="max-w-[62ch] space-y-4 text-[16px] leading-[1.65] text-(--s-soft)">
              {s.rows.map((r) => (
                <p key={r.k}>
                  <span className="font-semibold text-(--s-ink)">{r.k}</span> {r.v}
                </p>
              ))}
              {s.id === 'site' && <CookieSettingsButton className="cursor-pointer text-(--s-ink) underline underline-offset-4 hover:no-underline" />}
            </div>
          </section>
        ))}
        <section aria-labelledby="contact-h" className="grid gap-4 border-y border-(--s-line) py-10 sm:grid-cols-[1fr_2fr] sm:gap-12 sm:py-14">
          <h2 id="contact-h" className={`${serif} text-[26px] leading-[1.2] tracking-[-0.015em] text-(--s-ink) sm:text-[30px]`}>
            Questions
          </h2>
          <p className="max-w-[62ch] text-[16px] leading-[1.65] text-(--s-soft)">
            Email{' '}
            <a href={`mailto:${site.supportEmail}`} className="text-(--s-ink) underline underline-offset-4 hover:no-underline">
              {site.supportEmail}
            </a>
            , including for a data processing agreement, and a person replies.
          </p>
        </section>
      </div>
    </Shell>
  )
}
