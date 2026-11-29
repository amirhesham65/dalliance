import { DEFAULT_MODEL, type EffectivePlan } from '@dalliance/shared/cloud'
import type { Catalog, Price } from './zdr'

// Which models each plan runs. Pro runs every model the proxy offers. Starter runs a model whose base input and
// output prices per token are both at or below the app's default model's, so new models sort themselves by price,
// and always the default itself. A model without a price, or any model while the default has none, is Pro only.
// See docs/billing.md#models-on-each-plan

/** Whether Starter may run a model, by the gateway's prices. Fails closed: no price, no Starter. */
export function starterAllows(id: string, prices: ReadonlyMap<string, Price>): boolean {
  if (id === DEFAULT_MODEL) return true
  const reference = prices.get(DEFAULT_MODEL)
  const price = prices.get(id)
  if (!reference || !price) return false
  return price.input <= reference.input && price.output <= reference.output
}

/** Whether a plan may run a model. The model must also be offered, which the proxy checks first. */
export function planAllows(plan: EffectivePlan, id: string, prices: ReadonlyMap<string, Price>): boolean {
  return plan === 'pro' || starterAllows(id, prices)
}

/** The offered models a plan can't run, for the app's model picker. */
export function lockedModels(plan: EffectivePlan, catalog: Catalog): string[] {
  if (plan === 'pro') return []
  return [...catalog.ids].filter((id) => !starterAllows(id, catalog.prices)).sort()
}

export const PRO_ONLY = 'This model is on Dalliance Pro. Upgrade in Settings > Plan, or choose another model in the model picker.'
