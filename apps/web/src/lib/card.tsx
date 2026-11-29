import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { site } from './site'

export const cardSize = { width: 1200, height: 630 }
export const cardAlt = `${site.name}. ${site.headline} ${site.tagline}`

// The card can't read woff2, which is all the geist package ships, so Geist Serif is kept as a TTF next to the site.
// Inter stands in for Manrope, which isn't installed locally
const geist = () => readFile(join(process.cwd(), 'src/assets/fonts/GeistSerif-Regular.ttf'))
const inter = (weight: 400 | 500) => readFile(join(process.cwd(), 'node_modules/@fontsource/inter/files', `inter-latin-${weight}-normal.woff`))

/** The social card, in the site's look: the mark and name, a serif headline, a line under it. A blog post passes its own. */
export async function socialCard({
  headline = site.headline,
  tagline = site.tagline,
  footer = `For Mac and Windows · Reproducible${site.zeroDataRetention ? ' · Zero data retention' : ''}`,
}: { headline?: string; tagline?: string; footer?: string } = {}) {
  const [serif, sans, sansMedium] = await Promise.all([geist(), inter(400), inter(500)])
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '64px 80px 60px', background: site.canvas.light, color: '#1a1a1a' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width={30} height={35} viewBox="0 0 6 7" shapeRendering="crispEdges">
            {MARK_SQUARES.map(([x, y]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#1a1a1a" />
            ))}
          </svg>
          <div style={{ fontFamily: 'Serif', fontSize: 38, letterSpacing: '-0.02em' }}>Dalliance</div>
        </div>
        {/* A long post title or summary steps down a size so both still fit above the footer */}
        {/* Each sentence on its own line, as the home page sets the headline */}
        <div style={{ marginTop: 56, display: 'flex', flexDirection: 'column', fontFamily: 'Serif', fontSize: headline.length > 48 ? 62 : 76, lineHeight: 1.05, letterSpacing: '-0.03em', maxWidth: 1040 }}>
          {headline.split(/(?<=\.) /).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
        <div style={{ marginTop: 26, fontFamily: 'Sans', fontSize: tagline.length > 110 ? 25 : 29, lineHeight: 1.4, color: '#7d7d7d', maxWidth: 960 }}>{tagline}</div>
        <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', fontFamily: 'Sans', fontWeight: 500, fontSize: 23, color: '#7d7d7d' }}>
          <span>{footer}</span>
          <span>{site.url.replace(/^https?:\/\//, '')}</span>
        </div>
      </div>
    ),
    {
      ...cardSize,
      fonts: [
        { name: 'Serif', data: serif, weight: 400, style: 'normal' },
        { name: 'Sans', data: sans, weight: 400, style: 'normal' },
        { name: 'Sans', data: sansMedium, weight: 500, style: 'normal' },
      ],
    },
  )
}
