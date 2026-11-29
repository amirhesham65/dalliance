import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CoverImage } from '@/components/CoverImage'
import { Shell } from '@/components/site/ui'
import { Download } from '@/components/site/Download'
import { eyebrow, serif, wrap } from '@/components/site/styles'
import { feedAlternate, formatDate, listPosts, loadPost } from '@/lib/blog'
import { jsonLdScript, publisher } from '@/lib/seo'
import { site } from '@/lib/site'

// Every post is built ahead of time; any other slug is a 404
export const dynamicParams = false

export async function generateStaticParams() {
  return (await listPosts()).map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: PageProps<'/blog/[slug]'>): Promise<Metadata> {
  const found = await loadPost((await params).slug)
  if (!found) return {}
  const { post } = found
  const url = `/blog/${post.slug}`
  return {
    title: post.title,
    description: post.description,
    authors: [{ name: post.author, url: site.url }],
    alternates: { canonical: url, types: feedAlternate },
    // Metadata merges shallowly, so the page restates the whole Open Graph block rather than only the url
    openGraph: {
      type: 'article',
      siteName: site.name,
      locale: 'en_US',
      title: post.title,
      description: post.description,
      url,
      publishedTime: post.date,
      modifiedTime: post.updated,
      authors: [post.author],
    },
    twitter: { card: 'summary_large_image', title: post.title, description: post.description },
    ...(post.draft && { robots: { index: false } }),
  }
}

export default async function BlogPost({ params }: PageProps<'/blog/[slug]'>) {
  const found = await loadPost((await params).slug)
  if (!found) notFound()
  const { post, Body } = found
  const url = `${site.url}/blog/${post.slug}`

  // The article for rich results, and the trail back to the blog for the breadcrumb under the link
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        '@id': `${url}#post`,
        mainEntityOfPage: url,
        url,
        headline: post.title,
        description: post.description,
        datePublished: post.date,
        dateModified: post.updated,
        // The cover when there is one; the social card is the image every post has
        image: [...(post.cover ? [`${site.url}${post.cover.light.src}`] : []), `${url}/opengraph-image`],
        author: { '@type': 'Person', name: post.author, url: site.url },
        publisher,
        isPartOf: { '@type': 'Blog', '@id': `${site.url}/blog#blog`, name: `${site.name} blog`, url: `${site.url}/blog` },
        inLanguage: 'en',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: site.name, item: `${site.url}/` },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${site.url}/blog` },
          { '@type': 'ListItem', position: 3, name: post.title, item: url },
        ],
      },
    ],
  }

  return (
    <Shell>
      {jsonLdScript(jsonLd)}
      {/* One article from the headline to the last source, so readers and crawlers take it as a whole */}
      <article>
        <header className={`${wrap} pt-16 sm:pt-28`}>
          <div className="mx-auto max-w-[760px]">
            <p className={`${eyebrow} flex flex-wrap gap-x-3`}>
              <Link href="/blog" className="transition-colors hover:text-(--s-ink)">
                Blog
              </Link>
              <span aria-hidden>·</span>
              <time dateTime={post.date}>{formatDate(post.date)}</time>
              {post.draft && <span className="text-(--s-faint)">Draft</span>}
            </p>
            <h1 className={`${serif} mt-5 text-[40px] leading-[1.08] tracking-[-0.03em] text-balance text-(--s-ink) sm:text-[58px]`}>{post.title}</h1>
            <p className="mt-6 text-[18px] leading-[1.55] text-pretty text-(--s-muted) sm:text-[20px]">{post.description}</p>
            <p className="mt-6 text-[15px] text-(--s-muted)">
              By <span className="text-(--s-ink)">{post.author}</span>
            </p>
          </div>
          {post.cover && (
            <div className="mx-auto mt-12 max-w-[1200px] sm:mt-16">
              <CoverImage cover={post.cover} />
            </div>
          )}
        </header>
        <div className={`${wrap} py-14 sm:py-20`}>
          <div className="mx-auto max-w-[680px] min-w-0 text-[17px] leading-[1.7] text-(--s-soft)">
            <Body />
            {post.samples.length > 0 && (
              <section aria-labelledby="samples" className="mt-12 border-t border-(--s-line) pt-8">
                <h2 id="samples" className="text-[18px] font-semibold text-(--s-ink)">
                  Sample files
                </h2>
                <ul className="mt-3 space-y-2">
                  {post.samples.map((sample) => (
                    <li key={sample.name}>
                      <a href={sample.href} download className="font-mono text-[15px] text-(--s-ink) underline underline-offset-4 hover:no-underline">
                        {sample.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </article>
      <section aria-labelledby="post-end" className={`${wrap} pb-20 sm:pb-32`}>
        <div className="mx-auto flex max-w-[760px] flex-col items-start gap-8 rounded-[30px] bg-(--s-tile) p-8 sm:p-12">
          <h2 id="post-end" className={`${serif} text-[32px] leading-[1.1] tracking-[-0.025em] text-balance text-(--s-ink) sm:text-[44px]`}>
            {/* One sentence per line, as the home page sets the headline */}
            {site.headline.split(/(?<=\.) /).map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </h2>
          <Download from="blog" large />
        </div>
      </section>
    </Shell>
  )
}
