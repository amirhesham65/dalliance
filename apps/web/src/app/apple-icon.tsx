import { ImageResponse } from 'next/og'
import { MARK_SQUARES } from '@dalliance/brand/mark'
import { site } from '@/lib/site'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

/** The mark on the site's canvas, for home screens and bookmarks. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: site.canvas.light }}>
        <svg width={96} height={112} viewBox="0 0 6 7" shapeRendering="crispEdges">
          {MARK_SQUARES.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#1a1a1a" />
          ))}
        </svg>
      </div>
    ),
    size,
  )
}
