import type { Metadata } from 'next'
import Link from 'next/link'
import { CoverImage } from '@/components/CoverImage'
import { PageHeader, Shell } from '@/components/site/ui'
import { serif, wrap } from '@/components/site/styles'
import { blogDescription as description, feedAlternate, formatDate, listPosts } from '@/lib/blog'
import { jsonLdScript, publisher } from '@/lib/seo'
import { site } from '@/lib/site'

// Search results show the title alone, so it says what the site is, not just "Blog"
const title = `Blog · ${site.name}, AI data analysis for researchers`

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/blog', types: feedAlternate },
  // Metadata merges shallowly, so the page restates the whole Open Graph block rather than only the url
  openGraph: { type: 'website', siteName: site.name, locale: 'en_US', title, description, url: '/blog' },
  twitter: { card: 'summary_large_image', title, description },
}

export default async function Blog() {
  const posts = await listPosts()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${site.url}/blog#blog`,
    url: `${site.url}/blog`,
    name: `${site.name} blog`,
    description,
    inLanguage: 'en',
    publisher,
    blogPost: posts
      .filter((p) => !p.draft)
      .map((p) => ({
        '@type': 'BlogPosting',
        '@id': `${site.url}/blog/${p.slug}#post`,
        url: `${site.url}/blog/${p.slug}`,
        headline: p.title,
        description: p.description,
        datePublished: p.date,
        dateModified: p.updated,
        author: { '@type': 'Person', name: p.author },
      })),
  }
  return (
    <Shell>
      {jsonLdScript(jsonLd)}
      <PageHeader
        eyebrow={
          <a href="/blog/rss.xml" className="transition-colors hover:text-(--s-ink)">
            RSS feed
          </a>
        }
        title="Blog"
      >
        {description}
      </PageHeader>
      <div className={`${wrap} pb-20 sm:pb-36`}>
        {posts.length === 0 ? (
          <p className="border-t border-(--s-line) py-10 text-[17px] text-(--s-muted)">Nothing here yet.</p>
        ) : (
          <ol className="border-b border-(--s-line)">
            {posts.map((p) => (
              <li key={p.slug} className="border-t border-(--s-line)">
                <Link href={`/blog/${p.slug}`} className="group grid gap-6 py-10 sm:grid-cols-[1fr_1.4fr] sm:gap-12 sm:py-14">
                  <div className="aspect-[16/10] overflow-hidden rounded-[15px] bg-(--s-tile)">
                    {p.cover && (
                      <CoverImage
                        cover={p.cover}
                        sizes="(min-width: 600px) 40vw, 92vw"
                        eager={false}
                        className="block size-full object-cover transition-transform duration-500 group-hover:scale-[1.02] [&_img]:size-full [&_img]:object-cover"
                      />
                    )}
                  </div>
                  <div className="self-center">
                    <p className="flex gap-3 text-[13px] font-medium text-(--s-muted)">
                      <time dateTime={p.date}>{formatDate(p.date)}</time>
                      {p.draft && <span className="rounded-full bg-(--s-tile) px-2.5 py-0.5">Draft</span>}
                    </p>
                    <h2 className={`${serif} mt-3 text-[28px] leading-[1.2] tracking-[-0.015em] text-balance text-(--s-ink) sm:text-[36px]`}>{p.title}</h2>
                    <p className="mt-3 max-w-[56ch] text-[16px] leading-[1.6] text-pretty text-(--s-muted)">{p.description}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Shell>
  )
}
