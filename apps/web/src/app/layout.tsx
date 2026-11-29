import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono, Manrope, Source_Serif_4 } from 'next/font/google'
import { GeistSerif } from 'geist/font/serif/variable'
import { Analytics } from '@vercel/analytics/next'
import { CookieBanner } from '@/components/site/CookieBanner'
import { feedAlternate } from '@/lib/blog'
import { site } from '@/lib/site'
import './globals.css'

// The site's voice: Manrope for text, Geist Serif (its one file, from the geist package) for headings
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' })
// The app's voices, for the mockups and code: Inter for its interface, Source Serif for its answers, JetBrains Mono
// for code. Mono shows only in code, never in the first screen, so it doesn't preload
const sans = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const serif = Source_Serif_4({ subsets: ['latin'], variable: '--font-source-serif', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono', display: 'swap', preload: false })

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  keywords: [...site.keywords],
  authors: [{ name: site.author }],
  creator: site.author,
  category: 'technology',
  // No canonical here: one in the layout would reach every page that doesn't set its own, the 404 included, and
  // point it at the home page. Each indexed page sets its own clean path, which metadataBase makes absolute
  alternates: { types: feedAlternate },
  openGraph: {
    type: 'website',
    siteName: site.name,
    title: site.title,
    description: site.description,
    url: '/',
    locale: 'en_US',
  },
  twitter: { card: 'summary_large_image', title: site.title, description: site.description },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  formatDetection: { telephone: false, email: false, address: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: site.canvas.light },
    { media: '(prefers-color-scheme: dark)', color: site.canvas.dark },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${GeistSerif.variable} ${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body className="antialiased">
        <a className="absolute -top-12 left-3 z-40 rounded-full bg-(--s-btn) px-4 py-2 text-[14px] font-semibold text-(--s-btn-fg) focus:top-3" href="#main">
          Skip to content
        </a>
        {children}
        {/* Asks before keeping the attribution cookie. Analytics below is cookieless and doesn't wait for it */}
        <CookieBanner />
        {/* Cookieless page views, sent only from Vercel deployments, never in development */}
        <Analytics />
      </body>
    </html>
  )
}
