'use client'

import { useSyncExternalStore } from 'react'
import { pill } from './styles'

type Os = 'mac' | 'windows'

/** The visitor's system, from the browser. Anything that isn't Windows gets the Mac button, which is also the server's */
function detect(): Os {
  const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.userAgent
  return /Windows/i.test(platform) ? 'windows' : 'mac'
}
const never = () => () => {}

function AppleLogo() {
  return (
    // Sized to the cap height, and nudged up a hair so the leaf does not sit low against the label
    <svg className="-mt-[0.12em] mr-[0.45em] size-[0.9em] shrink-0 fill-current" viewBox="0 0 814 1000" aria-hidden>
      <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
    </svg>
  )
}

function WindowsLogo() {
  return (
    <svg className="-mt-[0.08em] mr-[0.5em] size-[0.82em] shrink-0 fill-current" viewBox="0 0 16 16" aria-hidden>
      <path d="M0 2.2 6.5 1.3v6.3H0zM7.3 1.2 16 0v7.6H7.3zM0 8.4h6.5v6.3L0 13.8zM7.3 8.4H16V16l-8.7-1.2z" />
    </svg>
  )
}

/**
 * The download button. It names the visitor's system, Mac or Windows, and `/download` serves the matching installer.
 * The server renders the Mac button; on Windows it switches as the page hydrates. `from` tells the download log
 * which button was pressed. See docs/website.md
 */
export function Download({ from, large = false }: { from: string; large?: boolean }) {
  const os = useSyncExternalStore(never, detect, (): Os => 'mac')
  return (
    <a className={`${pill} ${large ? 'h-[46px] px-6 text-[16px]' : 'h-9 px-4 text-[14px]'}`} href={`/download?from=${from}&os=${os}`}>
      {os === 'windows' ? <WindowsLogo /> : <AppleLogo />}
      {os === 'windows' ? 'Download for Windows' : 'Download for Mac'}
    </a>
  )
}
