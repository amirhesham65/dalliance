import { cardSize, socialCard } from '@/lib/card'
import { site } from '@/lib/site'

const tagline = 'What this site counts, what stays on your computer, what goes to the model, and who handles it.'

export const alt = `${site.name} privacy. ${tagline}`
export const size = cardSize
export const contentType = 'image/png'

export default function Image() {
  return socialCard({ headline: 'Privacy', tagline, footer: `${site.name} privacy` })
}
