import type { NextConfig } from 'next'
import createMDX from '@next/mdx'

const config: NextConfig = {
  transpilePackages: ['@dalliance/brand', '@dalliance/shared'],
  poweredByHeader: false,
  images: { formats: ['image/avif', 'image/webp'] },
  // The new home page was previewed at /v2 before it replaced the old one; links to it land on the home page
  redirects: async () => [{ source: '/v2', destination: '/', permanent: true }],
  headers: async () => [
    // Blog posts' sample files download rather than open, and stay out of search so the post ranks instead
    ...(
      [
        ['csv', 'text/csv; charset=utf-8'],
        ['ipynb', 'application/x-ipynb+json'],
      ] as const
    ).map(([ext, type]) => ({
      source: `/samples/:slug/:file([^/]+\\.${ext})`,
      headers: [
        { key: 'Content-Type', value: type },
        { key: 'Content-Disposition', value: 'attachment' },
        { key: 'X-Robots-Tag', value: 'noindex' },
      ],
    })),
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
      ],
    },
  ],
}

// Blog posts are MDX in src/content/blog. Plugins are named as strings, since Turbopack can't take functions
const withMDX = createMDX({
  options: {
    remarkPlugins: ['remark-gfm', 'remark-frontmatter', 'remark-mdx-frontmatter'],
    rehypePlugins: ['rehype-slug'],
    // Footnotes, [^1] in a post, collect under a visible Sources heading at the end
    remarkRehypeOptions: { footnoteLabel: 'Sources', footnoteLabelProperties: { className: [] } },
  },
})

export default withMDX(config)
