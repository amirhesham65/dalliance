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
  tagline: 'Ask questions about your data in plain English. Every result runs on your Mac and comes with the steps to reproduce it.',
  // The search snippet, inside 160 characters
  description:
    'Ask questions about your data in plain English. Dalliance writes and runs the Python on your Mac, checks it, and keeps every step so results can be reproduced.',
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
    'Mac data analysis app',
    'ipynb',
  ],
  status: 'Early preview',
  // When the home page's and the privacy page's own copy last changed, for the sitemap. The privacy page shows its date
  homeUpdated: '2026-11-28',
  privacyUpdated: '2026-11-28',
  // Where customers reach a person. Shown in the pricing, the FAQ, the footer and the privacy page
  supportEmail: 'support@dalliance.io',
  // The canvas behind every page, light and dark, for the browser chrome and the web app manifest
  canvas: { light: '#f9f9f9', dark: '#111111' },
  // Whether the pages claim that every model call runs with zero data retention. On, but production doesn't do it yet:
  // dalliance-cloud still sets ZERO_DATA_RETENTION=off because the Vercel team is on Hobby. Move the team to Pro and
  // remove that variable before any page with this claim ships. See docs/deploying.md and docs/website.md
  zeroDataRetention: true as boolean,
  // The latest release in the public releases repo, which the release workflow publishes to. See docs/releasing.md
  downloadUrl: 'https://github.com/amirhesham65/dalliance-releases/releases/latest/download/Dalliance.dmg',
} as const
