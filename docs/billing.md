# Billing

A signed-in user can subscribe to a plan. Polar is the merchant of record: it runs checkout, charges the card, handles sales tax and sends invoices. Convex keeps a copy of each subscription from Polar's webhooks, and the app reads it live. Signing in comes first, see [accounts.md](accounts.md).

The plan is what runs the models. Pro includes a number of credits each billing period. An account without a paid plan runs on Starter: 100 free credits, once, with no card, and only the models priced like the default or below. Every model call the app makes goes through a proxy on the cloud site that checks the plan, calls Vercel AI Gateway on Dalliance's key, with zero data retention when it's on (production runs without it for now), and counts what the call cost against the plan's credits. See [Models](#models), [Starter](#starter), [Models on each plan](#models-on-each-plan) and [Zero data retention](#zero-data-retention).

| Piece | Code | Does |
| --- | --- | --- |
| Convex backend | `packages/backend/convex/billing.ts` | The plans on offer, the user's subscription, checkout and the billing portal. Polar's webhooks land in `http.ts` |
| Usage ledger | `packages/backend/convex/usage.ts`, `schema.ts` | The credit check before each model call, what each call cost, and the credits of a run for the app |
| Starter grants | `packages/backend/convex/grants.ts`, `disposableDomains.ts` | Who gets the free credits, issued once on the first model call |
| Model proxy | `apps/cloud/src/app/api/ai/[...path]/route.ts` | Checks the plan and the models it runs, calls the gateway on Dalliance's key, records the cost |
| Zero data retention | `apps/cloud/src/lib/zdr.ts` | Which models qualify, their prices, and the flag every call carries |
| Models on each plan | `apps/cloud/src/lib/plans.ts` | Which models Starter runs |
| Desktop app | The Cloud client in `apps/desktop/electron/cloud/`, see [cloud.md](cloud.md) | A Convex client in the main process that follows the plan, and opens checkout and the portal in the browser. Settings shows the plan and its credits, and with Show costs on the Activity pane shows each run's |
| Cloud site | `apps/cloud/src/app/billing/done/` | Where Polar sends the browser after checkout or the portal |

## Subscribing

```mermaid
sequenceDiagram
  participant R as Renderer
  participant M as Main process
  participant C as Convex
  participant P as Polar
  participant B as Browser

  M->>C: onUpdate(billing:plans), onUpdate(billing:status), with the account's Convex JWT
  R->>M: startCheckout('pro')
  M->>C: billing:checkout({ plan: 'pro' })
  C->>P: find or create the customer, create a checkout
  C-->>M: checkout URL
  M->>B: open it
  B->>P: pay
  P->>C: subscription.created webhook, signed
  C-->>M: billing:status updates
  M-->>R: onBilling({ subscription })
  P->>B: /billing/done?checkout_id=…
```

1. `Billing` in the main process holds a `ConvexClient` for the deployment's `.convex.cloud` URL. It subscribes to `billing:plans` and `billing:status`, and follows the account: signed in, its token fetcher calls `Account.convexToken()`, which gets a 15-minute Convex JWT from `/api/auth/convex/token` with the session cookie. Signed out, the fetcher returns null.
2. Subscribe calls `billing:checkout` with a plan key, `pro` (monthly) or `pro_annual`. The action looks up the product id for that key, finds or creates the Polar customer for the user, and returns a checkout URL. The main process opens it in the default browser. The checkout carries `metadata: { userId }`, which Polar copies onto the subscription, so its webhooks name the user.
3. After payment, Polar posts `subscription.created` to `/polar/events` on the deployment's `.convex.site` URL. The component checks the signature with `POLAR_WEBHOOK_SECRET` and stores the subscription. `billing:status` reruns, and the app gets the plan without polling.
4. Polar sends the browser to `/billing/done`. That page only says so. Its button opens `io.dalliance.app://billing`, which focuses the app.

A plan's price in `billing:plans` is its product's first active price in US dollars, which the website and all copy use, or its first active price when it has none in dollars (`displayPrice()`); a subscription's price is always the one Polar reports for it.

### Switching between monthly and annual

Both Pro plans are the effective plan `pro`; only the billing and the credit windows differ. A subscriber switches from Settings > Plan, which asks for a confirm, then calls the same `billing:checkout` with the other key. `planChange()` in `billing.ts` decides what that means:

| Current subscription | Request | Result |
| --- | --- | --- |
| None, or `canceled` | Either plan | A checkout, `{ url }` |
| Active or trialing, on the other Pro plan | The other plan | `polar.changeSubscription({ productId })` changes the product in place, `{ url: null }` |
| Any, on the same plan | The same plan | Refused: "You already have this plan." |
| `past_due` | The other plan | Refused, to fix the card in Manage billing first |
| Active on a product that isn't ours | Either | Refused, to change it in Manage billing |

So there's never a second subscription. Polar charges or credits the difference as the organization's proration setting says; check it's set to prorate before launch. The new product and period arrive through `subscription.updated`.

Credits follow the window, which follows the period Polar reports. Monthly to annual starts a yearly period, so the first annual window starts fresh with a full month's credits; whatever was left of the monthly period doesn't carry. Annual to monthly starts a monthly period with that plan's credits, and any annual carry is dropped. If Polar ever kept the same period start across a switch, the window's key would be the same and its spend would continue rather than reset, so a switch can't be used to refill credits.

Manage billing calls `billing:portal`, which returns a Polar customer portal session for the user: invoices, the card, cancelling. Cancelling arrives the same way, as `subscription.updated` with `cancelAtPeriodEnd`.

## Models

```mermaid
sequenceDiagram
  participant M as Main process
  participant W as /api/ai on the cloud site
  participant C as Convex
  participant G as AI Gateway

  M->>W: POST /api/ai/language-model, Bearer <Convex JWT>
  W->>C: POST /gateway/authorize, the JWT, the site secret and the caller's IP
  C-->>W: { ok, userId, plan } or 401 / 402 / 503 with a message
  W->>W: the model and its fallbacks: offered, and on the plan
  W->>G: the same request with zeroDataRetention set, on Dalliance's AI_GATEWAY_API_KEY
  G-->>W: the stream
  W-->>M: the stream, passed through
  W->>G: after it ends: GET /v1/generation?id=…
  W->>C: POST /gateway/report { userId, generationId, costUsd, plan }
```

1. The app's gateway client points at `<site>/api/ai` and sends the account's Convex JWT as its key.
2. The proxy only serves `language-model`, `config`, the model list, and its own `access`, the caller's plan and the listed models it can't run. For a model call it asks `/gateway/authorize` on Convex, passing the JWT, `AUTH_PROXY_SECRET`, and the caller's IP in `CLIENT_IP_HEADER`, set from Vercel's `x-real-ip`. Convex reads the user from the JWT and checks their plan: an active or trialing subscription with credits left this period, or else Starter credits left, claiming them on the first call (see [Starter](#starter)). It answers with the user and the effective plan, `pro` or `starter`. The model list and `access` only need a sign-in.
3. It refuses a model that doesn't qualify for zero data retention or can't read images, and on Starter a model priced above the default (see [Models on each plan](#models-on-each-plan)), checking gateway fallbacks too. It sets the gateway's `zeroDataRetention` flag on the call, and sends it to `ai-gateway.vercel.sh/v4/ai/…` with Dalliance's key. It streams the answer back while keeping a copy. The model list comes back with only the qualifying models in it. See [Zero data retention](#zero-data-retention).
4. After the response, in `after()`, it finds the generation id in the copy and asks the gateway's `GET /v1/generation` for its `total_cost`. That record lands a few seconds after the call ends, so it retries on 404 for up to 30 seconds. Then it posts the cost to `/gateway/report`, with the plan it authorized the call on.
5. `usage:record` adds a row to `usage`, keyed by generation id so a repeat can't bill twice, and adds the cost to the user's `spend` row: the subscription's period for a Pro call, `starter` for a Starter call. A report without a plan, from a proxy older than Starter, goes by the subscription at the time. `billing:status` returns the totals, so Settings > Plan shows them live.
6. With Show costs on, the app asks `usage:credits` for the generation ids of each run it just made, and shows "counting" until every row has landed. The query is live, so each row reaches the app as it's recorded. See [Credits per run](#credits-per-run).

Users see credits, and the ledger keeps dollars. Each call's cost is stored exactly, in millionths of a dollar, as the gateway reported it. `CREDITS_PER_USD` on the deployment says how many credits a dollar of that cost uses, 100 unless set, so a credit is a cent of model use. A plan's credits per credit window are `POLAR_<PLAN>_CREDITS`, per plan key: `POLAR_PRO_CREDITS` per monthly period, `POLAR_PRO_ANNUAL_CREDITS` per month of the year. Changing the rate reprices usage from then on, including what's already been spent this window and what carried over, because the conversion happens when the totals are read. See [Credit windows and rollover](#credit-windows-and-rollover).

## Credit windows and rollover

Credits reset per window, not per Polar billing period. The pure rules are in `packages/backend/convex/windows.ts`, tested in `windows.test.ts`; `paidWindow()` and `openWindow` in `usage.ts` apply them.

- **Monthly plan:** the window is the billing period, from `currentPeriodStart` to `currentPeriodEnd`, as before. Nothing carries over.
- **Annual plan** (`recurringInterval` is `year`): the year is twelve windows anchored on `currentPeriodStart`, stepped by calendar months in UTC with the anchor's time of day. Each window starts on the anchor's day of the month, clamped to the month's last day, and always counted from the anchor: a 31 January anchor gives 28 February (29 in a leap year), 31 March, 30 April. The last window ends at `currentPeriodEnd`. Before the first window starts it's the first; after the last ends, while the renewal webhook is on its way, it's still the last.
- **Each window's spend** is the `spend` row whose `periodStart` is the window's start. The first window's key is `currentPeriodStart` exactly, so a monthly plan's rows are keyed as before.
- **Each window holds** the plan's monthly credits, `POLAR_PRO_ANNUAL_CREDITS` (1,000 planned), plus what carried in.

**Rollover, annual only.** What's left of a window carries into the next, never below zero however far a window ran over, and only as much as lets the next window's total, its own credits and the carry together, reach `ROLLOVER_CAP_CREDITS` (2,000 unless set). In millionths of a dollar: `carry(next) = max(0, min(allowance + carry - spent, cap - allowance))`. A cap at or under the allowance carries nothing. A window nobody touched still had its allowance, so its carry rolls on: an untouched month with 600 carried in hands on 1,000 more, capped.

**Stored as rows.** The carry into a window is `carryMicros` on its `spend` row, in millionths of a dollar like the spend. It's stored on the window's first touch: `usage:allowance` works it out read-only and flags `openWindow` when it isn't stored, and `/gateway/authorize`, an httpAction, runs the `usage:openWindow` mutation, then checks again. `openWindow` rolls forward from the latest window in the year whose carry is stored, or the first, which never has any, through the windows in between, reading their spend. It's idempotent: a stored carry is never rewritten. `billing:status` shows the same number before it's stored. A call recorded after its window ended counts toward the window it lands in, so a finished window's spend, and so the carry, doesn't change after the fact.

**What ends it.** Carry never crosses into a new year: a renewal moves `currentPeriodStart`, and the new year's first window starts with none. A switch to monthly or a cancel ends it too, since there's no annual window to carry into; a cancelled plan that runs to its period end keeps its carry until then. Carrying across a renewal would let unused credits pile up a year at a time against a cap meant for a month, so it isn't done.

**The rate.** Carry is stored in dollars, like the spend. Changing `CREDITS_PER_USD` reprices carried credits along with the allowance and the spend, so a window's balance in credits moves with the rate, the same way a period's always has.

Refusals come back in the gateway's error shape with the type `dalliance_account`, so the AI SDK shows the message as written. `authentication_error` would be replaced with the SDK's own text about API keys. Running out of credits is a 402, not a 429, because a 429 is retried and waiting won't help.

## Starter

An account without an active or trialing subscription runs on Starter: free credits, once, with no card. It isn't a Polar product. The grant is a row in the `grants` table in Convex: the user, `kind: 'starter'`, the credits, the normalized email, a keyed hash of the IP, and when.

**When it's issued.** On the account's first model call, in `/gateway/authorize`. `usage:allowance` finds no paid plan and no grant and answers with `claim`, and `authorize` runs `grants:claimStarter`, then checks again. It's issued there rather than at sign-up for three reasons: it's the one place that knows the caller's real IP, set by the cloud site's model proxy from Vercel's `x-real-ip` behind `AUTH_PROXY_SECRET`, never by the app; it covers accounts made before Starter; and an account that never runs a prompt never takes up one of its IP's grants. `claimStarter` is an internal mutation, one transaction, so two calls at once can't both issue one.

**Who gets one.** Checked in this order, in `ineligible()`:

1. `STARTER_CREDITS` isn't 0.
2. The account has never had a paid subscription, in any status, past or present, as the Polar component keeps them (`listAllUserSubscriptions`). Starter is for trying Dalliance before paying. A grant issued before the account paid stays usable.
3. The email is verified. Signing in by link verifies every address.
4. The address is valid, and its domain, or any domain it sits under, isn't on the disposable list. `disposableDomains.ts` vendors the [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) list, CC0, as a static file. It's never fetched at run time; the file says how to update it.
5. No other account holds a Starter grant for the same normalized address: lowercased, without a `+tag`, and for Gmail without dots, with googlemail.com read as gmail.com. One grant per user and per address, ever, so deleting the account and signing up again gets nothing.
6. The caller's IP is known. Without it there's no grant, and the call gets a 503 that says to try again or upgrade. Nothing is recorded, so the next call that carries an IP can claim.
7. That IP has collected fewer than `STARTER_GRANTS_PER_IP` grants, 3 unless set, in the last 30 days. IPv4 counts by address, IPv6 by its /64. Only `HMAC-SHA-256(STARTER_IP_SECRET, address)` is stored, never the address. Without the secret the hashes can't be matched to addresses; with it, IPv4's small address space could be searched, so the secret is what protects them.

An account that doesn't qualify gets a 402: "This account can't get free credits. Upgrade to Pro in Settings > Plan to run prompts." It doesn't say which rule, so the rules aren't a guide to getting around them. `billing:status` runs the history and email checks, which need no IP, so the app can say `available` before the first call, and `unavailable` when one already fails.

**Spending it.** Starter calls count toward the `spend` row with period `starter`, apart from any paid period. Subscribing starts Pro fresh, and Starter's balance waits untouched. A Pro plan that ends, `canceled`, `past_due` or anything not active or trialing, falls back to what Starter has left, usually nothing. With none left, the refusal is the plan's own: "The last payment for your plan failed…" or "Your plan has ended…". Out of Starter credits without a plan is a 402: "You've used your 100 free credits. Upgrade to Pro in Settings > Plan to keep running prompts."

A Pro account never claims a grant while it's paying, and once it has had a subscription it can't claim one at all, so cancelling Pro doesn't unlock fresh free credits.

## Lab Pack seats

A lab or org buys seats outside the app, on one invoice, and each member's account gets a seat by hand. A seat is a `grants` row with `kind: 'lab_pack'`: its label (the lab or org), the credits each month holds, the rollover cap, and when it starts, ends, and was revoked if it was. It isn't a Polar product.

**Granting and revoking** are internal mutations in `grants.ts`, so only someone with the deployment's admin key can run them, from `packages/backend`:

```bash
npx convex run grants:grantLabPack '{"email":"ada@lab.example","label":"Lovelace Lab"}'
npx convex run grants:grantLabPack '{"email":"ada@lab.example","label":"Lovelace Lab","monthlyCredits":1000,"rolloverCapCredits":2000,"startsAt":"2027-01-01","endsAt":"2027-12-31"}'
npx convex run grants:revokeLabPack '{"email":"ada@lab.example"}'
```

`seatTerms()` checks the inputs strictly: a real email address; a label of 1 to 80 characters; `monthlyCredits` a whole number from 1 to 100,000, 1,000 unless given; `rolloverCapCredits` a whole number at least `monthlyCredits`, 2,000 unless given; `startsAt` and `endsAt` ISO dates, now and twelve calendar months later unless given, with the end after the start, not in the past, and at most twelve months from the start (renew with a new seat). The grant is refused when there's no account for the email yet ("They must sign in to Dalliance once first"), when the account has an active or trialing Polar subscription ("They must cancel it first, and it must end"), or when another seat overlaps. Revoking sets `revokedAt` on the running or upcoming seat, so its credits stop at once. Both write a `funnelEvents` row, `lab_pack_granted` or `lab_pack_revoked`, with the label in `from`.

**While a seat runs** (started, not ended, not revoked):

1. The effective plan is `pro`: every model, Opus included. `/gateway/authorize` and `planOf` say so.
2. Credits come from the seat, on the same twelve monthly UTC windows and capped carry as Pro Annual, anchored on the seat's start, with the seat's own allowance and cap (`seatWindow()`, reusing `windows.ts`). Its `spend` rows are keyed `lab:<grant id>:<window start>`, so they never mix with Starter's or a subscription's, and a later seat starts fresh.
3. Starter waits untouched: no Starter credits are spent and none are claimed. When the seat ends or is revoked, the account falls back as normal, to a paid Polar plan or what's left of Starter.
4. The seat is checked before Polar. Granting refuses a paying account and checkout refuses while a seat runs, so both shouldn't exist together; if they did, say through the customer portal, the seat's credits are spent first and the subscription's wait.
5. `billing:checkout` refuses with "Your account has a <label> Lab Pack seat until <date>, which already includes Pro. Plans can't be bought while it runs", so there's never a second plan to spend from.

A seat doesn't make an account a past payer for Starter: only a Polar subscription does. `billing:status` returns `labPack` (label, start, end and cap) with `usage` holding this month's credits, carry and reset, and Settings > Plan shows "Lab Pack: <label>" with no buttons to buy or switch.

## Models on each plan

Pro runs every model the proxy offers. Starter runs the default model, `anthropic/claude-sonnet-5.5` (`DEFAULT_MODEL` in `packages/shared/src/cloud.ts`), and any offered model whose base input **and** output prices per token are both at or below the default's. `starterAllows()` in `apps/cloud/src/lib/plans.ts` holds the rule:

- The prices come from the gateway's public `GET /v1/models`, `pricing.input` and `pricing.output`, the same list `zdr.ts` reads every ten minutes. Tiered, cached and regional prices are left out; the base price decides.
- A model without both prices is Pro only. If the default model has no price, every other model is Pro only. The default is always allowed.
- In November 2026 that kept 54 of 169 offered models for Pro: every Opus (4.5 to 5.5, $4 to $10 per million input tokens against Sonnet 5.5's $2), the `-fast` variants, GPT-5.5 and the `-pro` and `astra` OpenAI models, Sonnet 4.5 and 4.6, Gemini 4 Neon, and others. Every Gemini Flash, Haiku, Sonnet 5 and 5.5, GPT-6 Sol and Luna run on Starter.

New models sort themselves by price, so the rule needs no list. A model priced the same as the default but better would still run on Starter; tighten the rule if that matters.

The proxy refuses a Pro model on Starter with 403, type `dalliance_account`: "This model is on Dalliance Pro. Upgrade in Settings > Plan, or choose another model in the model picker." It checks the named model and every gateway fallback, `modelsOf()`, before calling the gateway.

The app learns which models are locked from `GET /api/ai/access`, `{ plan, locked }` (`ModelAccess`), because the AI SDK's `getAvailableModels()` drops fields it doesn't know. The proxy stays the only place that enforces it. See [cloud.md](cloud.md#models).

## Credits per run

The app has a Show costs setting, off by default. It shows the credits each cell run used, never dollars, and a running total for the notebook.

The app knows each call's generation id: the gateway puts it in the call's provider metadata, which the proxy passes through. It subscribes to `usage:credits` with a run's ids and stops once every id has a row, or after 90 seconds. That's longer than the proxy's 30 seconds of retries for the cost, so a row that never comes means the call wasn't billed.

`usage:credits` reads the user from the Convex JWT and returns only that user's rows, whatever ids are sent, so one user can't see what another's calls cost. It takes at most 100 ids, more than a run makes. Credits come from `toCredits()` at the current `CREDITS_PER_USD`, like the period's total.

## Zero data retention

With the flag on, every model call runs with zero data retention. The app has no other route to a model, so this covers all of them. It isn't a setting in the app, and the app can't turn it off: the proxy enforces it, whatever the app sends.

**Production runs without it for now.** The Vercel team is on the Hobby plan, so the cloud site has `ZERO_DATA_RETENTION=off` and calls go without the flag. The app and the website don't claim zero data retention until it's back on (`CLOUD_RETENTION` in the app, `site.zeroDataRetention` on the website).

It holds because of two things the proxy does, in `apps/cloud/src/lib/zdr.ts`:

1. **Only models with a zero-data-retention provider are offered.** The gateway's public `GET /v1/models` gives each model a `zdr` of `all`, `some` or `none`. The proxy keeps the ids with `all` or `some` that also read images, `image` among the model's `modalities.input` or the `vision` tag, since the agent is shown its charts (see [agent-harness.md](agent-harness.md#images)). The list is refreshed every ten minutes. `GET /api/ai/config` returns the gateway's model list filtered to those, and a call to any other model, or with a gateway fallback (`providerOptions.gateway.models`) to one, is refused with 403 before it reaches the gateway. The SDK's `getAvailableModels()` drops the `zdr` and `modalities` fields, which is why the proxy reads `/v1/models` itself. In October 2026 that left 157 of the 214 language models with zero data retention.
2. **Every call carries the flag.** The proxy parses each `language-model` call and sets `providerOptions.gateway.zeroDataRetention` to `true`, overwriting what the app sent. The gateway then routes the call only to providers with a zero-data-retention agreement, so a `some` model runs on its qualifying providers only.

A refresh of `/v1/models` that fails keeps the last list. If the list hasn't loaded once since the site started, every model call and the model list get 502, rather than running without the check.

**The gateway only allows it on a paid Vercel plan.** On a Hobby team the gateway refuses every call carrying the flag with 403 `ZdrUnauthorizedError`. The proxy turns that into a 503 that says hosted models aren't available, rather than letting the app read it as a rejected key, and logs `gateway refused zero data retention`. The fix is on Vercel: the team that owns `AI_GATEWAY_API_KEY` needs a Pro or Enterprise plan.

**Before that, `ZERO_DATA_RETENTION=off` on the cloud site sends calls without the flag**, so a deployment on a Hobby team can still run models while it's being built. Only the exact value `off` does it; anything else, or unset, keeps the flag. The model list is still filtered, so it matches what production offers. The site logs a warning when it starts with it off. Production has it set until the team is on a paid plan. Take it off then, and turn the claims back on in the app and on the website.

Zero data retention is not a HIPAA business associate agreement.

## Security

- **The app never picks a product or a destination.** `billing:checkout` takes a plan key, `pro` or `pro_annual`, validated as literals, and maps it to a product id from the deployment's environment. The success URL is built from `SITE_URL` on the server. The component's own `api()`, which takes product ids and URLs from the caller, isn't exported.
- **Only a verified email can reach a Polar customer.** Polar links a new customer to an existing one with the same email, and so to that customer's portal. `billingUser()` refuses unverified emails when `POLAR_SERVER` is `production`. Signing in by email link verifies every address, so the check only guards against an account made some other way.
- **Subscriptions only come from Polar.** Nothing the app sends can write one. Webhooks with a bad signature get 403, and with `POLAR_WEBHOOK_SECRET` unset every webhook fails.
- **Each user sees only their own plan and usage.** `billing:status`, `billing:portal` and `usage:credits` read the user from the Convex JWT, never from arguments. `syncProducts` is internal, so only the CLI or the dashboard can run it.
- **The Convex token stays in the main process**, like the session.
- **Dalliance's gateway key only lives on the cloud site.** The proxy forwards only the request's content type, user agent, protocol version and `ai-language-model-*` headers, never the caller's cookies or token, and passes back no `set-cookie`.
- **Convex decides who pays.** The proxy bills the `userId` that `/gateway/authorize` returned for that JWT, never anything the app sent. `/gateway/authorize` and `/gateway/report` answer 404 without `AUTH_PROXY_SECRET`, so only the cloud site can ask or report. A JWT that Convex can't validate counts as signed out.
- **A cut-off call is still billed.** The proxy doesn't pass the caller's abort on to the gateway. The gateway charges for a stream the client stopped reading, so the call runs to the end and gets recorded. Otherwise stopping just before the end would be free.
- **The proxy never logs request or response bodies.** Its logs name the user, model and generation id only. Keep it that way: a logged prompt would break zero data retention on Dalliance's side.
- **Starter grants are issued on the server only.** `claimStarter` is internal; only `/gateway/authorize` runs it, with the user from the JWT. The IP comes from `CLIENT_IP_HEADER`, which only the cloud site's proxies set, from Vercel's `x-real-ip`, and which Convex only reads on a request carrying `AUTH_PROXY_SECRET`. The app can't send one: the proxy builds Convex's headers itself.
- **The IP is never stored.** Only an HMAC of it, keyed with `STARTER_IP_SECRET`, which lives on the deployment.
- **Raw Convex errors never reach the app.** The proxy passes on Convex's messages for sign-in and plan problems and turns anything else into "Couldn't check your plan".

## Configuration

On the Convex deployment, besides the variables in [accounts.md](accounts.md#configuration):

| Variable | Used for |
| --- | --- |
| `POLAR_ORGANIZATION_TOKEN` | An organization access token from Polar. Sandbox and production have separate ones |
| `POLAR_WEBHOOK_SECRET` | The secret of the webhook endpoint in Polar |
| `POLAR_SERVER` | `sandbox` or `production`. Defaults to `sandbox` |
| `POLAR_PRODUCT_PRO` | The Polar product id behind the `pro` plan, monthly |
| `POLAR_PRO_CREDITS` | Credits the `pro` plan includes per billing period. Unset, calls are refused with "Credits aren't set up" |
| `POLAR_PRODUCT_PRO_ANNUAL` | The Polar product id behind the `pro_annual` plan, a yearly product ($199 planned). Unset, the plan isn't offered |
| `POLAR_PRO_ANNUAL_CREDITS` | Credits the `pro_annual` plan includes per month of the year, 1,000 planned. Unset, calls are refused like the monthly plan's |
| `ROLLOVER_CAP_CREDITS` | The most credits an annual plan's month can hold with what carried in. Defaults to 2,000 |
| `CREDITS_PER_USD` | Credits a dollar of model cost uses. Defaults to 100, a cent a credit |
| `STARTER_CREDITS` | Credits in a new Starter grant. Defaults to 100, $1.00 of model cost at the default rate. 0 stops new grants. Grants already issued keep theirs |
| `STARTER_GRANTS_PER_IP` | Starter grants one IP can collect in 30 days. Defaults to 3 |
| `STARTER_IP_SECRET` | Keys the hash of the IP stored with each grant. `openssl rand -hex 32`. Unset, no Starter grant can be issued, and first calls get the 503 |

On the cloud site, besides `CONVEX_SITE_URL` and `AUTH_PROXY_SECRET`: `AI_GATEWAY_API_KEY`, Dalliance's own AI Gateway key, and `CONVEX_URL`, the deployment's `.convex.cloud` URL, which `/api/config` gives the app. Without them, `/api/ai` and `/api/config` answer 503. `ZERO_DATA_RETENTION=off` is only for a team without a paid Vercel plan, and never for production, see [Zero data retention](#zero-data-retention).

The webhook endpoint in Polar is `<CONVEX_SITE_URL>/polar/events`, in the Raw format, which Polar signs the Standard Webhooks way, with at least the `subscription.*` and `product.*` events. Polar must be able to reach it, so a local deployment on `127.0.0.1` can't receive webhooks. Use a cloud dev deployment for billing.

Products reach Convex through `product.created` and `product.updated` webhooks. For products made before the webhook, copy them once, from `packages/backend`:

```bash
npx convex run billing:syncProducts
```

The desktop app calls the backend through `cloudApi` in `packages/shared/src/cloud-api.ts`, typed with the shapes in `packages/shared/src/cloud.ts`, and the backend's handlers return those same types. `packages/backend/contract.ts` fails typecheck when a function the app calls no longer matches. See [the contract](cloud.md#the-contract).

## Trying it in the sandbox

1. Create an organization on sandbox.polar.sh and a monthly recurring product.
2. Create an organization access token, and a webhook to `<CONVEX_SITE_URL>/polar/events` with the subscription and product events.
3. Set the variables above on a cloud dev deployment, including the plan's credits, and run `billing:syncProducts`.
4. Put `AI_GATEWAY_API_KEY` in `apps/cloud/.env.local`.
5. Point the cloud site's `CONVEX_SITE_URL` and `CONVEX_URL` at that deployment, set `DALLIANCE_CLOUD_URL=http://localhost:3200` in the app's `apps/desktop/.env`, sign in, and subscribe from Settings > Plan with Polar's test card, `4242 4242 4242 4242`.
6. Run a cell. The credits it used show under Settings > Plan a few seconds after it finishes.

## Gotchas

- **`@polar-sh/sdk` stays on 0.x.** 1.0 changed its package exports, and `@convex-dev/polar` 0.9 imports paths 1.0 no longer has. Convex fails to bundle with `Could not resolve "@polar-sh/sdk/core.js"`.
- **Webhook signing changed on 8 September 2026, and a patch covers it.** Endpoints made since then sign with the Standard Webhooks key, the base64 after `whsec_`. Older ones sign with the UTF-8 bytes of the whole secret. SDK 1.x tries both, 0.x only the older one, so every delivery failed with `No matching signature found`. `patches/@convex-dev__polar@0.9.2.patch` adds `validatePolarEvent()`: when the older check fails and the secret starts with `whsec_`, it checks the signature with the Standard Webhooks key, then signs the same body under the older key so the SDK parses it as before. A wrong key still gets 403. Drop the patch once the component supports SDK 1.x.
- **The webhook's API version shapes the payloads**, and SDK 0.49 predates 2026-10. A delivery that passes the signature but fails with `SDKValidationError` in the Convex logs means the payload shape is newer than the SDK. Pick an older API version on the endpoint.
- **A period can end slightly over.** The check happens before a call and the cost is known after, so the call that uses the last credits runs to the end. Calls made at the same time can each cross it. The next call after that is refused. Starter's credits work the same way.
- **Starter needs the caller's IP.** `next dev` has no `x-real-ip`, so a cloud site running locally never claims a grant, and a first call on Starter gets the 503. Test Starter on a Vercel preview, or with a Pro plan in the sandbox.
- **A call without a generation id or a cost isn't billed.** The proxy logs `not billed` with the user and model. Watch the cloud site's logs for it.
- **One active subscription per user.** The component's `getCurrentSubscription` expects at most one subscription without an end date. Switching between monthly and annual changes the plan in place through `changeSubscription`, never a second checkout, see [Switching between monthly and annual](#switching-between-monthly-and-annual).
