// Every model call on Dalliance Cloud runs with zero data retention. The proxy sets the gateway's flag on each call,
// whatever the app sent, and only offers models with at least one zero-data-retention provider. They must also
// read images, since the agent looks at the charts it draws. See docs/billing.md

/** The gateway's public model list. It says per model whether all, some or none of its providers qualify, and what it reads. */
const MODELS_URL = 'https://ai-gateway.vercel.sh/v1/models'
const TTL_MS = 10 * 60_000

/** A model's base price per token, in dollars, from the gateway's list. */
export type Price = { input: number; output: number }

/** What the proxy knows about the models it offers: their ids, and their prices where the gateway gives them. */
export type Catalog = { ids: ReadonlySet<string>; prices: ReadonlyMap<string, Price> }

let cached: { at: number; catalog: Catalog } | null = null

/** A per-token price as the gateway writes it, a decimal string. Null when it's missing or not a price. */
function perToken(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() ? Number(value) : typeof value === 'number' ? value : NaN
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** The base input and output price of a model in the list, or null when either is missing. */
export function priceOf(model: { pricing?: unknown }): Price | null {
  const pricing = model.pricing as { input?: unknown; output?: unknown } | null | undefined
  const input = perToken(pricing?.input)
  const output = perToken(pricing?.output)
  return input == null || output == null ? null : { input, output }
}

/** Whether a model in the gateway's list reads images: `image` among its input modalities, or the `vision` tag. */
function readsImages(model: { modalities?: unknown; tags?: unknown }): boolean {
  const input = (model.modalities as { input?: unknown } | null | undefined)?.input
  return (Array.isArray(input) && input.includes('image')) || (Array.isArray(model.tags) && model.tags.includes('vision'))
}

/**
 * The models Dalliance Cloud offers: ones with a zero-data-retention provider, `zdr` of `all` or `some`, that read
 * images, with their prices. The flag routes a `some` model to its qualifying providers only. Refreshed every ten
 * minutes; a failed refresh keeps the last list, since the flag still holds either way. Null when the list has
 * never loaded.
 */
export async function modelCatalog(now = Date.now()): Promise<Catalog | null> {
  if (cached && now - cached.at < TTL_MS) return cached.catalog
  const res = await fetch(MODELS_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
  const body = res?.ok ? ((await res.json().catch(() => null)) as { data?: unknown } | null) : null
  if (!Array.isArray(body?.data)) return cached?.catalog ?? null
  const ids = new Set<string>()
  const prices = new Map<string, Price>()
  for (const m of body.data as { id?: unknown; zdr?: unknown; modalities?: unknown; tags?: unknown; pricing?: unknown }[]) {
    // Anything but a known qualifying value counts as not qualifying
    if (typeof m?.id !== 'string' || (m.zdr !== 'all' && m.zdr !== 'some') || !readsImages(m)) continue
    ids.add(m.id)
    const price = priceOf(m)
    if (price) prices.set(m.id, price)
  }
  cached = { at: now, catalog: { ids, prices } }
  return cached.catalog
}

/** The ids of the models Dalliance Cloud offers. See modelCatalog. */
export async function qualifyingModels(now = Date.now()): Promise<ReadonlySet<string> | null> {
  return (await modelCatalog(now))?.ids ?? null
}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The call with the gateway's zero-data-retention flag set, overwriting any value the caller sent. */
export function withZeroDataRetention(call: Json): Json {
  const providerOptions = isObject(call.providerOptions) ? call.providerOptions : {}
  const gateway = isObject(providerOptions.gateway) ? providerOptions.gateway : {}
  return { ...call, providerOptions: { ...providerOptions, gateway: { ...gateway, zeroDataRetention: true } } }
}

/** The models a call can reach: the one it names, and any gateway fallbacks, which are ids or `{ model }`. */
export function modelsOf(modelId: string, call: Json): string[] {
  const gateway = isObject(call.providerOptions) ? call.providerOptions.gateway : undefined
  const fallbacks = isObject(gateway) && Array.isArray(gateway.models) ? gateway.models : []
  return [modelId, ...fallbacks.map((f) => (typeof f === 'string' ? f : isObject(f) ? f.model : undefined))].map(String)
}

/** The gateway's `config` model list with only the qualifying models left in it. A list it can't read comes back empty. */
export function filterModelList(config: unknown, allowed: ReadonlySet<string>): Json {
  const models = isObject(config) && Array.isArray(config.models) ? config.models : []
  return { ...(isObject(config) ? config : {}), models: models.filter((m) => isObject(m) && typeof m.id === 'string' && allowed.has(m.id)) }
}
