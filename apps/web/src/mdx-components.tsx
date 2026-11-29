import type { MDXComponents } from 'mdx/types'
import Link from 'next/link'
import { CodeBlock } from '@/components/CodeBlock'
import { Figure } from '@/components/Figure'

// How Markdown renders in a blog post, in the site's type: Geist Serif for headings, Manrope for prose (from the
// page), JetBrains Mono for code. Spacing hangs off each element's top so a post's first element sits flush.
const heading = 'font-(family-name:--font-geist-serif) font-normal tracking-[-0.02em] text-balance text-(--s-ink)'
const components = {
  h2: (props) => <h2 className={`mt-14 scroll-mt-24 text-[30px] leading-[1.2] first:mt-0 ${heading}`} {...props} />,
  h3: (props) => <h3 className={`mt-10 scroll-mt-24 text-[23px] leading-[1.25] first:mt-0 ${heading}`} {...props} />,
  h4: (props) => <h4 className="mt-8 scroll-mt-24 font-semibold text-(--s-ink) first:mt-0" {...props} />,
  p: (props) => <p className="mt-5 text-pretty first:mt-0" {...props} />,
  strong: (props) => <strong className="font-semibold text-(--s-ink)" {...props} />,
  a: ({ href = '', ...props }) => {
    const style = 'text-(--s-ink) underline decoration-(--s-faint) underline-offset-[3px] transition-colors hover:decoration-(--s-ink)'
    // A post's sample file downloads; it isn't a page for the router to fetch
    if (href.startsWith('/samples/')) return <a href={href} download className={style} {...props} />
    return href.startsWith('/') || href.startsWith('#') ? <Link href={href} className={style} {...props} /> : <a href={href} rel="noopener" className={style} {...props} />
  },
  ul: (props) => <ul className="mt-5 list-disc space-y-2 pl-5 marker:text-(--s-faint) first:mt-0" {...props} />,
  ol: (props) => <ol className="mt-5 list-decimal space-y-2 pl-5 marker:font-mono marker:text-[13px] marker:text-(--s-faint) first:mt-0" {...props} />,
  li: (props) => <li className="scroll-mt-24 pl-1 [&>ol]:mt-2 [&>ul]:mt-2" {...props} />,
  blockquote: (props) => (
    <blockquote
      className="mt-8 border-l-2 border-(--s-ink) pl-6 font-(family-name:--font-geist-serif) text-[21px] leading-[1.45] text-(--s-ink) first:mt-0 [&>p]:mt-3 [&>p]:first:mt-0"
      {...props}
    />
  ),
  // A footnote call, [^1]. The Sources list they link to is styled in globals.css
  sup: (props) => <sup className="ml-px text-[0.72em] [&>a]:scroll-mt-24 [&>a]:px-px [&>a]:text-(--s-muted) [&>a:hover]:text-(--s-ink)" {...props} />,
  hr: () => <hr className="my-12 border-t border-(--s-line)" />,
  code: (props) => <code className="rounded-md bg-(--s-tile) px-[0.35em] py-[0.1em] font-mono text-[0.86em] text-(--s-ink)" {...props} />,
  pre: CodeBlock,
  table: (props) => (
    <div className="mt-8 overflow-x-auto first:mt-0">
      <table className="w-full border-collapse text-[15px] tabular-nums" {...props} />
    </div>
  ),
  th: (props) => <th className="border-b border-(--s-line) py-2.5 pr-4 text-left font-semibold text-(--s-ink)" {...props} />,
  td: (props) => <td className="border-b border-(--s-line) py-2.5 pr-4 align-top" {...props} />,
  // Markdown wraps an image in a paragraph, which spaces it. It has no size, so it loads as a plain image; for a screenshot, use <Figure>
  img: ({ alt = '', ...props }) => (
    <img className="block h-auto max-w-full rounded-xl ring-1 ring-(--s-line)" alt={alt} loading="lazy" decoding="async" {...props} />
  ),
  Figure,
} satisfies MDXComponents

export function useMDXComponents(): MDXComponents {
  return components
}
