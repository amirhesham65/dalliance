// Checks the built pages' canonical links: each prerendered page names its own clean absolute URL, with no query,
// and the 404 names none. Run after `next build`: `pnpm --filter @dalliance/web check:canonicals`.
// Pages are static, so a request's ?ref= or utm_* can never reach their HTML; this guards the paths themselves,
// like a layout default leaking onto another route. See docs/website.md#canonical-urls
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const root = join(process.cwd(), '.next/server/app')
const origin = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://dalliance.io').replace(/\/$/, '')

async function pages(dir) {
  const found = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...(await pages(full)))
    else if (entry.name.endsWith('.html') && !entry.name.startsWith('_global-error')) found.push(full)
  }
  return found
}

const problems = []
let checked = 0
for (const file of await pages(root)) {
  // URL paths use forward slashes, Windows paths don't
  const name = relative(root, file).split(sep).join('/').replace(/\.html$/, '')
  const html = await readFile(file, 'utf8')
  const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1])
  checked += 1
  if (name === '_not-found') {
    if (canonicals.length) problems.push(`404 has a canonical, ${canonicals[0]}`)
    continue
  }
  const want = name === 'index' ? origin : `${origin}/${name}`
  if (canonicals.length !== 1) problems.push(`/${name}: ${canonicals.length} canonical links`)
  else if (canonicals[0] !== want) problems.push(`/${name}: canonical ${canonicals[0]}, expected ${want}`)
  else if (/[?#]/.test(canonicals[0])) problems.push(`/${name}: canonical has a query or fragment`)
}

if (!checked) problems.push('No built pages found. Run next build first.')
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`Canonical links fine on ${checked} pages.`)
