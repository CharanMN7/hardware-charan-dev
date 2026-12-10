# Astro + Cloudflare migration: readiness notes

Written 8 Dec 2026, before any migration code, from the `main` branch of
`CharanMN7/hardware-charan-dev` (one commit, `de569aa`). The port results
are in their own section below.

## Where the site stands today

- **It is not live.** `hardware.charan.dev` has no DNS record (charan.dev's
  nameservers are Namecheap's). The Vercel URL `hardware-charan-dev.vercel.app`
  returns `402 DEPLOYMENT_DISABLED`, and so do `charan.dev` and
  `business.charan.dev`.
- **Nothing is indexed.** A `site:hardware.charan.dev` search returns no
  pages, so there are no rankings or backlinks to protect yet. What we keep is
  the URL structure, the metadata and the speed, so the first indexing goes well.

## Current stack

- Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui (new-york, zinc),
  `@inkform/framework` 0.3.0 for MDX blog loading and rendering.
- Vercel Analytics and Speed Insights.
- `next/font` Inter, self-hosted at build time.
- Supabase auth scaffold (login, register, forgot/reset password, `/api/callback`,
  a `middleware.ts` gate) protecting a dashboard that renders only the word
  "Dashboard". The Upstash rate limiter is unused (its key prefix says
  `@clndr`, so it was copied from another project).

## Routes to keep, one for one

| URL | Source | Content |
| --- | --- | --- |
| `/` | `app/(public)/page.tsx` | Hero, Instagram link, 7-slide placeholder carousel (Embla) |
| `/blog` | `app/(public)/blog/page.tsx` | Magazine layout of all posts |
| `/blog/<slug>` | `app/(public)/blog/[slug]/page.tsx` | MDX post, prerendered via `generateStaticParams` |
| `/resources` | `app/(public)/resources/page.tsx` | Link lists from a TS array |
| `/projects` | `app/(public)/projects/page.tsx` | "Coming soon" |

Posts (all `status: published`, no custom MDX components used):

- `/blog/my-starting-point` (2026-01-15)
- `/blog/learning-electronics-hardware` (2026-01-20)
- `/blog/day-1-of-learning-hardware-choosing-a-path` (2026-01-25)

Auth routes (`/login`, `/register`, `/forgot-password`, `/reset-password`,
`/dashboard`, `/api/callback`) are scaffold only; see open questions.

## SEO the site has now (must carry over)

- Site title and description in the root layout.
- Per-page `title` + `description` on `/blog`, per-post `title`,
  `description`, Open Graph title/description/image.
- Every public page prerendered to static HTML.
- `lang="en"`, favicon set, apple-touch-icon, web manifest.
- Heading text and `sr-only` descriptive copy on the home page.

## SEO gaps to fix during the move (not present today)

- No `sitemap.xml`, `robots.txt`, canonical URLs or RSS feed.
- No `og:url`, `og:type`, Twitter card tags or site-wide default OG image.
- No JSON-LD (`WebSite`, `Person`, `BlogPosting`).
- Post dates are not in `<time datetime>` or `article:published_time`.
- `site.webmanifest` says "AI with Charan".
- Every page has the site name as `<h1>` in the header, and blog posts add a
  second `<h1>` for the title.
- Cover images and carousel slides are `placehold.co` placeholders, with
  `alt=""` on covers.

## Performance baseline

Measured 8 Dec 2026: `next build` + `next start` on this Mac, Lighthouse 12,
mobile preset. Weights are the files each page's HTML loads, gzipped at level 9.

| Page | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | JS gz | CSS gz | HTML gz |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 95 | 96 | 96 | 100 | 0.9 s | 3.0 s | 10 ms | 0 | 205 KB (13 files) | 16 KB | 9 KB |
| `/blog` | 91 | 100 | 96 | 100 | 1.4 s | 3.5 s | 50 ms | 0 | 198 KB | 16 KB | 8 KB |
| `/blog/my-starting-point` | 95 | 100 | 96 | 100 | 0.9 s | 2.9 s | 10 ms | 0 | 198 KB | 26 KB | 8 KB |
| `/resources` | 97 | 100 | 96 | 100 | 0.9 s | 2.6 s | 10 ms | 0 | 196 KB | 16 KB | 8 KB |
| `/projects` | 98 | 100 | 96 | 100 | 0.9 s | 2.5 s | 10 ms | 0 | 196 KB | 16 KB | 6 KB |

- Best Practices 96 everywhere: `/_vercel/insights` and `/_vercel/speed-insights`
  404 off Vercel. Not a real defect, and they go away with Vercel's scripts.
- Home accessibility 96: the yellow "Learning in progress..." badge text
  (`text-yellow-500`) fails contrast.
- LCP elements are text (the home lead paragraph), so LCP is bound by the
  font and the JS-free first paint, not images.
- Inter: 7 woff2 subsets self-hosted by `next/font`, the latin one preloaded.
- Raw output: `next build` reports every public page as static (○/●); only
  `/api/callback` and the middleware are dynamic.

Targets for the Astro build: Perf, A11y, BP and SEO at 100 or no lower than
this table on every page; 0 KB of JS on `/blog`, posts, `/resources` and
`/projects`; the home page's JS only for the carousel island, if it stays an
island.

## Decisions (8 Dec 2026, Charan)

1. **Auth: delete it.** Remove the Supabase login/register/reset pages,
   `/dashboard`, `/api/callback`, `middleware.ts`, `utils/supabase`,
   `supabase/`, the Upstash rate limiter and their env vars. If the site ever
   needs a database, use Neon.
2. ~~**Hosting: Cloudflare Pages**, with a CNAME for `hardware.charan.dev` at
   Namecheap. charan.dev's DNS stays where it is.~~ **Superseded 10 Dec
   2026:** an assets-only Cloudflare Worker built by Workers Builds, with
   `hardware.charan.dev` as a custom domain in `wrangler.jsonc`.
   charan.dev's DNS moves to Cloudflare once, during the charan.dev
   go-live. See "Hosting (10 Dec)" below.
3. **Port first, redesign after.** PR 1 is a faithful Astro port of today's
   look, so SEO and speed can be compared one for one. Charan has the redesign
   idea and will brief it once the port is merged. That is a separate PR to
   `main`, not stacked on the port.
4. **Blog: Inkform's own blog**, not Astro's MDX pipeline. Changes Inkform
   needs go to `inkform-dev/framework` as their own PRs, released before the
   site depends on them.

## Port results (8 Dec 2026, branch `astro-cloudflare-pages`)

Measured the same way as the baseline: `astro build` + `astro preview` on
this Mac, Lighthouse 12, mobile preset.

| Page | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | JS gz | CSS gz | HTML gz |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 100 | 100 | 100 | 100 | 1.1 s | 1.4 s | 20 ms | 0 | 7.3 KB (carousel) | 6.4 KB | 5.4 KB |
| `/blog` | 100 | 100 | 100 | 100 | 0.8 s | 1.6 s | 0 ms | 0 | 0 | 6.4 KB | 4.8 KB |
| `/blog/my-starting-point` | 100 | 100 | 100 | 100 | 0.9 s | 1.5 s | 0 ms | 0 | 0 | 12.8 KB | 5.2 KB |
| `/resources` | 100 | 100 | 100 | 100 | 0.8 s | 1.4 s | 0 ms | 0 | 0 | 6.4 KB | 4.5 KB |
| `/projects` | 100 | 100 | 100 | 100 | 0.8 s | 1.4 s | 0 ms | 0 | 0 | 6.4 KB | 3.8 KB |

- Every head tag the old site had is kept: titles, descriptions, post OG
  title/image. Added: canonicals, `og:url`/`og:type`, Twitter cards,
  `article:published_time`/`article:tag`, JSON-LD, sitemap, robots.txt, RSS.
- Screenshots against the old site (1280 px and 390 px): home, resources
  and projects are pixel-identical except the badge text, now
  `text-yellow-700` for contrast. `/blog` lists posts newest first, as
  intended (the old site couldn't read the dates, so it showed file order
  and no date on posts). Post bodies use Inkform 0.8's prose spacing.
- Inter: one preloaded latin woff2 (was seven subsets declared, one
  preloaded), with a metric-matched Arial fallback.
- Not checked yet: the Pages preview itself, including `/blog/` redirecting
  to `/blog` and the `_headers` rules.

## Target architecture

- **Astro 7, fully static output** (`output: 'static'`). No adapter is needed
  for static pages.
- **Blog through `@inkform/astro`** (0.2.0, needs `@inkform/framework`
  0.8.0; the site is on 0.3.0 today). Posts stay in `content/blog/*.mdx`
  with the same frontmatter and slugs. The framework's MDX pipeline
  (remark-gfm, remark-directive, rehype-slug, rehype-pretty-code/Shiki) and
  component kit render at build time; the browser gets HTML and no React.
- **Zero JavaScript by default.** Header, footer, blog, resources and projects
  become `.astro` components. React (`@astrojs/react`) only for islands that
  need state; candidates: the home carousel (or replace it with CSS
  scroll-snap and no JS) and a theme toggle if we add one.
- **Tailwind v4** via `@tailwindcss/vite`, carrying `globals.css` tokens over.
  shadcn styles reused as Astro components where they are static (Button,
  Badge, Separator); Radix-based ones only inside React islands.
- **Fonts:** Inter via Astro's fonts API or Fontsource, self-hosted, preloaded,
  `font-display: swap`.
- **SEO:** `@astrojs/sitemap`, `@astrojs/rss`, a shared `<Seo>` head component
  (canonical, OG, Twitter, JSON-LD), `robots.txt`, `site` set to
  `https://hardware.charan.dev`.
- **Images:** `astro:assets` (`<Image>`) for local images with width/height
  set, AVIF/WebP, lazy below the fold.
- **Analytics:** Cloudflare Web Analytics in place of Vercel Analytics and
  Speed Insights.
- **Node 22.23.4+** (Astro 7 requires it; the default shell has Node 20.17).
  Pin with `.nvmrc`.

## What Inkform needs first

`@inkform/astro` 0.2.0 is built around docs. As it stands it can't serve
this site's blog:

- It throws at config time without `content/docs/docs.json`.
- Blog routes are injected at `<base>/blog` and rendered inside Inkform's
  docs `Layout` (top nav, docs shell), not the site's own header and footer.
- With `base: '/'` its catch-all `/[...slug]` would sit beside the site's
  own pages.
- Its exports are only `.` and `./themes/galley.css`; the renderer
  (`PageRenderer.mdx`) and the blog loader are internal.

Proposed Inkform PR (shape to settle while building it):

- Let the integration run with no docs (for example `docs: false`), injecting
  no docs catch-all and not requiring docs.json.
- Export a small public API so a site renders posts inside its own layout,
  e.g. `@inkform/astro/blog`: `getBlogPosts()` (published, sorted, same
  `BlogPost` shape as the framework) and `renderPost(post)` returning
  `{ html, css }`, or an `<InkformPost>` component that outputs the
  `.fw-prose` body only.
- Keep `llmsTxt` and Pagefind working for blog-only sites, or make them
  opt-in there.
- Tests in `packages/astro`, a CHANGELOG entry, a minor release (0.3.0).

## Hosting (10 Dec): Cloudflare Workers with static assets

Charan's 10 Dec plan, shared across charan.dev, business.charan.dev and this
site (reference: CharanMN7/charan-final-boss#7):

- An assets-only Worker (`wrangler.jsonc`, no `main`): every request is a
  free static request. Workers Builds runs `npm run build` and
  `npx wrangler deploy`; Node comes from `.nvmrc`.
- `routes: [{ pattern: "hardware.charan.dev", custom_domain: true }]`.
  Go-live order: charan.dev zone active on Cloudflare → delete the old
  `hardware` CNAME → connect the repo in Workers Builds.
- The old Next build, tested 10 Dec with `next start`: trailing-slash URLs
  308 to the clean URL, `.html` and `/index` paths 404, unknown paths 404,
  `/_next/static/*` cached immutable. The Worker matches that with
  `html_handling: "drop-trailing-slash"`, 308 rules in `public/_redirects`,
  `not_found_handling: "404-page"` and `/_astro/*` immutable in
  `public/_headers`. One difference: `.html` URLs redirect to the clean URL
  instead of 404ing.
- No scheduled rebuild: posts are MDX in this repo, so a new post is a
  commit and deploys on push.
- Trailing slashes: two generic rules (`/:a/`, `/:a/:b/`) 308 any path,
  unknown ones included, with the query kept, as Next did (aligned with
  business.charan.dev and charan.dev on 10 Dec). `public/_headers` also sends
  `X-Robots-Tag: noindex` on `https://:version.:subdomain.workers.dev/*`.
- Verified 10 Dec with `npm run cf:preview` (wrangler dev): every page 200;
  known and unknown trailing-slash URLs (`/blog/?utm_source=x`, `/nope/?ref=abc`,
  `/blog/nope/`) 308 to the clean URL with the query kept; `.html` and `/index` 307 to the clean URL; `/nope`, `/nope/`,
  `/blog/nope` 404 with the 404 page (noindex); `/_astro/*` CSS, JS and font
  `public, max-age=31536000, immutable`; security headers on every response;
  `_headers`/`_redirects` not served. `npx wrangler deploy --dry-run` passes
  (28 files, no bindings). Page HTML unchanged (same asset hashes).

## Hosting: Cloudflare Pages vs Workers (8 Dec, superseded)

- Cloudflare now recommends Workers static assets for new projects and keeps
  Pages in maintenance. The Astro Cloudflare adapter deploys to Workers only.
- For a fully static site that doesn't matter: Pages serves `dist/` with no
  adapter, and static requests are free on both.
- **Domain:** charan.dev's DNS is at Namecheap. Pages accepts a subdomain on
  outside DNS with a CNAME to `<project>.pages.dev`. Workers custom domains
  need the zone on Cloudflare, which would mean moving all of charan.dev's DNS.
- Pages config: build `npm run build`, output `dist`, `NODE_VERSION=22.23.4`.
  `_headers` for long cache on `/_astro/*` and security headers; `_redirects`
  if any URL changes.

## Order of work

1. Inkform PR to `inkform-dev/framework` (blog-only mode + public blog API),
   merged and released.
2. Site PR to `CharanMN7/hardware-charan-dev`: Astro 7 port of today's look,
   auth removed, SEO gaps above fixed, `_headers`, `.nvmrc`, README and
   AGENTS.md updated. Verified against the baseline from `astro build`
   output and `astro preview`.
3. Charan (10 Dec plan): with charan.dev's zone active on Cloudflare,
   delete the old `hardware` CNAME, then import the repo in Workers Builds
   (build `npm run build`, deploy `npx wrangler deploy`). The custom domain
   comes from `wrangler.jsonc`. Turn on Web Analytics.
4. Lighthouse on the live URL against the baseline; submit the sitemap in
   Search Console.
5. Redesign PR from Charan's brief.

## Still open

- Who creates the Cloudflare Pages project and adds the Namecheap CNAME
  (needs Charan's Cloudflare login; `wrangler` isn't installed here).
- Real images for the carousel and post covers (all `placehold.co` today).
  The port keeps them as they are unless Charan supplies real ones.

## Verification checklist for the migration PR

- Every URL in the route table returns 200 from `dist/` and on the preview.
- Titles, descriptions, OG tags match or improve on today's for every page.
- `sitemap-index.xml`, `robots.txt`, `rss.xml` valid.
- Lighthouse (mobile) on the Pages preview: Performance, Accessibility,
  Best Practices and SEO at or above the baseline above.
- JS shipped per page at or below the baseline (target: 0 KB on text pages).
