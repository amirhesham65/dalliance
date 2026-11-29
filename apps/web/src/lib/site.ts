import { brand } from '@dalliance/brand/brand'

/** Everything the pages, metadata and social cards say about the site, in one place. */
export const site = {
  ...brand,
  // `||`, not `??`: a variable set but left blank, as Vercel allows, counts as unset
  url: (process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://dalliance.io').replace(/\/$/, ''),
  // The search result: the brand, then what it is and who it's for, inside 60 characters
  title: 'Dalliance · Reproducible AI data analysis for researchers',
  // The home page's headline and the line under it, also on the social card
  headline: 'You do the analysis. Dalliance writes the code.',
  tagline: 'Ask questions about your data in plain English. Every result runs on your computer and comes with the steps to reproduce it.',
  // The search snippet, inside 160 characters
  description:
    'Ask questions about your data in plain English. Dalliance writes and runs the Python on your computer, checks it, and keeps every step to reproduce it.',
  keywords: [
    'AI data analysis',
    'reproducible research',
    'data analysis for researchers',
    'no-code data analysis',
    'plain English data analysis',
    'AI notebook',
    'Jupyter alternative',
    'life science data analysis',
    'biostatistics',
    'survival analysis',
    'data analysis app for Mac and Windows',
    'ipynb',
  ],
  // When the home page's and the privacy page's own copy last changed, for the sitemap. The privacy page shows its date
  homeUpdated: '2026-11-29',
  privacyUpdated: '2026-11-29',
  // Where customers reach a person. Shown in the FAQ, the footer and the privacy page
  supportEmail: 'support@dalliance.io',
  // The prices the Pricing section, the FAQ and the structured data all state, in US dollars. They must match the
  // Polar products and the credits set on Convex (POLAR_PRO_CREDITS, POLAR_PRO_ANNUAL_CREDITS, STARTER_CREDITS,
  // ROLLOVER_CAP_CREDITS). See docs/website.md and docs/billing.md
  pricing: {
    currency: 'USD',
    starterCredits: 100,
    proMonthly: 19.99,
    proAnnual: 199,
    proCredits: 1000,
    rolloverCap: 2000,
    labPack: { seats: 5, perYear: 799 },
  },
  // The canvas behind every page, light and dark, for the browser chrome and the web app manifest
  canvas: { light: '#f9f9f9', dark: '#111111' },
  // Whether the pages claim that every model call runs with zero data retention. Off while dalliance-cloud sets
  // ZERO_DATA_RETENTION=off on the Hobby team. Turn it on only once every call carries the flag: move the team to Pro,
  // remove that variable, check a call. See docs/deploying.md and docs/website.md
  zeroDataRetention: false as boolean,
  // The installers on the latest release in the public releases repo, which the release workflow publishes to.
  // /download picks one. See docs/releasing.md
  downloads: {
    mac: 'https://github.com/amirhesham65/dalliance-releases/releases/latest/download/Dalliance.dmg',
    'windows-x64': 'https://github.com/amirhesham65/dalliance-releases/releases/latest/download/Dalliance-Setup-x64.exe',
    'windows-arm64': 'https://github.com/amirhesham65/dalliance-releases/releases/latest/download/Dalliance-Setup-arm64.exe',
  },
} as const
