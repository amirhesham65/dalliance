# Deploying

Two things ship besides the app: the Convex backend in `packages/backend`, and the cloud site in `apps/cloud` on Vercel at `cloud.dalliance.io`. The admin app in `apps/admin` never ships; it runs on your machine, see [admin.md](admin.md). The app's own release is in [releasing.md](releasing.md), and the website's in [website.md](website.md).

## Environments

| | Convex | Polar | Cloud site |
| --- | --- | --- | --- |
| Development | A cloud dev deployment per developer, from `npx convex dev` | Sandbox | `pnpm --filter @dalliance/cloud dev` on `localhost:3200` |
| Production | The project's production deployment | Production | Vercel, `cloud.dalliance.io` |

Billing needs a cloud deployment: Polar's webhooks can't reach a local one. For accounts alone, `CONVEX_AGENT_MODE=anonymous npx convex dev` runs one locally without an account. See [accounts.md](accounts.md#running-it-locally).

`packages/backend/.env.local` and `apps/cloud/.env.local` hold each side's local settings. Both are gitignored, and `.env.example` in each package lists what goes there. The deployment's own settings are set with `npx convex env set` from `packages/backend`. [accounts.md](accounts.md#configuration) and [billing.md](billing.md#configuration) list them all.

To try the app against a local cloud site, set `DALLIANCE_CLOUD_URL=http://localhost:3200` in `apps/desktop/.env`. See [cloud.md](cloud.md#where-the-app-finds-it).

## First-time setup

```bash
pnpm install
cd packages/backend && npx convex dev
```

Pick or create the dev deployment when asked. That writes `packages/backend/.env.local` and pushes the functions on every save. Then set the deployment's variables, copy `apps/cloud/.env.example` to `apps/cloud/.env.local`, fill it in, and run `pnpm --filter @dalliance/cloud dev`.

## Shipping a change

1. Open a pull request. CI runs lint, typecheck, test and build for every package, the app included, so a change to [the contract](cloud.md#the-contract) is checked on both sides at once.
2. After merging, deploy Convex first when the change touches the backend:

   ```bash
   cd packages/backend && npx convex deploy
   ```

   Deploy it before the cloud site when a change touches both, so the site never calls a function that isn't there yet. The same goes for an app release that calls a new function.

3. Deploy the cloud site from the repo root with `vercel deploy --prod`. The Vercel project isn't connected to Git, so nothing deploys on push. See [The Vercel project](#the-vercel-project).

Production variables differ from development ones: a production `BETTER_AUTH_SECRET`, `SITE_URL=https://cloud.dalliance.io`, Polar's production token, webhook secret and product ids, and `POLAR_SERVER=production`., and `RESEND_API_KEY` for sign-in emails, with `dalliance.io` verified in Resend. Pro Annual needs `POLAR_PRODUCT_PRO_ANNUAL` and `POLAR_PRO_ANNUAL_CREDITS`, and takes `ROLLOVER_CAP_CREDITS` when 2,000 isn't wanted. Starter needs its own `STARTER_IP_SECRET` on each deployment, and takes `STARTER_CREDITS` and `STARTER_GRANTS_PER_IP` when the defaults, 100 and 3, aren't wanted, see [billing.md](billing.md#configuration).

## The Vercel project

The Vercel project is `dalliance-cloud`, on the Hobby team. It has:

- `apps/cloud` as the root directory, the Next.js preset and Node 24. Vercel installs the whole pnpm workspace from the root, so `@dalliance/shared` and `@dalliance/brand` resolve, and runs the build in `apps/cloud`.
- No Git connection. Deploys come from `vercel deploy --prod` at the repo root, after `vercel link --project dalliance-cloud`. Connecting Git would also build branches that have no `apps/cloud`.
- The variables `CONVEX_SITE_URL`, `CONVEX_URL`, `AUTH_PROXY_SECRET` (the same value as on the Convex deployment) and `AI_GATEWAY_API_KEY`, for production and preview.
- `ZERO_DATA_RETENTION=off`, because the gateway refuses zero data retention on a Hobby team. Model calls run without it until the team moves to Pro. Then remove the variable and redeploy. Then set `site.zeroDataRetention` in `apps/web/src/lib/site.ts` to `true`, so the website says so. Until then it's `false` and the site makes no such claim. See [billing.md](billing.md#zero-data-retention).
- The domain `cloud.dalliance.io`.
