import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AccountView, BillingView, PythonState } from '@dalliance/shared/ipc'
import { setApi, useNotebook } from '@/store/notebook-store'
import { SIGNED_IN, SIGNED_OUT, fakeApi, fakeSettings, onStarter, result } from '@/test/fake-api'
import { Onboarding } from './Onboarding'

const PYTHON: PythonState = { python: '/usr/bin/python3', version: '3.12.0', source: 'system', managedEnvExists: false, missingPackages: [] }

function start(account: AccountView, billing: BillingView | null, step = 3) {
  setApi(fakeApi(() => result()).api)
  useNotebook.setState({ settings: fakeSettings(), python: PYTHON, account, billing })
  render(<Onboarding initialStep={step} onClose={() => {}} />)
}

beforeEach(() => useNotebook.setState({ billing: null }))

describe('the first-run setup', () => {
  it("counts Starter credits as a plan, so nothing's missing", () => {
    start(SIGNED_IN, onStarter(20))
    expect(screen.getByRole('heading', { name: 'You’re set' })).toBeInTheDocument()
  })

  it('asks for a plan once the free credits are gone', () => {
    start(SIGNED_IN, onStarter(100))
    expect(screen.getByText(/Add a Dalliance plan in Settings/)).toBeInTheDocument()
  })

  it('asks for an account when signed out', () => {
    start(SIGNED_OUT, null)
    expect(screen.getByText(/Add a Dalliance account in Settings/)).toBeInTheDocument()
  })

  it('says new accounts start with free credits on the Account step', () => {
    start(SIGNED_OUT, null, 1)
    expect(screen.getByText(/New accounts start with free credits, no card needed\./)).toBeInTheDocument()
  })
})
