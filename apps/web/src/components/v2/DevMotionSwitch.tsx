'use client'

import { useEffect, useSyncExternalStore } from 'react'

const MODES = ['parallax', 'converge'] as const
type Mode = (typeof MODES)[number]
const KEY = 'v2-statement-motion'
const EVENT = 'v2-statement-motion'

function read(): Mode {
  try {
    return localStorage.getItem(KEY) === 'converge' ? 'converge' : 'parallax'
  } catch {
    return 'parallax'
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function choose(mode: Mode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {}
  window.dispatchEvent(new Event(EVENT))
}

/**
 * A development-only switch for the statement's card motion, so both can be tried on the real page. It sets
 * data-motion on the section and remembers the pick in this browser. page.tsx only renders it in development.
 */
export function DevMotionSwitch() {
  const mode = useSyncExternalStore(subscribe, read, () => 'parallax' as Mode)

  useEffect(() => {
    const section = document.querySelector<HTMLElement>('[data-statement]')
    if (section) section.dataset.motion = mode
  }, [mode])

  return (
    <div className="fixed right-4 bottom-4 z-50 flex items-center gap-1 rounded-full bg-(--v-btn) p-1 text-[12px] font-medium text-(--v-btn-fg) shadow-(--v-card-shadow)">
      <span className="px-2 opacity-60">Statement</span>
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => choose(m)}
          className={`rounded-full px-3 py-1 capitalize transition-colors ${mode === m ? 'bg-(--v-btn-fg) text-(--v-btn)' : 'hover:bg-(--v-btn-hover)'}`}
        >
          {m}
        </button>
      ))}
    </div>
  )
}
