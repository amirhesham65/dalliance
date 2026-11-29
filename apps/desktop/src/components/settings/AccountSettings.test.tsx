import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import type { BillingView } from '@dalliance/shared/ipc'
import { CloudStatus } from '@/components/cloud/CloudStatus'
import { useNotebook } from '@/store/notebook-store'
import { ON_PLAN, SIGNED_IN, fakeApi, onStarter, result } from '@/test/fake-api'
import { AccountSettings } from './AccountSettings'

const api = () => fakeApi(() => result()).api
const show = (billing: BillingView) => useNotebook.setState({ account: SIGNED_IN, billing })

beforeEach(() => show(ON_PLAN))

describe('Settings > Plan', () => {
  it('shows Starter with what is left, and an Upgrade to Pro button', () => {
    show(onStarter(40))
    render(<AccountSettings api={api()} />)
    expect(screen.getByText('Starter')).toBeInTheDocument()
    expect(screen.getByText("60 of 100 free credits left. They don't renew.")).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Free credits used' })).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByRole('button', { name: 'Upgrade to Pro' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Manage billing' })).toBeNull()
  })

  it('says when the free credits are used up', () => {
    show(onStarter(100))
    render(<AccountSettings api={api()} />)
    expect(screen.getByText("You've used your 100 free credits. Upgrade to Pro to keep running prompts.")).toBeInTheDocument()
  })

  it('shows free credits still to claim before the first prompt', () => {
    show({ ...onStarter(), starter: { state: 'available', credits: 100, spentCredits: 0 } })
    render(<AccountSettings api={api()} />)
    expect(screen.getByText(/^100 free credits to try Dalliance, no card needed/)).toBeInTheDocument()
  })

  it('shows Pro as before, without Starter', () => {
    render(<AccountSettings api={api()} />)
    expect(screen.getByRole('button', { name: 'Manage billing' })).toBeInTheDocument()
    expect(screen.getByText('120 of 2,000 credits used. They renew with the plan.')).toBeInTheDocument()
    expect(screen.queryByText('Starter')).toBeNull()
  })
})

describe('the status line', () => {
  it('shows the Starter balance, and only pushes the upgrade once credits run low', () => {
    show(onStarter(30))
    const { unmount } = render(<CloudStatus api={api()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Starter · 70 of 100 free credits left · ada@example.com')
    expect(screen.getByRole('button', { name: 'Plan' })).toBeInTheDocument()
    unmount()
    show(onStarter(85))
    render(<CloudStatus api={api()} />)
    expect(screen.getByRole('status')).toHaveTextContent('15 of 100 free credits left')
    expect(screen.getByRole('button', { name: 'Upgrade to Pro' })).toBeInTheDocument()
  })

  it('offers the upgrade when the free credits are gone', () => {
    show(onStarter(100))
    render(<CloudStatus api={api()} />)
    expect(screen.getByRole('status')).toHaveTextContent("You've used your 100 free credits. Upgrade to Pro to keep running prompts.")
    expect(screen.getByRole('button', { name: 'Upgrade to Pro' })).toBeInTheDocument()
  })
})

describe('Pro monthly and annual', () => {
  it('offers monthly first, and annual with its savings behind the switch', async () => {
    const user = userEvent.setup()
    show({ ...ON_PLAN, plan: 'starter', subscription: null, usage: { spentCredits: 0, planCredits: 100 }, starter: { state: 'granted', credits: 100, spentCredits: 0 } })
    const fake = fakeApi(() => result())
    const asked: string[] = []
    fake.api.startCheckout = async (plan) => (asked.push(plan), ON_PLAN)
    render(<AccountSettings api={fake.api} />)
    expect(screen.getByText('$19.99 / month')).toBeInTheDocument()
    expect(screen.getByText('Annual: 2 months free')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Annual' }))
    expect(screen.getByText('$199 / year')).toBeInTheDocument()
    expect(screen.getByText(/One invoice a year, as a PDF\. Unused credits roll over to the next month, up to 2,000 credits in a month\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Upgrade to Pro' }))
    expect(asked).toEqual(['pro_annual'])
  })

  it("shows an annual subscriber this month's credits with the carry-over, and when they reset", () => {
    show({
      ...ON_PLAN,
      subscription: { ...ON_PLAN.subscription!, key: 'pro_annual', name: 'Pro Annual', price: '$199 / year' },
      usage: { spentCredits: 250, planCredits: 1000, carryCredits: 600, resetsAt: '2026-12-15T12:00:00Z' },
    })
    render(<AccountSettings api={api()} />)
    expect(screen.getByText('250 of 1,600 credits used this month, 600 credits of them carried over from last month. They reset on December 15.')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Credits used this month' })).toHaveAttribute('aria-valuenow', '16')
    expect(screen.getByText('Switch to monthly')).toBeInTheDocument()
  })

  it('switches a monthly subscriber to annual in place, only after a confirm', async () => {
    const user = userEvent.setup()
    const fake = fakeApi(() => result())
    const asked: string[] = []
    fake.api.startCheckout = async (plan) => (asked.push(plan), ON_PLAN)
    render(<AccountSettings api={fake.api} />)
    await user.click(screen.getByRole('button', { name: 'Switch' }))
    expect(asked).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Confirm switch' }))
    expect(asked).toEqual(['pro_annual'])
  })
})

describe('a Lab Pack seat', () => {
  const seat: BillingView = {
    ...ON_PLAN,
    plan: 'pro',
    subscription: null,
    usage: { spentCredits: 300, planCredits: 1000, carryCredits: 500, resetsAt: '2026-12-15T12:00:00Z' },
    starter: { state: 'granted', credits: 100, spentCredits: 40 },
    labPack: { label: 'Lovelace Lab', startsAt: '2026-11-15T12:00:00Z', endsAt: '2027-11-15T12:00:00Z', rolloverCap: 2000 },
  }

  it("shows the seat, this month's credits with carry-over, the reset and the end, and nothing to buy", () => {
    show(seat)
    render(<AccountSettings api={api()} />)
    expect(screen.getByText('Lab Pack: Lovelace Lab')).toBeInTheDocument()
    expect(screen.getByText(/The seat runs until November 15, 2027\./)).toBeInTheDocument()
    expect(screen.getByText('300 of 1,500 credits used this month, 500 credits of them carried over from last month. They reset on December 15.')).toBeInTheDocument()
    for (const name of [/Upgrade/, /Subscribe/, /^Switch$/, /Manage billing/]) expect(screen.queryByRole('button', { name })).toBeNull()
    expect(screen.queryByText('Starter')).toBeNull()
  })

  it('shows in the status line', () => {
    show(seat)
    render(<CloudStatus api={api()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Lab Pack: Lovelace Lab · 1,200 credits left this month · ada@example.com')
  })
})
