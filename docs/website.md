# The website

`apps/web` is dalliance.io: a landing page, a blog, a privacy page, a 404, and a route that logs each download and redirects to the latest installer. It uses Next.js 16 with the App Router and Tailwind v4, and has no client data fetching. Blog posts are MDX files, see [Blog](#blog). Its palette, theme and shared class strings come from `@dalliance/brand`, which the cloud site uses too. See [Design](#design).

```bash
pnpm --filter @dalliance/web dev     # http://localhost:3100
pnpm --filter @dalliance/web build
pnpm --filter @dalliance/web start   # serve the build on 3100
```

## Layout

```
src/app/
  page.tsx               the home page: masthead with the live demo, reel, bands, the newest posts
  v2/page.tsx            a design exploration of the home page, not indexed. See Preview page
  blog/page.tsx          the blog's index
  blog/opengraph-image.tsx, blog/twitter-image.tsx   the index's social card
  blog/[slug]/           a post: page.tsx, and its social cards in opengraph-image.tsx and twitter-image.tsx
  blog/rss.xml/route.ts  the feed
  privacy/page.tsx       the privacy page
  download/route.ts      logs the download, then redirects to the installer
  not-found.tsx          404
  layout.tsx             fonts, metadata, viewport colours
  globals.css            imports @dalliance/brand/theme.css, plus the live demo's palette and animations
public/
  install.sh             the Terminal installer, served at /install.sh. See releasing.md
  sitemap.ts, robots.ts, manifest.ts
  icon.svg, apple-icon.tsx, favicon.ico
  opengraph-image.tsx, twitter-image.tsx   both render socialCard()
src/content/blog/        the posts, one .mdx file each, with a folder per post for its images
src/mdx-components.tsx   how Markdown renders in a post
src/components/
  Chrome.tsx             SiteHeader, Band, Act (the download button), SiteFooter
  CodeBlock.tsx, Figure.tsx, CoverImage.tsx   a post's code blocks, screenshots and cover
  LatestPosts.tsx        the From the blog band on the home page
  demo/                  the live demo in the hero: Demo.tsx, its charts, its Python highlighting, and data.json
  v2/                    the preview page's sections: parts.tsx (nav, pill, mark), Showcase.tsx, Sections.tsx
  Reel.tsx               the scrolling screenshot strip with its ledger
  StickyBar.tsx          the top bar that sticks once it reaches the top
  Wordmark.tsx           the mark and the name, from @dalliance/brand
src/lib/
  site.ts                copy, the site URL and the download URL, over brand.ts. Change copy here first
  blog.ts                lists and loads posts, and checks their frontmatter
  card.tsx               the 1200 by 630 social card, also drawn for the blog and each post
  seo.ts                 the publisher and the script tag for structured data
src/assets/shots/        light and dark captures of the app
scripts/demo-data.py     computes demo/data.json
```

## Configuration

| Variable | Default | Used for |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://dalliance.io` | Canonical links, sitemap, robots, social cards |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Unset | The Redis store for the download log. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too |

`NEXT_PUBLIC_SITE_URL` is read at build time. `turbo.json` lists it in the build task's `env`, so changing it busts the cache. The Redis pair is only read when `/download` runs, so it stays out of `turbo.json`. `site.ts` and the route read them with `||` rather than `??`, because Vercel lets a variable be set but empty.

Every download button links to `/download`, with `?from=` naming the button: `bar` for the top bar, `hero` and `end` for the two on the home page, `blog` for the one under each post, and `demo` for the link the live demo shows when a visitor types a prompt it can't run. The preview page at `/v2` uses `v2-bar`, `v2-hero`, `v2-end` and `v2-footer`, so its clicks stay apart from the home page's. Two come from outside the site: `update` from the app's update banner, and `install` from the installer script.

Under each download button, `InstallCommand` shows the Terminal command, `installCommand` in `site.ts`, with a button that copies it. Where the browser won't allow copying, the button selects the command instead. The command runs `public/install.sh`, see [releasing.md](releasing.md#the-terminal-installer). `download/route.ts` answers it with a temporary redirect to `downloadUrl` in `site.ts`, `Dalliance.dmg` on the latest release of the public `amirhesham65/dalliance-releases`, so the URL always serves the newest version. See [releasing.md](releasing.md). The redirect is temporary, not permanent, so moving the installer only means changing `downloadUrl`. `robots.ts` disallows `/download`. The config also sets `nosniff`, `DENY` framing, a strict referrer policy and a permissions policy on every route.

## Analytics

`layout.tsx` renders `<Analytics />` from `@vercel/analytics/next`, which counts page views without cookies. It only sends data from a Vercel deployment with Web Analytics turned on in the project's dashboard, never from `next dev` or a local `next start`. There are no custom events.

### Download log

This is a stopgap until downloads are counted somewhere better. `download/route.ts` pushes one JSON entry per download onto the `downloads` list in an Upstash Redis store, added from the Vercel Marketplace. It writes in `after()`, once the redirect has gone out, so a slow or failed write never delays the download. Bots are skipped, and so is everything when the Redis variables are unset, which covers `next dev`.

Each entry holds `t` (ISO time), `from`, `country`, `region`, `city`, `referrer`, `browser`, `os` and `device`. `referrer` is the page path when the click came from the site, otherwise only the other site's host. No IP is stored.

The list keeps the newest 10,000 entries, `KEEP` in the route. `LPUSH` and `LTRIM` go in one `MULTI`/`EXEC` transaction, Upstash's `/multi-exec`, so the list never grows past the cap, even between the two commands. The privacy page states the cap, so change both together.

The website has no test runner, so the route has no test. The transaction was checked by pointing the Upstash client at a local server: it sends `[["lpush","downloads",...],["ltrim","downloads",0,9999]]` to `/multi-exec`.

The Redis store is `dalliance-downloads`, on Upstash's free plan. To read the log, use the Data Browser in the Upstash console, or pull the variables with the Vercel CLI and call the REST API with the read-only token:

```bash
vercel link --yes --project dalliance
vercel env pull .env.local --yes
(set -a; . ./.env.local; set +a; curl -s -H "Authorization: Bearer $KV_REST_API_READ_ONLY_TOKEN" "$KV_REST_API_URL/lrange/downloads/0/-1")
```

`.env.local` holds the store's tokens, so it must stay out of git.

The log only sees clicks that go through the site. Anyone with the releases repo's link can download the installer without it.

## Design

The site shares its palette and type with the app, so the page and the screenshots match. Both websites, dalliance.io and the cloud site in `apps/cloud`, take their brand from `packages/brand`, `@dalliance/brand`:

| File | Holds |
| --- | --- |
| `theme.css` | The palette, the Tailwind `@theme`, base styles and hatching. Each site's `globals.css` imports it first |
| `ui.ts` | Class strings for the shared grammar: `sheet`, `gutter`, `label`, the buttons, `headline`, `wordmark` and the rest |
| `brand.ts` | The name, the author, the website's URL and the paper colours for the browser chrome |
| `mark.ts`, `Mark.tsx` | The mark's squares, and the component that draws it |

The package has no build step. Both Next apps list it in `transpilePackages`, and `theme.css` has `@source "."` so Tailwind scans `ui.ts` for classes. A change there changes both sites, so check the cloud site's sign-in page too.

`theme.css` copies the app's light and dark colours from `apps/desktop/src/index.css` into its own tokens: `--paper`, `--ink`, `--hairline`, `--brand` and the rest. Utilities read them through `@theme`, so they flip with the system theme without `dark:` on every class. When you change an app colour that the sites show, change it in both files.

Every page follows one grammar: a ruled sheet of warm paper, hairline bands, and short uppercase labels in a 200 px left margin. `Band` in `Chrome.tsx` draws one section. Keep band labels to one line. Shared class groups are in `@dalliance/brand/ui`, so a change to the gutter or the button happens once.

The masthead centres the headline over a live demo: a working miniature of the app, `Demo` in `src/components/demo/`. It draws the app's window, sidebar and notebook in the app's own palette, light and dark, which `globals.css` copies from `apps/desktop/src/index.css` under `.demo`, so change both together. It opens on a finished survival cell, rendered on the server, so the page shows the product before any script runs. A visitor can:

- Click an underlined guess and pick another reading: survival measured from randomisation or first dose, in all patients, those over 65 or stage III, compared with a log-rank or Wilcoxon test. The cell reruns with its steps, and the answer, chart and code change. The popover says that in the app you type any correction.
- Switch a cell to its Code tab.
- Run a suggested next prompt: an adjusted hazard ratio, or early stops by reason, where the agent first asks whether to count the patients who switched arms by intention to treat or per protocol, and the answer changes with the reply.
- Type a prompt in the empty cell at the end. The demo runs its three prompts when the words match one; anything else gets a line saying the demo only runs those, with a download link, `?from=demo`.

Nothing calls a model. Runs are scripted, and every number comes from `src/components/demo/data.json`, which `scripts/demo-data.py` computes with pandas and lifelines from the same generated trial as the desktop app's `?demo&hero` notebook, plus dose dates, early stops and arm switches from its own seed. Change the data there and rerun it: its docstring says how. Charts are SVG drawn in the kernel's matplotlib style, light or dark with the visitor's theme like the app's charts. Their colours are the `--chart-*` variables on `.demo` in `globals.css`, copied from `CHART_THEMES` in `packages/shared/src/chart-theme.ts`, so change both together. They switch to a narrower drawing under 520 px so their text stays readable on a phone. The window has a fixed height, and its notebook only scrolls once the visitor clicks or tabs into it, so a wheel passing over the hero scrolls the page. A mouse leaving the window, a click or tap outside it, or Escape hands the wheel back; on touch screens leaving doesn't count, since a finger lifting fires it. A wheel over the window before that shows a short "Click to scroll the notebook" note, and the window gets a ring while it scrolls. A new cell still scrolls into view in the notebook either way. With reduced motion, steps still play but quickly, and nothing animates. There are no analytics events, as the privacy page says.

## Preview page

`/v2` is a second take on the home page, in a different visual language: a flat grey canvas, Manrope for text, Geist Serif for every heading, the statement and both wordmarks, big centred headings, black pill buttons and rounded grey tiles, instead of the ruled sheet. It reuses the live `Demo` and the posts, and links from no other page. Its metadata sets `noindex`, and the sitemap leaves it out, so search engines keep to `/`.

It's written for researchers who don't code, life scientists first, so it avoids developer words (no `.ipynb` internals, kernels, error names or Terminal commands) and leads with two promises: results you can rerun, and exactly what leaves the Mac. In order: the hero ("You do the analysis. Dalliance writes the code.") and the demo, with a caption row of three promises under the demo window inside its grey stage (`TrustStrip`), then the statement, How it works (`Showcase`), Reproducible, Careful, Privacy, example prompts by field, Versus ("Coding agents write software. Dalliance answers questions.", a table of Dalliance next to Claude Code and Codex, under their marks in the muted text colour: `ClaudeLogo mono` and `OpenAILogo`. It argues for Dalliance by saying what using them is like for a researcher, never what they can't do, since both run code and edit notebooks too; keep every line true of both), Pricing (the price as a statement on the left, what it includes on the right, with the Claude, Gemini and GPT marks), the FAQ, the posts and the closing call. The download buttons are `v2-bar`, `v2-hero`, `v2-pricing`, `v2-end` and `v2-footer`.

Every claim on it has to hold for the app on this branch. The Privacy band is one diagram: the Mac, the line out of it, and the model inside a Dalliance Cloud panel, which carries a Zero data retention badge and turns green when `site.zeroDataRetention` is on; and the Where does my data go answer in the FAQ lists what crosses it. That list comes from the harness: variables with their columns, at most 15 rows of a printed table, charts as images, and files the agent opens (see [agent-harness.md](agent-harness.md)). Reproducible draws on Verify, pins and the record of how a cell was made (see [notebook-model.md](notebook-model.md)). Pricing comes from the Pro plan's settings in Convex: $19.99 a month and `POLAR_PRO_CREDITS=1000` at the default 100 credits a dollar (see [billing.md](billing.md)). Change the page when any of those change. Pricing names the credits, not their dollar value, and leaves Polar out. The support address is `site.supportEmail`, `support@dalliance.io`, shown in Pricing, the patient data answer in the FAQ and the footer, so that mailbox has to exist before the page ships.

**Zero data retention is behind one switch.** `site.zeroDataRetention` in `src/lib/site.ts` decides whether the trust strip, the Privacy band and the data answer in the FAQ claim it. It's `true`, but production doesn't do it yet: the cloud site still runs with `ZERO_DATA_RETENTION=off` on a Hobby team (see [deploying.md](deploying.md#the-vercel-project)). Move the team to Pro and remove that variable before a page with the claim ships, or set the switch to `false`. The model card in the Privacy band and the Pricing section show the Claude, Gemini and OpenAI marks from `src/components/v2/ModelLogos.tsx`. After them the Privacy card has `MoreMakers`, small marks for Qwen, Grok, Llama, Mistral, DeepSeek and Kimi and the words "and more", and Pricing has `MoreMakersChip`, a "+15 more" chip that opens every other maker on hover or focus. The cloud's model list is live (any model with a zero-data-retention provider that reads images, from the gateway), so the chip's count comes from `ALL_MORE`, the 15 makers beyond the big three on 2026-11-28: update that list when the gateway's changes. Single-colour marks are inline in the text colour; colour ones are files in `public/makers/`.

Geist Serif comes from the `geist` package, imported from `geist/font/serif/variable` so only the one file preloads. It has a single weight, so text set in it stays at 400 rather than a synthesised bold. Its tokens (`--v-canvas`, `--v-tile`, `--v-ink` and the rest) live on `.v2` in `globals.css`, with a dark set under `prefers-color-scheme`, so nothing outside the page changes. Mockups inside its tiles use the app's `.demo` palette, like the hero. Numbers in them come from `demo/data.json`. Motion: the hero lands in one sequence on load, under a second: its mark builds itself, the sixteen squares growing in along a diagonal from the top left (`BigMark assemble`, `.v2-assemble`), then the pill fades in, each headline line rises 8px as a 4px blur clears (`.v2-rise`, 350ms and 470ms in), and the subhead and download button fade in (`.v2-fade`). The delays are inline on each element. Then the example prompts scroll as a marquee, the statement's twelve cards drift past at three depths (near ones bigger and faster, far ones smaller, fainter and slower), while its second sentence inks in a word at a time as it nears the middle and its first drifts up and fades as it leaves (`.v2-float`, `.v2-ink`, `.v2-away`, all CSS scroll timelines where the browser supports them), and the feature row advances every few seconds while on screen, with a pause button. With reduced motion, none of it moves on its own.

## Blog

Posts live in `src/content/blog`, one `.mdx` file each. The file name is the slug: `first-post.mdx` is served at `/blog/first-post`. Use lowercase words joined by hyphens; `blog.ts` fails the build on any other name.

Each post opens with YAML frontmatter:

| Field | Needed | Meaning |
| --- | --- | --- |
| `title` | Yes | The headline, the page title and the social card |
| `description` | Yes | The line under the headline, and the summary on the index, in the feed and in search results |
| `date` | Yes | The day it was published, as `YYYY-MM-DD`. Posts sort newest first |
| `updated` | No | The day it last changed in a way worth telling search engines, as `YYYY-MM-DD`. Defaults to `date`. Sets `dateModified`, `article:modified_time` and the sitemap date |
| `author` | No | Defaults to `site.author` |
| `draft` | No | `true` shows the post under `next dev`, marked Draft and `noindex`, and leaves it out of production builds, the sitemap and the feed |

`blog.ts` checks the frontmatter when the site builds and fails with the file's name if a field is missing or mistyped, so a broken post never ships half-rendered.

A cover image can't go in the frontmatter, since it has to be imported. Put the files in a folder named after the post and export it below the frontmatter:

```mdx
import light from './first-post/cover-light.webp'
import dark from './first-post/cover-dark.webp'

export const cover = { light, dark, alt: '…' }
```

`CoverImage` draws it across the sheet under the masthead, loading first since it's the largest thing above the fold. `dark` is optional; when it's there, a dark page shows it and only it loads. `blog.ts` checks the cover's shape and alt text too.

Sources are GFM footnotes: `[^1]` in the text and `[^1]: …` at the end. They collect under a Sources label at the bottom of the post, each with a link back. `remarkRehypeOptions` in `next.config.ts` names that heading. MDX only hands elements with a place in the source to `mdx-components.tsx`, and the footnotes' `<section>` and heading have none, so `[data-footnotes]` in `globals.css` styles those two; the calls, the list and its paragraphs go through the component map as usual.

`@next/mdx` compiles the posts, wrapped around the config in `next.config.ts`. Its plugins are `remark-gfm` for tables, `remark-frontmatter` and `remark-mdx-frontmatter` to read the frontmatter as a `frontmatter` export, and `rehype-slug` to give each heading an id for links. Turbopack can't take plugin functions, so they're named as strings. `@next/mdx` is pinned to the same version as `next` in the catalog; bump them together.

`src/mdx-components.tsx` styles each Markdown element in the site's type: Source Serif headings, Inter prose, JetBrains Mono code. A post sits in the band grid, with its date and author in the 200 px margin. Fenced `python` blocks get the live demo's highlighter, `Python` in `demo/Python.tsx`, in the app's code colours from `.demo` in `globals.css`; other languages stay plain. Markdown images load as plain images. For a screenshot, import the light and dark captures at the top of the post and use `<Figure src={light} dark={dark} alt="…" caption="…" />`, which resizes them through `next/image` and shows the dark one on a dark page.

Every post is built ahead of time: `generateStaticParams` lists them, and `dynamicParams = false` makes any other slug a 404. Each post gets a social card, `socialCard()` with the post's title and description in place of the headline and tagline. `blog/rss.xml` is an RSS 2.0 feed of titles and descriptions, linked from the index and from each page's `<head>`. The sitemap lists `/blog` and each published post.

The header links the blog from 600 px up; on a phone there's no room beside the download button, so only the footer does. The home page's From the blog band, `LatestPosts`, lists the three newest posts, the first with its cover, and disappears when there are none.

### Search

Every page has a canonical URL, a description, Open Graph and Twitter tags, and a social card. Metadata merges shallowly, so a page that sets `openGraph` or `alternates` restates the whole block. `feedAlternate` in `blog.ts` puts the feed in every page's `<head>`; a page that sets its own `alternates` spreads it in again.

Structured data, through `jsonLdScript()` in `seo.ts`:

| Page | Types |
| --- | --- |
| Home | `WebSite`, `Organization` (the publisher, with the mark from `apple-icon.tsx` as its logo) and `SoftwareApplication` |
| `/blog` | `Blog`, listing each published post |
| A post | `BlogPosting`, with the cover and the social card as images, and a `BreadcrumbList` from the home page through the blog |

A post's page is one `<article>`, from the headline through the sources. The sitemap dates each post by `updated`, and moves the home page and `/blog` to the newest post's date, since both list it. The privacy page's date in `sitemap.ts` matches the one the page shows, so change both together.

## Screenshots

`src/assets/shots/` holds seven scenes, each as `<scene>-light.png` and `<scene>-dark.png`, at 3200 by 2000. `hero` is the screenshot in the page's structured data. The reel on the home page and the repo README use the other six.

To recapture:

1. Build the renderer and serve it with `vite preview`. See [development.md](development.md#looking-at-the-ui-without-electron).
2. Open `/?demo` in a 1600 by 1000 window at 2x, once in light mode and once in dark. For `hero`, open `/?demo&hero` instead.
3. Capture each scene:

| Scene | What's on screen |
| --- | --- |
| `hero` | `Survival analysis.ipynb` in `REGIMEN-2 Trial`, opened on the Kaplan-Meier cell with its chart |
| `answer` | The "Median survival and 2-year survival by arm" cell |
| `ask` | The last cell after pressing Run, with the agent asking how to count patients who switched arms |
| `guess` | An underlined assumption being corrected |
| `code` | That cell's Code tab |
| `history` | The History pane, Cmd+3 |
| `models` | The model picker open |

The demo notebooks live in `apps/desktop/src/dev/demo.ts`: `sampleNotebook()` for the reel, `heroNotebook()` for the hero. Change them there if a scene needs different data. The hero's numbers, tables and chart came from running its cells on the real kernel against a generated `patients.csv`. The chart is saved as `src/dev/hero-chart.png`, so if you change that cell's code, rerun it and replace the file, and the cell's `width` and `height` with the ones the kernel sent.

## Privacy page

The privacy page lists what the site counts through Vercel Web Analytics and what the download log records, what the app keeps on the user's Mac, and what goes with a model request, and says the app sends no telemetry. Update it in the same change if any of that stops being true, for example if you add a field to the download log, custom analytics events, or telemetry in the app. Model requests go through Dalliance Cloud with zero data retention, see [cloud.md](cloud.md#zero-data-retention).

The site doesn't link to the source or call the app open source: the repo is private.
