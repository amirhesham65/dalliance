import { render, screen } from '@testing-library/react'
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
