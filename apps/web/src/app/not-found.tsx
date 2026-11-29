import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Shell } from '@/components/site/ui'
import { pill, wrap } from '@/components/site/styles'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }

export default function NotFound() {
  return (
    <Shell>
      <PageHeader eyebrow={<span className="font-mono tracking-normal normal-case">[404]</span>} title="This cell has no output.">
        This page doesn&apos;t exist.
      </PageHeader>
      <div className={`${wrap} pb-28 sm:pb-40`}>
        <Link className={`${pill} h-[46px] px-6 text-[16px]`} href="/">
          Back to the home page
        </Link>
      </div>
    </Shell>
  )
}
