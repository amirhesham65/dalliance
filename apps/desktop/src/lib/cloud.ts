import { useState } from 'react'
import type { AccountView, BillingView } from '@dalliance/shared/ipc'
import { planReady } from '@/lib/billing'
import { useNotebook } from '@/store/notebook-store'

/**
 * The privacy line under the account. It doesn't promise zero data retention while production runs without it
 * (ZERO_DATA_RETENTION=off on the cloud site). Say so again once it's on. See docs/cloud.md#zero-data-retention
 */
export const CLOUD_RETENTION = 'Your notebooks and files stay on this computer. The model sees only what the agent sends it.'

/**
 * Whether prompts can run as far as the account goes: signed in. An account not answered yet counts, so nothing
 * flashes up. The plan is the service's to check, and its refusal says what to do.
 */
export function signedIn(account: AccountView | null) {
  return account == null || account.checking || account.user != null
}

/** True when Dalliance Cloud can run prompts: signed in, on Pro or with Starter credits left. */
export function cloudReady(account: AccountView | null, billing: BillingView | null) {
  return account?.user != null && planReady(billing)
}

/** Signs in or out, and puts the answer in the store. A failure shows as the account's error. */
export function useAccountAction() {
  const [busy, setBusy] = useState(false)
  const run = async (call: () => Promise<AccountView>) => {
    setBusy(true)
    try {
      useNotebook.setState({ account: await call() })
    } catch (err) {
      const current = useNotebook.getState().account
      if (current) useNotebook.setState({ account: { ...current, error: err instanceof Error ? err.message : String(err) } })
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}
