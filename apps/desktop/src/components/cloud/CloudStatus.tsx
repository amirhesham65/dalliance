import { Check, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { balance, credits, freeCreditsLeft, onStarter } from '@/lib/billing'
import { cloudReady, useAccountAction } from '@/lib/cloud'
import { cn } from '@/lib/utils'
import type { DallianceApi } from '@dalliance/shared/ipc'
import { actions, useNotebook } from '@/store/notebook-store'

/**
 * Where Dalliance Cloud stands, in one line, with the next thing to do: sign in, pick a plan, upgrade when the free
 * credits run low, or nothing. Model settings and the first-run setup show it. Settings > Account has the rest.
 */
export function CloudStatus({ api }: { api: DallianceApi }) {
  const account = useNotebook((s) => s.account)
  const billing = useNotebook((s) => s.billing)
  const { busy, run } = useAccountAction()
  const ready = cloudReady(account, billing)
  const user = account?.user
  const sub = billing?.subscription
  const left = balance(billing)
  const plan = () => actions.openSettings('account')

  let text: string
  let action: { label: string; onClick: () => void; primary?: boolean } | null = null
  if (!account || account.checking) text = 'Checking your account…'
  else if (!user) {
    text = account.waiting ? "Finish in your browser, then open the link we email you. It brings you back here." : 'Sign in with your email to run prompts on your Dalliance plan.'
    action = { label: account.waiting ? 'Open the page again' : 'Sign in', onClick: () => void run(() => api.signIn()) }
  } else if (billing?.loading) text = `Signed in as ${user.email}. Checking your plan…`
  else if (billing?.labPack) {
    const remaining = left ? `${credits(left.left)} left this month` : null
    text = [`Lab Pack: ${billing.labPack.label}`, remaining, user.email].filter(Boolean).join(' · ')
    action = { label: 'Plan', onClick: plan }
  }
  else if (billing?.plan === 'starter' && onStarter(billing)) {
    const starter = billing.starter!
    if (starter.state === 'available') text = `Starter · ${credits(starter.credits).replace(/credits?$/, 'free credits')} to start · ${user.email}`
    else if (left?.out) text = `You've used your ${Math.round(left.total)} free credits. Upgrade to Pro to keep running prompts.`
    else text = ['Starter', left && freeCreditsLeft(left.left, left.total), user.email].filter(Boolean).join(' · ')
    action = left?.low || left?.out ? { label: 'Upgrade to Pro', onClick: plan, primary: true } : { label: 'Plan', onClick: plan }
  } else if (!sub) {
    text = `Signed in as ${user.email}. Choose a plan to run prompts.`
    action = { label: 'See plans', onClick: plan }
  } else {
    const remaining = left && billing?.plan === 'pro' ? `${credits(left.left)} left this ${billing.usage?.resetsAt ? 'month' : 'period'}` : null
    text = [`${sub.name} plan`, remaining, user.email].filter(Boolean).join(' · ')
    action = { label: 'Manage', onClick: plan }
  }

  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-raised px-3.5 py-3 text-[13px]" role="status">
      {ready ? (
        <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-go text-background">
          <Check className="size-2.5" strokeWidth={3.5} />
        </span>
      ) : (
        <span className={cn('size-2 shrink-0 rounded-full', account?.checking || billing?.loading ? 'bg-faint pulse' : 'bg-warn')} />
      )}
      <span className="flex-1">
        {text}
        {account?.error && <span className="block text-xs text-destructive">{account.error}</span>}
      </span>
      {action && (
        <Button size="sm" variant={ready && !action.primary ? 'outline' : 'default'} disabled={busy} onClick={action.onClick}>
          {busy && <Loader2 className="animate-spin" />}
          {action.label}
        </Button>
      )}
    </div>
  )
}
