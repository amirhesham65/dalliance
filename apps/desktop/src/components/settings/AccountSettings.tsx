import { ArrowUpRight, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { CLOUD_RETENTION, useAccountAction } from '@/lib/cloud'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { balance, credits, freeCreditsLeft, onStarter, standing, usedShare } from '@/lib/billing'
import type { BillingView, DallianceApi } from '@dalliance/shared/ipc'
import { useNotebook } from '@/store/notebook-store'
import { Group, Note, Row, SectionHeading } from './parts'

/**
 * The Dalliance account and its plan. The session and the connection to Dalliance Cloud
 * live in the main process; this only shows who is signed in and what the plan has left.
 */
export function AccountSettings({ api }: { api: DallianceApi }) {
  const account = useNotebook((s) => s.account)
  const { busy, run } = useAccountAction()
  const [code, setCode] = useState('')

  const redeem = () => {
    const value = code
    setCode('')
    void run(() => api.redeemSignInCode(value))
  }

  const status =
    !account || account.checking ? (
      'Checking…'
    ) : account.user ? (
      <>
        Signed in as <span className="font-medium text-foreground">{account.user.name || account.user.email}</span>
        {account.user.name && ` (${account.user.email})`}.
      </>
    ) : account.waiting ? (
      "Finish in your browser, then open the link we email you. It brings you back here."
    ) : (
      'Sign in with your email, in your browser. We send you a link.'
    )

  return (
    <>
      <SectionHeading title="Account">
        Your Dalliance account runs models on your plan. {CLOUD_RETENTION}
      </SectionHeading>
      <Group label="Account">
        <Row label="Dalliance account" description={status}>
          {account && !account.checking && (
            <Button size="sm" variant={account.user ? 'outline' : 'default'} disabled={busy} onClick={() => void run(() => (account.user ? api.signOut() : api.signIn()))}>
              {busy && <Loader2 className="animate-spin" />}
              {account.user ? 'Sign out' : account.waiting ? 'Open the page again' : 'Sign in'}
            </Button>
          )}
        </Row>
        {account?.waiting && !account.user && (
          <Row label="Code from the sign-in page" htmlFor="sign-in-code" description="Only needed if the browser didn't open Dalliance." wide>
            <div className="flex gap-2">
              <Input
                id="sign-in-code"
                autoComplete="off"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && code.trim()) {
                    e.preventDefault()
                    redeem()
                  }
                }}
                placeholder="Paste the code"
                className="font-mono text-xs"
              />
              <Button size="sm" variant="secondary" disabled={busy || !code.trim()} onClick={redeem}>
                Use code
              </Button>
            </div>
          </Row>
        )}
      </Group>
      {account?.error && (
        <div className="-mt-4 mb-6">
          <Note error>{account.error}</Note>
        </div>
      )}
      {account?.user && <Plan api={api} />}
    </>
  )
}

/**
 * The plan: the subscription and its credits this period, or Starter's free credits, and what's on offer to
 * upgrade to. Starter suggests upgrading once a fifth or less of its credits is left.
 */
function Plan({ api }: { api: DallianceApi }) {
  const billing = useNotebook((s) => s.billing)
  const [busy, setBusy] = useState<string | null>(null)

  const act = async (id: string, call: () => Promise<BillingView>) => {
    setBusy(id)
    try {
      useNotebook.setState({ billing: await call() })
    } finally {
      setBusy(null)
    }
  }

  if (!billing || billing.loading) return <Note>Checking your plan…</Note>
  const sub = billing.subscription
  const starter = onStarter(billing) ? billing.starter : null
  const left = starter ? balance(billing) : null
  return (
    <>
      {sub && (
        <Group label="Plan">
          <Row label={sub.name} description={[sub.price, standing(sub)].filter(Boolean).join(' · ')}>
            <Button size="sm" variant="outline" disabled={busy != null} onClick={() => void act('portal', () => api.openBillingPortal())}>
              {busy === 'portal' ? <Loader2 className="animate-spin" /> : <ArrowUpRight />}
              Manage billing
            </Button>
          </Row>
          {billing.plan === 'pro' && billing.usage && <UsageRow usage={billing.usage} />}
        </Group>
      )}
      {starter && (
        <Group label={sub ? 'Free credits' : 'Plan'}>
          <Row
            label="Starter"
            description={
              starter.state === 'available'
                ? `${Math.round(starter.credits)} free credits to try Dalliance, no card needed. They're added when you run your first prompt.`
                : left?.out
                  ? `You've used your ${Math.round(left.total)} free credits. Upgrade to Pro to keep running prompts.`
                  : `${left ? freeCreditsLeft(left.left, left.total) : 'Free credits'}. They don't renew.`
            }
            wide
          >
            {left && starter.state === 'granted' && <Meter share={Math.min(1, 1 - left.left / left.total)} label="Free credits used" />}
          </Row>
        </Group>
      )}
      {!sub &&
        (billing.plans.length === 0 ? (
          !billing.error && <Note>No plans are on sale yet.</Note>
        ) : (
          <Group label={starter ? 'Upgrade' : 'Plans'}>
            {billing.plans.map((plan) => (
              <Row
                key={plan.key}
                label={
                  <span className="flex items-baseline gap-2">
                    {plan.name}
                    {plan.price && <span className="text-[12.5px] font-normal text-muted-foreground">{plan.price}</span>}
                  </span>
                }
                description={[plan.credits ? `Includes ${credits(plan.credits)} each month, and every model.` : null, plan.description].filter(Boolean).join(' ')}
              >
                <Button size="sm" variant={starter && !left?.low && !left?.out ? 'outline' : 'default'} disabled={busy != null} onClick={() => void act(plan.key, () => api.startCheckout(plan.key))}>
                  {busy === plan.key && <Loader2 className="animate-spin" />}
                  {billing.checkingOut ? 'Open checkout again' : starter ? `Upgrade to ${plan.name}` : 'Subscribe'}
                </Button>
              </Row>
            ))}
          </Group>
        ))}
      {billing.checkingOut && !sub && <Note>Finish checkout in your browser. This page updates on its own once the payment goes through.</Note>}
      {billing.error && <Note error>{billing.error}</Note>}
    </>
  )
}

/** A bar for how much of some credits is used, from 0 to 1. */
function Meter({ share, label }: { share: number; label: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-hover" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
      <div className={share >= 1 ? 'h-full bg-destructive' : 'h-full bg-ink'} style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }} />
    </div>
  )
}

/** Credits used this period against what the plan includes, as a meter. */
function UsageRow({ usage }: { usage: NonNullable<BillingView['usage']> }) {
  const share = usedShare(usage)
  return (
    <Row
      label="Credits this period"
      description={
        usage.planCredits
          ? `${credits(usage.spentCredits).replace(/ credits?$/, '')} of ${credits(usage.planCredits)} used. They renew with the plan.`
          : `${credits(usage.spentCredits)} used.`
      }
      wide
    >
      {share != null && <Meter share={share} label="Credits used this period" />}
    </Row>
  )
}
