# The admin app

`apps/admin`, `@dalliance/admin`, is an internal dashboard of product metrics: accounts, paying plans, monthly recurring revenue, active users, model calls and model cost, per day over the last 7, 30 or 90 days, cost by model, and the funnel from sign-up to paying. Every number comes from server-side records; the desktop app sends no telemetry and nothing new for this. Next.js 16, shadcn and Recharts, on `127.0.0.1:3300`.

It runs on your machine only and is never deployed. It has no sign-in of its own: it reads Convex with the deployment's deploy key, which is an admin key, so anyone who can open the page sees the numbers. That's why the server binds to `127.0.0.1` and not to every interface.

## Running it

```bash
cp apps/admin/.env.example apps/admin/.env.local
pnpm --filter @dalliance/admin dev
```

Fill in `.env.local` first:

| Variable | Value |
| --- | --- |
| `CONVEX_URL` | The deployment to read, its `.convex.cloud` URL. Production for real numbers, your dev deployment while working on it |
| `CONVEX_DEPLOY_KEY` | That deployment's deploy key, from the Convex dashboard under Settings > URL & Deploy Key |

The key stays in `.env.local`, which is gitignored. Never commit it, paste it or put it in a deployed app's settings. Without the two variables the page says which is missing.

The header shows the deployment's name, so you can tell production from dev at a glance.

## How it gets the numbers

1. The page is a server component. It reads `?days=` (7, 30 or 90, 30 when missing) and calls `readMetrics()` in `src/lib/convex.ts`, which is `server-only`.
2. `readMetrics()` makes a `ConvexHttpClient`, gives it the deploy key with `setAdminAuth()`, and runs `metrics:overview` through `metricsApi` from `@dalliance/shared/metrics`. `setAdminAuth()` is public in the client but missing from its types, hence the cast.
3. `metrics:overview` in `packages/backend/convex/metrics.ts` is an `internalQuery`, so no app or browser can call it, only a caller with an admin key. It reads:
   - every account, a page at a time, from the Better Auth component's `adapter.findMany`
   - each account's current subscription, through `polar.getCurrentSubscription`
   - the `usage` ledger since the start of the range, through the built-in `by_creation_time` index
   - every Starter grant, from `grants`
   - each account's first model call ever, the first `usage` row on the `by_user_at` index
   - the range's `funnelEvents`, on `by_at`
4. `summarize()`, a pure function in the same file, turns those rows into `Metrics`. `metrics.test.ts` tests it.

The range switch pushes `?days=` to the URL, so every view is a link and a reload shows fresh numbers. Nothing updates live.

## What the numbers mean

- **Days** are UTC dates. A 7-day range is today and the six days before it.
- **Paying plans** are active or trialing subscriptions. Accounts on Starter's free credits aren't counted. Trials are counted but bring no revenue.
- **MRR** adds up active subscriptions' prices. Yearly plans count a twelfth of the price.
- **Active users** made at least one model call in the range, or on that day in the chart.
- **Model cost** is what the gateway charged, from the usage ledger, in dollars. Its share of revenue compares it with MRR scaled to the same number of days.
- **Starter grants** issued in the range, and ever. **Starter cost** is the range's model cost on calls the ledger marks `plan: 'starter'`; calls recorded before Starter have no plan and count as neither.
- **First model calls** are accounts whose first call ever fell in the range.
- **Sign-up to first call** follows the accounts that signed up in the range: the median wait among those that made a call, how many waited under an hour, 1 to 24 hours, 1 to 7 days, 7 to 30 days or longer, and how many haven't called yet.
- **Spend per account** buckets the accounts that spent in the range by credits, at the current `CREDITS_PER_USD`, and lists the ten biggest spenders by user id. No emails are read or shown.
- **Checkouts started** and **plan switches asked for** come from `funnelEvents` rows the `billing:checkout` action writes, with the user id, plan key and time.
- **New subscribers**, **from Starter**, and **monthly to annual** (and back) come from Polar's `subscription.created` and `subscription.updated` webhooks, through the component's `events` callbacks in `http.ts`. `funnel:subscriptionSeen` keeps the last plan seen per subscription in `subscriptionPlans`, so the first time a subscription is seen is a new subscriber, marked from Starter when the account held a Starter grant, a change of product is a plan change, and a retried webhook records nothing. The user comes from the subscription's metadata, where the checkout puts `userId`, or the customer's. Subscriptions from before this have no row, so their first webhook after it counts as new.
- **Lab Pack seats** running now, by end date: user id, label, start, end, and this month's credits used of what the month holds with carry-over. The funnel counts seats granted and revoked in the range from `funnelEvents`.
- **Where accounts come from** breaks the range's sign-ups, first calls and new subscribers down by `signupSource`, `direct` when an account has none. See [website.md](website.md#attribution).

## Limits

The query reads every account and every ledger row in the range. That's fine while Dalliance is small. A Convex query reads at most 32,000 documents. Per account it reads about five: the account, its Polar customer, subscription and product, and its first `usage` row; then one `grants` row per Starter account and one row per call and funnel event in the range. So it reaches the limit at a few thousand accounts, sooner with heavy use. Before that, keep rollups written on write instead: a `firstCallAt` per account set by `usage:record`, daily totals of calls, cost and Starter cost, and daily counts of funnel events, and read those.

## Changing it

- A new number: add it to `Metrics` in `packages/shared/src/metrics.ts`, compute it in `summarize()`, test it in `metrics.test.ts`, and show it in `src/app/page.tsx`. Deploy Convex before you use it against production.
- `packages/backend/contract.ts` checks that `metricsApi.overview` matches the internal query's arguments and return type, and `contract.test.ts` checks the name, the same way as the app's functions. See [cloud.md](cloud.md#the-contract).
- New shadcn components: `pnpm exec shadcn add <name>` in `apps/admin`. The theme in `src/app/globals.css` is the desktop app's palette, and it follows the system's light or dark setting.
