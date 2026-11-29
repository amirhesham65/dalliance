import { access, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { MDXContent } from 'mdx/types'
import type { StaticImageData } from 'next/image'
import { site } from './site'

/** What a post's frontmatter says about it, checked when the site builds. */
export type Post = {
  slug: string
  title: string
  description: string
  /** `YYYY-MM-DD`, the day it was published */
  date: string
  /** `YYYY-MM-DD`, the day it last changed in a way worth telling search engines. Defaults to `date` */
  updated: string
  author: string
  /** Shown by `next dev`, left out of production builds, the sitemap and the feed */
  draft: boolean
  cover: Cover | null
  /** Files readers can download to follow along, from `samples:` in the frontmatter. See `sampleHref()` */
  samples: Sample[]
}

/** A downloadable sample file, served from `public/samples/<slug>/<name>` as an attachment. */
export type Sample = { name: string; href: string }

/** Sample files are CSV data or a notebook. next.config.ts sets each type's headers */
const SAMPLE = /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*\.(?:csv|ipynb)$/

/** Where a post's sample file is served. */
export const sampleHref = (slug: string, name: string) => `/samples/${slug}/${name}`

/** The image across the top of a post, from `export const cover` in its file. `dark` shows on a dark page. */
export type Cover = { light: StaticImageData; dark?: StaticImageData; alt: string }

const dir = join(process.cwd(), 'src/content/blog')
// Slugs become URLs and an import path, so they stay plain
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const showDrafts = process.env.NODE_ENV !== 'production'

/** A post's frontmatter and body, or null if there's no such post or it's a draft in production. */
export async function loadPost(slug: string): Promise<{ post: Post; Body: MDXContent } | null> {
  if (!SLUG.test(slug)) return null
  // Checked first, so a post that fails to compile fails the build instead of quietly disappearing
  const exists = await access(join(dir, `${slug}.mdx`)).then(() => true, () => false)
  if (!exists) return null
  const mod: { default: MDXContent; frontmatter?: unknown; cover?: unknown } = await import(`@/content/blog/${slug}.mdx`)
  const post = { ...readFrontmatter(slug, mod.frontmatter), cover: readCover(slug, mod.cover) }
  // A missing sample fails the build rather than publishing a broken download link
  for (const sample of post.samples) {
    const there = await access(join(process.cwd(), 'public', sample.href)).then(() => true, () => false)
    if (!there) throw new Error(`Blog post ${slug}.mdx lists ${sample.name} in samples, but public${sample.href} doesn't exist`)
  }
  if (post.draft && !showDrafts) return null
  return { post, Body: mod.default }
}

/** Every published post, newest first. Drafts too under `next dev`. */
export async function listPosts(): Promise<Post[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.mdx'))
  const posts = await Promise.all(
    files.map(async (f) => {
      const slug = f.slice(0, -'.mdx'.length)
      if (!SLUG.test(slug)) throw new Error(`Blog post ${f}: name it in lowercase words joined by hyphens, like first-post.mdx`)
      return (await loadPost(slug))?.post
    }),
  )
  return posts.filter((p) => p !== undefined).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

/** Fails the build with the file's name rather than rendering a post with a missing title or date. */
function readFrontmatter(slug: string, fm: unknown): Omit<Post, 'cover'> {
  const where = `Blog post ${slug}.mdx`
  if (!fm || typeof fm !== 'object') throw new Error(`${where} has no frontmatter. Start it with title, description and date between --- lines`)
  const { title, description, date, updated, author, draft, samples } = fm as Record<string, unknown>
  if (typeof title !== 'string' || !title.trim()) throw new Error(`${where} needs a title`)
  if (typeof description !== 'string' || !description.trim()) throw new Error(`${where} needs a description`)
  const day = readDay(date)
  if (!day) throw new Error(`${where} needs a date, as YYYY-MM-DD`)
  const changed = updated === undefined ? day : readDay(updated)
  if (!changed || changed < day) throw new Error(`${where}: updated must be a YYYY-MM-DD on or after date`)
  if (author !== undefined && typeof author !== 'string') throw new Error(`${where}: author must be text`)
  if (draft !== undefined && typeof draft !== 'boolean') throw new Error(`${where}: draft must be true or false`)
  if (samples !== undefined && (!Array.isArray(samples) || !samples.every((s) => typeof s === 'string' && SAMPLE.test(s))))
    throw new Error(`${where}: samples must be a list of .csv or .ipynb file names in lowercase, like [trial.csv, survival.ipynb]`)
  return {
    slug,
    title: title.trim(),
    description: description.trim(),
    date: day,
    updated: changed,
    author: author?.trim() || site.author,
    draft: draft ?? false,
    samples: ((samples as string[] | undefined) ?? []).map((name) => ({ name, href: sampleHref(slug, name) })),
  }
}

function readDay(value: unknown): string | null {
  // YAML reads an unquoted 2026-10-04 as a Date, so take either
  const day = value instanceof Date ? value.toISOString().slice(0, 10) : value
  return typeof day === 'string' && DATE.test(day) && !Number.isNaN(Date.parse(day)) ? day : null
}

/** What the blog is, for the index page and the feed */
export const blogDescription = `Notes from ${site.name} on reproducible research and AI data analysis: how the app works, why it works that way, and what changed in each release.`

/**
 * The feed, for `alternates.types` so readers and crawlers find it from any page. Metadata merges shallowly,
 * so every page that sets its own `alternates` spreads this in again.
 */
export const feedAlternate = { 'application/rss+xml': [{ url: '/blog/rss.xml', title: `${site.name} blog` }] }

function readCover(slug: string, cover: unknown): Cover | null {
  if (cover === undefined) return null
  const { light, dark, alt } = (cover ?? {}) as Record<string, unknown>
  const isImage = (v: unknown) => typeof v === 'object' && v !== null && 'src' in v && 'width' in v
  if (!isImage(light) || (dark !== undefined && !isImage(dark)) || typeof alt !== 'string' || !alt.trim())
    throw new Error(`Blog post ${slug}.mdx: cover needs imported images, as { light, dark, alt }, with alt text`)
  return { light: light as StaticImageData, dark: dark as StaticImageData | undefined, alt }
}

const longDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** `2026-10-04` as `4 October 2026`, the way the privacy page writes dates */
export function formatDate(day: string) {
  return longDate.format(new Date(`${day}T00:00:00Z`))
}
