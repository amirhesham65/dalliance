import { describe, expect, it } from 'vitest'
import { lockedModels, planAllows, starterAllows } from './plans'

const M = 1e-6
/** Base prices per million tokens, as on the gateway in November 2026. */
const PRICES = new Map([
  ['anthropic/claude-sonnet-5.5', { input: 2 * M, output: 10 * M }],
  ['anthropic/claude-haiku-5.5', { input: 0.1 * M, output: 0.5 * M }],
  ['google/gemini-3.5-flash', { input: 1.5 * M, output: 9 * M }],
  ['openai/gpt-6-sol', { input: 2 * M, output: 10 * M }],
  ['anthropic/claude-opus-5.5', { input: 4 * M, output: 20 * M }],
  ['openai/gpt-5.2', { input: 1.75 * M, output: 14 * M }],
  ['anthropic/claude-sonnet-4.6', { input: 3 * M, output: 15 * M }],
])

describe('the Starter model rule', () => {
  it('allows models priced at or below the default, both ways', () => {
    for (const id of ['anthropic/claude-sonnet-5.5', 'anthropic/claude-haiku-5.5', 'google/gemini-3.5-flash', 'openai/gpt-6-sol']) expect(starterAllows(id, PRICES)).toBe(true)
  })

  it('keeps Opus-class models, and any model dearer on input or output, for Pro', () => {
    expect(starterAllows('anthropic/claude-opus-5.5', PRICES)).toBe(false)
    expect(starterAllows('anthropic/claude-sonnet-4.6', PRICES)).toBe(false)
    // Cheaper input doesn't make up for dearer output
    expect(starterAllows('openai/gpt-5.2', PRICES)).toBe(false)
  })

  it('fails closed without a price, and always allows the default model', () => {
    expect(starterAllows('someone/new-model', PRICES)).toBe(false)
    const noReference = new Map([...PRICES].filter(([id]) => id !== 'anthropic/claude-sonnet-5.5'))
    expect(starterAllows('anthropic/claude-haiku-5.5', noReference)).toBe(false)
    expect(starterAllows('anthropic/claude-sonnet-5.5', noReference)).toBe(true)
    expect(starterAllows('anthropic/claude-sonnet-5.5', new Map())).toBe(true)
  })

  it('lets Pro run everything', () => {
    expect(planAllows('pro', 'anthropic/claude-opus-5.5', PRICES)).toBe(true)
    expect(planAllows('pro', 'someone/new-model', new Map())).toBe(true)
    expect(planAllows('starter', 'anthropic/claude-opus-5.5', PRICES)).toBe(false)
  })

  it('lists the locked models for Starter, and none for Pro', () => {
    const catalog = { ids: new Set([...PRICES.keys(), 'someone/new-model']), prices: PRICES }
    expect(lockedModels('starter', catalog)).toEqual(['anthropic/claude-opus-5.5', 'anthropic/claude-sonnet-4.6', 'openai/gpt-5.2', 'someone/new-model'])
    expect(lockedModels('pro', catalog)).toEqual([])
  })
})
