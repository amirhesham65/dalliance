# The website

`apps/web` is dalliance.io: a home page, a blog, a privacy page, a 404, and a route that logs each download and redirects to the latest installer. It uses Next.js 16 with the App Router and Tailwind v4, and has no client data fetching. Blog posts are MDX files, see [Blog](#blog). It's written for researchers who don't code, life scientists first. See [Design](#design) and [Home page](#home-page).

```bash
pnpm --filter @dalliance/web dev     # http://localhost:3100
pnpm --filter @dalliance/web build
pnpm --filter @dalliance/web start   # serve the build on 3100
```

## Layout

```
src/app/
  page.tsx               the home page: hero, live demo, sections, structured data
  blog/page.tsx          the blog's index
  blog/opengraph-image.tsx, blog/twitter-image.tsx   the index's social card
  blog/[slug]/           a post: page.tsx, and its social cards in opengraph-image.tsx and twitter-image.tsx
  blog/rss.xml/route.ts  the feed
  privacy/               the privacy page, and its social cards
  download/route.ts      logs the download, then redirects to the installer
  api/consent/route.ts   the cookie banner's answer: sets or removes the attribution cookie, see Attribution
  not-found.tsx          404
  layout.tsx             fonts, metadata, viewport colours, the skip link
  globals.css            the site's palette and base styles, the live demo's palette, and every animation
  sitemap.ts, robots.ts, manifest.ts
  icon.svg, apple-icon.tsx, favicon.ico
  opengraph-image.tsx, twitter-image.tsx   both render socialCard()
public/
  install.sh             the Terminal installer, served at /install.sh. See releasing.md
  makers/                colour marks of model makers, for the home page
src/content/blog/        the posts, one .mdx file each, with a folder per post for its images
src/mdx-components.tsx   how Markdown renders in a post
src/components/
  site/ui.tsx            what every page shares: Nav, Footer, Shell, PageHeader, Platforms, BigMark
  site/styles.ts         the type and layout class strings
  site/Download.tsx      the download button, which names the visitor's system
  site/ModelLogos.tsx    the Claude, Gemini, OpenAI and other makers' marks
  home/Sections.tsx      the home page's sections, from the trust strip to the closing call
  home/Showcase.tsx      How it works: the feature carousel
  demo/                  the live demo in the hero: Demo.tsx, its charts, its Python highlighting, and data.json
  CodeBlock.tsx, Figure.tsx, CoverImage.tsx   a post's code blocks, screenshots and cover
src/lib/
  site.ts                copy, the site URL, dates, the support address, the canvas colours and the installers' URLs. Change copy here first
  faqs.ts                the home page's questions, for its FAQ and its FAQPage structured data
  blog.ts                lists and loads posts, and checks their frontmatter
  card.tsx               the 1200 by 630 social card, also drawn for the blog, each post and the privacy page
  seo.ts                 the publisher and the script tag for structured data
src/assets/fonts/        Geist Serif Regular as a TTF, for the social card
src/assets/shots/        two app captures, see Screenshots
scripts/demo-data.py     computes demo/data.json
```

`/v2`, where the home page was previewed before it replaced the old one, redirects permanently to `/`, set in `next.config.ts`.

## Configuration

| Variable | Default | Used for |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://dalliance.io` | Canonical links, sitemap, robots, social cards |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Unset | The Redis store for the download log. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too |

`NEXT_PUBLIC_SITE_URL` is read at build time. `turbo.json` lists it in the build task's `env`, so changing it busts the cache. The Redis pair is only read when `/download` runs, so it stays out of `turbo.json`. `site.ts` and the route read them with `||` rather than `??`, because Vercel lets a variable be set but empty.

Every download button links to `/download`, with `?from=` naming the button, and `?os=` the system it offers: `bar` in the top bar, `hero`, `pricing` and `end` on the home page, `footer` in the footer, `blog` at the end of each post, and `demo` for the link the live demo shows when a visitor types a prompt it can't run. Two come from outside the site: `update` from the app's update banner, and `install` from the installer script.

`download/route.ts` picks an installer, `mac`, `windows-x64` or `windows-arm64`: from `?os=` (`mac` or `windows`) and `?arch=` (`x64` or `arm64`) when a link names them, otherwise from the visitor's system in the user agent. Windows defaults to x64, which also runs on Arm PCs, since browsers don't say which processor a PC has unless asked. It answers with a temporary redirect to that installer in `downloads` in `site.ts`, on the latest release of the public `amirhesham65/dalliance-releases`, so the URL always serves the newest version. See [releasing.md](releasing.md). The redirect is temporary, not permanent, so moving an installer only means changing `downloads`. The app's update banner links `/download?from=update`, so on Windows it gets the Windows installer by the user agent.

`Download` in `components/site/Download.tsx` is the button. The server renders "Download for Mac" with the Apple logo; as the page hydrates, a Windows visitor's button turns into "Download for Windows" with the Windows logo, through `useSyncExternalStore`, so there's no hydration mismatch. Under the hero's and the closing call's buttons, `Platforms` in `components/site/ui.tsx` links each installer by name (Mac, Windows x64, Windows Arm), for anyone on another system or an Arm PC. The footer links Mac and Windows too. `robots.ts` disallows `/download`. The site doesn't show the Terminal install command; see [releasing.md](releasing.md#the-terminal-installer) for what that means until releases are notarized. The config also sets `nosniff`, `DENY` framing, a strict referrer policy and a permissions policy on every route.

## Analytics

`layout.tsx` renders `<Analytics />` from `@vercel/analytics/next`, which counts page views without cookies. It only sends data from a Vercel deployment with Web Analytics turned on in the project's dashboard, never from `next dev` or a local `next start`. There are no custom events.

### Attribution

Which links bring visitors and sign-ups, counted without a third party, and only kept with the visitor's consent. The pure rules are in `packages/shared/src/attribution.ts`, tested there, since the website has no test runner: `landingSource()`, `sanitizeSource()`, `consentOf()` and `withSource()`.

**The source.** `?ref=` (short channel codes: `li` LinkedIn, `bx` Bluesky, `x`, `rd` Reddit), else `utm_source`, else the referring site's host without `www.`, ignoring Dalliance's own hosts. Sanitized strictly: lowercase, only `a-z`, `0-9`, `.`, `_` and `-`, at most 32 characters; an empty result is no source.

**The banner.** `CookieBanner` in `components/site/CookieBanner.tsx`, rendered by `layout.tsx` on every page, asks once: "One cookie, if you agree", with Accept and Decline as two identical pill buttons. Nothing is pre-chosen. It's a small card in the bottom corner, not a modal: the page stays usable, nothing is blocked, and it takes no focus on load. It has a labelled region, plain buttons reachable by keyboard, and no animation, so reduced motion has nothing to stop. "Cookie settings" in the footer's Information group and on the privacy page opens it again and moves focus to it, so the answer can be changed any time. It renders nothing on the server and until the browser has read the consent cookie, so it never flashes.

**What's stored, and when:**

| State | On the device | Server side |
| --- | --- | --- |
| Before an answer | The landing's source in `sessionStorage` (`dalliance_ref`), this tab only, gone when it closes. No cookie | A `/download` click in the same visit carries it as `?ref=`, added to the link by the banner at click time (`withSource()`), so the download log's `source` has it. The account gets nothing: no cookie reaches the cloud site |
| Accept | `dalliance_consent=accepted` for 180 days, and `dalliance_ref=<source>` for 90 days, if there was a source and no `dalliance_ref` yet (first touch wins). The sessionStorage entry is removed | Downloads log the cookie as `source`. A new account records it as `signupSource` |
| Decline | `dalliance_consent=declined` for 180 days. Any `dalliance_ref` is removed, and the sessionStorage entry too | Nothing. A new account is `direct` |

A later landing with a source, once accepted, posts it again; the server keeps the first. Both cookies are set by `POST /api/consent` (`{ choice, source }`), refused for a cross-site request, so `dalliance_ref` can be `HttpOnly`: `Domain=dalliance.io` on dalliance.io and its subdomains so `cloud.dalliance.io`, where sign-in happens, reads it, and no `Domain` on previews and localhost; `Path=/`, `SameSite=Lax`, `Secure`. `dalliance_consent` holds only the answer, is readable by the page, and is strictly necessary: without it the banner would ask on every page.

**Sign-ups.** The cloud site's auth proxy reads `dalliance_ref` only on `GET /api/auth/magic-link/verify`, the request that opens a sign-in link and creates a new account, sanitizes it again, and passes it to Convex in `x-dalliance-signup-source` (`SIGNUP_SOURCE_HEADER`), dropping any value a caller sent. Better Auth's `databaseHooks.user.create.after` in `packages/backend/convex/auth.ts` writes it to the `signups` table, keyed by user id, once; `direct` without one, which covers declining, never answering, and a link opened in another browser. It's never overwritten and never taken from the desktop app, whose requests never open a link. The admin app breaks sign-ups, first model calls and paid conversions down by it, see [admin.md](admin.md#what-the-numbers-mean).

Vercel Web Analytics is cookieless, doesn't read either cookie, and doesn't wait for the banner. The privacy page describes the banner, both cookies, what each answer does, the download log's `source` and the account's `signupSource`, apart from the desktop app's no-telemetry section.

### Download log

This is a stopgap until downloads are counted somewhere better. `download/route.ts` pushes one JSON entry per download onto the `downloads` list in an Upstash Redis store, added from the Vercel Marketplace. It writes in `after()`, once the redirect has gone out, so a slow or failed write never delays the download. Bots are skipped, and so is everything when the Redis variables are unset, which covers `next dev`.

Each entry holds `t` (ISO time), `installer`, `from`, `source`, `country`, `region`, `city`, `referrer`, `browser`, `os` and `device`. `referrer` is the page path when the click came from the site, otherwise only the other site's host. `source` is the visitor's first-touch source from the attribution cookie when they accepted it, otherwise this request's own `?ref=`, `utm_source` or referring host (the banner adds `?ref=` from the tab's session before an answer), or null, see [Attribution](#attribution). No IP is stored.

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

The site speaks to Mac and Windows alike, so its copy says "your computer", never "your Mac". Every page shares one look: a flat grey canvas, Manrope for text, Geist Serif for headings and the wordmark, big headings, black pill buttons, rounded grey tiles and hairline rows. Its tokens (`--s-canvas`, `--s-tile`, `--s-card`, `--s-ink`, `--s-muted`, `--s-line`, the button colours and the shadows) are on `:root` in `globals.css`, with a dark set under `prefers-color-scheme`, and the base layer there sets the body's canvas, colour and font. Classes read them as `bg-(--s-tile)` and the like, so a page flips with the system theme without `dark:` on every class.

`components/site/styles.ts` holds the class strings `serif`, `h1`, `h2`, `wrap`, `band`, `eyebrow` and `pill`. `components/site/ui.tsx` holds what every page shares: `Nav` (sticky, with links into the home page's sections written as `/#how` and so on, so they work from any page), `Footer`, `Shell` (nav, `<main id="main">` for the skip link, footer), `PageHeader` for an inner page's opening, `Platforms` and `BigMark`. The home page lays out its own hero; the blog, a post, the privacy page and the 404 use `Shell`.

`layout.tsx` loads five fonts with `next/font`. Manrope and Geist Serif are the site's. Geist Serif comes from the `geist` package, imported from `geist/font/serif/variable` so only the one file preloads; it has a single weight, so text set in it stays at 400 rather than a synthesised bold. Inter, Source Serif and JetBrains Mono are the app's, for the mockups and code; JetBrains Mono doesn't preload, since no code shows in the first screen.

### The brand package

`packages/brand`, `@dalliance/brand`, is the brand both websites start from:

| File | Holds |
| --- | --- |
| `theme.css` | Tailwind, the `@theme`, the paper, ink and hairline palette copied from `apps/desktop/src/index.css`, base styles and hatching. Each site's `globals.css` imports it first |
| `ui.ts` | Class strings for the cloud site's ruled-sheet grammar (`sheet`, `gutter`, `label`, the buttons, `headline`, `wordmark`), and `focusRing` |
| `brand.ts` | The name, the author, the website's URL and the paper colours |
| `mark.ts`, `Mark.tsx` | The mark's squares, and the component that draws it |

The cloud site in `apps/cloud` uses all of it, so it keeps the ruled sheet of warm paper. dalliance.io takes only Tailwind from `theme.css`, the mark's squares and `focusRing`, and overrides the base styles with its own palette; nothing on it reads the paper, ink or hairline tokens. The package has no build step: both Next apps list it in `transpilePackages`, and `theme.css` has `@source "."` so Tailwind scans `ui.ts` for classes. A change there changes the cloud site, so check its sign-in page. Its `@theme` resets Tailwind's breakpoints to two, `sm` at 600px and `lg` at 1000px, for both sites. `md:`, `xl:` and `2xl:` don't exist there: Tailwind generates nothing for them and says nothing, so a class like `md:grid-cols-2` silently does nothing. Use `sm:` or `lg:`.

The live demo draws the app's window, sidebar and notebook in the app's own palette, light and dark, which `globals.css` copies from `apps/desktop/src/index.css` under `.demo`, so change both together. Mockups in the home page's tiles use the same `.demo` palette, and their numbers come from `demo/data.json`.

### The live demo

The hero sits over a live demo: a working miniature of the app, `Demo` in `src/components/demo/`. It opens on a finished survival cell, rendered on the server, so the page shows the product before any script runs. A visitor can:

- Click an underlined guess and pick another reading: survival measured from randomisation or first dose, in all patients, those over 65 or stage III, compared with a log-rank or Wilcoxon test. The cell reruns with its steps, and the answer, chart and code change. The popover says that in the app you type any correction.
- Switch a cell to its Code tab.
- Run a suggested next prompt: an adjusted hazard ratio, or early stops by reason, where the agent first asks whether to count the patients who switched arms by intention to treat or per protocol, and the answer changes with the reply.
- Type a prompt in the empty cell at the end. The demo runs its three prompts when the words match one; anything else gets a line saying the demo only runs those, with a download link, `?from=demo`.

Nothing calls a model. Runs are scripted, and every number comes from `src/components/demo/data.json`, which `scripts/demo-data.py` computes with pandas and lifelines from the same generated trial as the desktop app's `?demo&hero` notebook, plus dose dates, early stops and arm switches from its own seed. Change the data there and rerun it: its docstring says how. Charts are SVG drawn in the kernel's matplotlib style, light or dark with the visitor's theme like the app's charts. Their colours are the `--chart-*` variables on `.demo` in `globals.css`, copied from `CHART_THEMES` in `packages/shared/src/chart-theme.ts`, so change both together. They switch to a narrower drawing under 520 px so their text stays readable on a phone. The window has a fixed height, and its notebook only scrolls once the visitor clicks or tabs into it, so a wheel passing over the hero scrolls the page. A mouse leaving the window, a click or tap outside it, or Escape hands the wheel back; on touch screens leaving doesn't count, since a finger lifting fires it. A wheel over the window before that shows a short "Click to scroll the notebook" note, and the window gets a ring while it scrolls. A new cell still scrolls into view in the notebook either way. With reduced motion, steps still play but quickly, and nothing animates. There are no analytics events, as the privacy page says.

## Home page

It avoids developer words (no `.ipynb` internals, kernels, error names or Terminal commands) and leads with two promises: results you can rerun, and exactly what leaves the Mac. In order: the hero ("You do the analysis. Dalliance writes the code.", `site.headline`, one sentence per line, with `site.tagline` under it) and the demo, with a caption row of three promises under the demo window inside its grey stage (`TrustStrip`); the statement; How it works (`Showcase`); Reproducible; Careful; Privacy; example prompts by field; Versus; Pricing; the FAQ; the newest posts; and the closing call.

Every claim on it has to hold for the app on this branch:

- **Privacy** is one diagram: the Mac, the line out of it, and the model inside a Dalliance Cloud panel, which carries a Zero data retention badge and turns green when `site.zeroDataRetention` is on. The FAQ's Where does my data go answer lists what crosses the line. That list comes from the harness: variables with their columns, at most 15 rows of a printed table, charts as images, and files the agent opens (see [agent-harness.md](agent-harness.md)).
- **Reproducible** draws on Verify, pins and the record of how a cell was made (see [notebook-model.md](notebook-model.md)).
- **Versus** ("Coding agents write software. Dalliance answers questions.") is a table of Dalliance next to Claude Code and Codex, under their marks in the muted text colour, `ClaudeLogo mono` and `OpenAILogo`. It argues for Dalliance by saying what using them is like for a researcher, never what they can't do, since both run code and edit notebooks too. Keep every line true of both.
- **Pricing** is two cards side by side, stacking on small screens: Starter ($0, "Test Dalliance on your own dataset") and Pro ("For thesis, lab, and paper work"), with a Monthly / Annual switch labelled "Save 17% · 2 months free" over Pro's price, $19.99/mo or $199/yr. The switch is two radio buttons in a `fieldset` and CSS: `has-checked:` styles the chosen option and `group-has-[#billing-monthly:checked]/pricing:` shows the monthly price and hides the annual one. No JavaScript, so the page stays static and the server renders Annual checked; keyboard users move between the two with the arrow keys, and the hidden price is `display: none`, so screen readers read only the shown one. Under the cards, a sub-banner links `mailto:<site.supportEmail>?subject=Lab%20Pack%20Invoice` for 5-seat Lab Packs from $799 a year. The numbers come from `site.pricing` in `site.ts`, which the FAQ's cost answer and the structured data read too, so change prices there once. They must match the Polar products and the credits set on Convex (`POLAR_PRO_CREDITS`, `POLAR_PRO_ANNUAL_CREDITS`, `STARTER_CREDITS`, `ROLLOVER_CAP_CREDITS`, see [billing.md](billing.md)). It names the credits, not their dollar value, and leaves Polar out; the privacy page names Polar.
- **Under the hero's and the closing call's download buttons**, `FreeStart` says "Includes 100 free starter credits. No credit card required. Saved notebooks rerun free forever."
- **Support** is `site.supportEmail`, `support@dalliance.io`, shown in the patient data answer in the FAQ, the footer and the privacy page. That mailbox has to exist before the site ships.

**Zero data retention is behind one switch.** `site.zeroDataRetention` decides whether the trust strip, the Privacy band, the FAQ's data answer, the privacy page, the structured data's feature list and the social card's footer claim it. It's `false`, because the cloud site still runs with `ZERO_DATA_RETENTION=off` on a Hobby team (see [deploying.md](deploying.md#the-vercel-project)), and the pages then say requests go to the provider under its API terms. Set it to `true` only once every call carries the flag: move the team to Pro, remove that variable and check a call first.

The Privacy band's model card and the Pricing section show the Claude, Gemini and OpenAI marks from `components/site/ModelLogos.tsx`. After them the Privacy card has `MoreMakers`, small marks for Qwen, Grok, Llama, Mistral, DeepSeek and Kimi and the words "and more", and Pricing has `MoreMakersChip`, a "+15 more" chip that opens every other maker on hover or focus. The cloud's model list is live (any model with a zero-data-retention provider that reads images, from the gateway), so the chip's count comes from `ALL_MORE`, the 15 makers beyond the big three on 2026-11-28: update that list when the gateway's changes. Single-colour marks are inline in the text colour; colour ones are files in `public/makers/`. The logos come from `@lobehub/icons-static-svg`, see `THIRD_PARTY_NOTICES.md`.

**Motion.** The hero lands in one sequence on load, under a second: its mark builds itself, the sixteen squares growing in along a diagonal from the top left (`BigMark assemble`, `.site-assemble`), then each headline line rises 8px as a 4px blur clears (`.site-rise`, 350ms and 470ms in), and the subhead and download button fade in (`.site-fade`). The delays are inline on each element. Then the example prompts scroll as a marquee (`.site-marquee`); the statement's twelve cards drift past at three depths, near ones bigger and faster, far ones smaller, fainter and slower (`.site-float`), while its second sentence inks in a word at a time as it nears the middle (`.site-ink`) and its first drifts up and fades as it leaves (`.site-away`); the feature row advances every few seconds while on screen, with a pause button; and as the closing block's dotted mark comes into view, starting once about three quarters of it is on screen, it lands square by square along the hero's diagonal, then each square's crosses turn into dots, the questions becoming proof (`.site-cluster`, `.site-cross` and `.site-settle` on each mark's own `--site-mark` view timeline, timed to the mark rather than its block, since the mark sits at the block's bottom). Its rounded panel clips with `overflow-clip` for the same reason as the statement. Each cross has a hidden dot at its place that grows in as the cross turns away, so without the animation the mark keeps its crosses. The statement's motion uses CSS scroll timelines where the browser supports them, and the section clips with `overflow-clip`, never `overflow-hidden`, which would make it a scroll container and freeze them. Cards never start closer than 250px to the right edge, so tablets don't cut them off. With reduced motion, none of it moves on its own.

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
| `samples` | No | Files readers can download to follow along, like `[trial.csv, survival.ipynb]`. See [Sample files](#sample-files) |

`blog.ts` checks the frontmatter when the site builds and fails with the file's name if a field is missing or mistyped, so a broken post never ships half-rendered.

A cover image can't go in the frontmatter, since it has to be imported. Put the files in a folder named after the post and export it below the frontmatter:

```mdx
import light from './first-post/cover-light.webp'
import dark from './first-post/cover-dark.webp'

export const cover = { light, dark, alt: '…' }
```

`CoverImage` draws it rounded under the post's header, loading first since it's the largest thing above the fold, and beside each post on the index. `dark` is optional; when it's there, a dark page shows it and only it loads. `blog.ts` checks the cover's shape and alt text too.

Sources are GFM footnotes: `[^1]` in the text and `[^1]: …` at the end. They collect under a Sources label at the bottom of the post, each with a link back. `remarkRehypeOptions` in `next.config.ts` names that heading. MDX only hands elements with a place in the source to `mdx-components.tsx`, and the footnotes' `<section>` and heading have none, so `[data-footnotes]` in `globals.css` styles those two; the calls, the list and its paragraphs go through the component map as usual.

### Sample files

A recipe post can offer its data and notebook for download. Put the files in `public/samples/<slug>/`, named in lowercase with `.csv` or `.ipynb`, and list them in the post's frontmatter:

```yaml
samples: [trial.csv, survival.ipynb]
```

The post then ends its body with a Sample files list of plain download links to `/samples/<slug>/<file>`. A link to `/samples/...` written in the body renders as a plain `<a download>` too (`mdx-components.tsx`), never a router link. A chart that goes with a post lives beside it, in `src/content/blog/<slug>/`, imported at the top and shown with `<Figure src={chart} alt="…" />`, like a cover. `sampleHref()` in `blog.ts` builds the path. The build fails with the post's name if a listed file is missing from `public/samples/<slug>/` or a name isn't a lowercase `.csv` or `.ipynb`, so a broken link never ships.

`next.config.ts` sets each type's headers on `/samples/<slug>/<file>`: `Content-Type: text/csv; charset=utf-8` or `application/x-ipynb+json`, `Content-Disposition: attachment` so it downloads rather than opens, and `X-Robots-Tag: noindex` so the post ranks rather than the raw file. The site's security headers apply too. The sitemap doesn't list them, and `robots.txt` doesn't block them, since a crawler that may not fetch a file never sees its `noindex`. Other file types under `/samples/` get no special headers, so stick to the two.

`@next/mdx` compiles the posts, wrapped around the config in `next.config.ts`. Its plugins are `remark-gfm` for tables, `remark-frontmatter` and `remark-mdx-frontmatter` to read the frontmatter as a `frontmatter` export, and `rehype-slug` to give each heading an id for links. Turbopack can't take plugin functions, so they're named as strings. `@next/mdx` is pinned to the same version as `next` in the catalog; bump them together.

`src/mdx-components.tsx` styles each Markdown element in the site's type: Geist Serif headings, Manrope prose from the page, JetBrains Mono code, all in the `--s-` palette. A post's body sits in a 680 px column under its header, which holds the date, title, description and author, then the cover. Fenced `python` blocks get the live demo's highlighter, `Python` in `demo/Python.tsx`, in the app's code colours from `.demo` in `globals.css`; other languages stay plain. Markdown images load as plain images. For a screenshot, import the light and dark captures at the top of the post and use `<Figure src={light} dark={dark} alt="…" caption="…" />`, which resizes them through `next/image` and shows the dark one on a dark page. A post ends with the site's headline and a download button, `?from=blog`.

Every post is built ahead of time: `generateStaticParams` lists them, and `dynamicParams = false` makes any other slug a 404. Each post gets a social card, `socialCard()` with the post's title and description in place of the headline and tagline. `blog/rss.xml` is an RSS 2.0 feed of titles and descriptions, linked from the index and from each page's `<head>`. The sitemap lists `/blog` and each published post. The home page's From the blog section, `Articles`, lists the three newest posts and disappears when there are none.

## Search

Every page has a title, a description, a canonical URL, Open Graph and Twitter tags, and a social card. Keep titles within 60 characters and descriptions within 160, which is what search results show: the layout's defaults, `site.title` and `site.description`, are the home page's. Metadata merges shallowly, so a page that sets `openGraph` or `alternates` restates the whole block, and one that sets `openGraph` needs its own `opengraph-image.tsx` and `twitter-image.tsx`, or it loses the inherited card. `feedAlternate` in `blog.ts` puts the feed in every page's `<head>`; a page that sets its own `alternates` spreads it in again.

### Canonical URLs

Each indexed page sets `alternates.canonical` to its own path, a constant string, which `metadataBase` makes absolute: the home page `/` (rendered `https://dalliance.io`), `/blog`, `/blog/<slug>` and `/privacy`. A canonical never carries a query, so `?ref=`, `utm_*` or anything else a visitor arrives with never reaches it; the pages are static, so a request's query can't reach their HTML at all. The layout sets no canonical, because a layout's would reach every page that doesn't set its own, the 404 included, and point it at the home page. The 404 has none, and is `noindex`. A new page sets its own canonical, and restates `types: feedAlternate` beside it.

`pnpm --filter @dalliance/web check:canonicals`, after `next build`, and CI runs it after the build on every pull request. It reads every prerendered page in `.next/server/app` and fails if a page's canonical isn't exactly its own clean URL, or if the 404 has one. `scripts/check-canonicals.mjs` holds it.

The social card, `socialCard()` in `card.tsx`, is the site's look on the light canvas: the mark and name, a Geist Serif headline with one sentence per line, a line under it and a footer. It can't read WOFF2, which is all the `geist` package ships, so Geist Serif Regular is converted once to `src/assets/fonts/GeistSerif-Regular.ttf`; Inter stands in for Manrope. The blog, each post and the privacy page pass their own headline and tagline.

Structured data, through `jsonLdScript()` in `seo.ts`:

| Page | Types |
| --- | --- |
| Home | `WebSite`, `Organization` (the publisher, with the mark from `apple-icon.tsx` as its logo), `SoftwareApplication` (with three `Offer`s from `site.pricing`: Starter at 0, Pro Monthly at 19.99 with a `UnitPriceSpecification` per `MON`, and Pro Annual at 199 per `ANN`, all USD; the feature list and the `hero` screenshot) and `FAQPage`, built from `lib/faqs.ts`, the same entries the FAQ shows |
| `/blog` | `Blog`, listing each published post |
| A post | `BlogPosting`, with the cover and the social card as images, and a `BreadcrumbList` from the home page through the blog |

Each page has one `<h1>`. A post's page is one `<article>`, from the headline through the sources. The sitemap dates the home page and `/blog` by `site.homeUpdated`, or the newest post's date when that's later, since both list it, each post by `updated`, and the privacy page by `site.privacyUpdated`, the date the page shows. Change those dates when the copy changes. The 404 is `noindex`.

## Screenshots

`src/assets/shots/` holds two captures at 3200 by 2000: `hero-light.png`, the screenshot in the home page's structured data, and `answer-light.png` with `answer-dark.png`, which the repo README shows.

To recapture:

1. Build the renderer and serve it with `vite preview`. See [development.md](development.md#looking-at-the-ui-without-electron).
2. Open the page in a 1600 by 1000 window at 2x: `/?demo&hero` for `hero`, light mode; `/?demo` for `answer`, once in light mode and once in dark.
3. For `hero`, capture `Survival analysis.ipynb` in `REGIMEN-2 Trial`, opened on the Kaplan-Meier cell with its chart. For `answer`, capture the "Median survival and 2-year survival by arm" cell.

The demo notebooks live in `apps/desktop/src/dev/demo.ts`: `sampleNotebook()` and `heroNotebook()`. Change them there if a scene needs different data. The hero's numbers, tables and chart came from running its cells on the real kernel against a generated `patients.csv`. The chart is saved as `src/dev/hero-chart.png`, so if you change that cell's code, rerun it and replace the file, and the cell's `width` and `height` with the ones the kernel sent.

## Privacy page

The privacy page lists what the site counts through Vercel Web Analytics, the cookie banner with its two cookies and what each answer does, and what the download log records, what the app keeps on the user's Mac, what the account holds, its `signupSource` included, what goes with a model request and where it goes, the services that handle any of it (Vercel, the model providers, Convex, Polar and Resend), and that the app sends no telemetry. Its model request section follows `site.zeroDataRetention`, and it ends with the support address. Update it in the same change if any of that stops being true, for example if you add a field to the download log, custom analytics events, a new service, or telemetry in the app, and move `site.privacyUpdated` to that day. Model requests go through Dalliance Cloud, see [cloud.md](cloud.md#zero-data-retention).

The site doesn't link to the source or call the app open source: the repo is private.
