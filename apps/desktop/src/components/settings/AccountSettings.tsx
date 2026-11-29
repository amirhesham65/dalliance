import { ArrowUpRight, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { CLOUD_RETENTION, useAccountAction } from '@/lib/cloud'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { balance, cadences, freeCreditsLeft, monthsFree, onStarter, planPerks, standing, usageLine, usedShare } from '@/lib/billing'
import { cn } from '@/lib/utils'
import type { BillingView, DallianceApi } from '@dalliance/shared/ipc'
import { actions, useNotebook } from '@/store/notebook-store'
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
 * The plan: the subscription and its credits this window, or Starter's free credits, and what's on offer: Pro
 * monthly or annual, picked with a switch. A subscriber can move between the two in place. Starter suggests
 * upgrading once a fifth or less of its credits is left.
 */
function Plan({ api }: { api: DallianceApi }) {
  const billing = useNotebook((s) => s.billing)
  const [busy, setBusy] = useState<string | null>(null)
  const [cadence, setCadence] = useState<'month' | 'year'>('month')
  const [confirming, setConfirming] = useState(false)

  const act = async (id: string, call: () => Promise<BillingView>) => {
    setBusy(id)
    try {
      useNotebook.setState({ billing: await call() })
    } finally {
      setBusy(null)
    }
  }

  if (!billing || billing.loading) return <Note>Checking your plan…</Note>
  // A Lab Pack seat is the plan while it runs: its own credits, and nothing to buy or switch
  if (billing.labPack) return <LabPack billing={billing} labPack={billing.labPack} />
  const sub = billing.subscription
  const starter = onStarter(billing) ? billing.starter : null
  const left = starter ? balance(billing) : null
  const { monthly, annual } = cadences(billing.plans)
  // The other Pro plan a subscriber can switch to in place
  const other = sub && billing.plan === 'pro' ? billing.plans.find((p) => p.key !== sub.key && (p.key === 'pro' || p.key === 'pro_annual')) : undefined
  const offer = cadence === 'year' ? (annual ?? monthly) : (monthly ?? annual)
  const free = monthsFree(monthly, annual)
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
          {other && (
            <Row
              label={`Switch to ${other.interval === 'year' ? 'annual' : 'monthly'}`}
              description={`${[other.name, other.price].filter(Boolean).join(', ')}. ${planPerks(other, monthly)} Your subscription changes in place, and Polar adjusts the charge for the time left.`}
            >
              {confirming ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" disabled={busy != null} onClick={() => setConfirming(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy != null}
                    onClick={() =>
                      void act('switch', () => api.startCheckout(other.key)).then(() => {
                        setConfirming(false)
                        actions.notify(`Switching to ${other.name}. Your plan here updates once Polar confirms it.`)
                      })
                    }
                  >
                    {busy === 'switch' && <Loader2 className="animate-spin" />}
                    Confirm switch
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="outline" disabled={busy != null} onClick={() => setConfirming(true)}>
                  Switch
                </Button>
              )}
            </Row>
          )}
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
        (!offer ? (
          !billing.error && <Note>No plans are on sale yet.</Note>
        ) : (
          <Group label={starter ? 'Upgrade' : 'Plans'}>
            {monthly && annual && (
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="flex rounded-lg bg-hover p-0.5" role="group" aria-label="Billing">
                  {(['month', 'year'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={cadence === c}
                      onClick={() => setCadence(c)}
                      className={cn('rounded-md px-3 py-1 text-xs', cadence === c ? 'bg-background text-foreground shadow-pane' : 'text-muted-foreground hover:text-foreground')}
                    >
                      {c === 'month' ? 'Monthly' : 'Annual'}
                    </button>
                  ))}
                </div>
                {free && <span className="text-xs text-go">Annual: {free} months free</span>}
              </div>
            )}
            <Row
              key={offer.key}
              label={
                <span className="flex items-baseline gap-2">
                  {offer.name}
                  {offer.price && <span className="text-[12.5px] font-normal text-muted-foreground">{offer.price}</span>}
                </span>
              }
              description={[planPerks(offer, monthly), offer.description].filter(Boolean).join(' ')}
            >
              <Button size="sm" variant={starter && !left?.low && !left?.out ? 'outline' : 'default'} disabled={busy != null} onClick={() => void act(offer.key, () => api.startCheckout(offer.key))}>
                {busy === offer.key && <Loader2 className="animate-spin" />}
                {billing.checkingOut ? 'Open checkout again' : starter ? 'Upgrade to Pro' : 'Subscribe'}
              </Button>
            </Row>
          </Group>
        ))}
      {billing.checkingOut && !sub && <Note>Finish checkout in your browser. This page updates on its own once the payment goes through.</Note>}
      {billing.error && <Note error>{billing.error}</Note>}
    </>
  )
}

/** A running Lab Pack seat: its label, this month's credits with carry-over, when they reset, and when it ends. */
function LabPack({ billing, labPack }: { billing: BillingView; labPack: NonNullable<BillingView['labPack']> }) {
  return (
    <>
      <Group label="Plan">
        <Row label={`Lab Pack: ${labPack.label}`} description={`Pro through your lab, with every model, Opus included. The seat runs until ${longDay(labPack.endsAt)}.`} />
        {billing.usage && <UsageRow usage={billing.usage} />}
      </Group>
      <Note>Your lab manages this seat, so there&apos;s nothing to buy here. For changes, ask your lab&apos;s admin or support@dalliance.io.</Note>
      {billing.error && <Note error>{billing.error}</Note>}
    </>
  )
}

const longDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })

/** A bar for how much of some credits is used, from 0 to 1. */
function Meter({ share, label }: { share: number; label: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-hover" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
      <div className={share >= 1 ? 'h-full bg-destructive' : 'h-full bg-ink'} style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }} />
    </div>
  )
}

/** Credits used this window against what it holds, carry-over included, as a meter. */
function UsageRow({ usage }: { usage: NonNullable<BillingView['usage']> }) {
  const share = usedShare(usage)
  return (
    <Row label={usage.resetsAt ? 'Credits this month' : 'Credits this period'} description={usageLine(usage)} wide>
      {share != null && <Meter share={share} label={usage.resetsAt ? 'Credits used this month' : 'Credits used this period'} />}
    </Row>
  )
}
