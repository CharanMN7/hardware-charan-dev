# Hardware with Charan

A public learning journal for exploring electronics and hardware — blog posts, curated resources, and small projects. A static [Astro](https://astro.build) site, deployed on Cloudflare Pages. The blog is [Inkform](https://github.com/inkform-dev/framework)'s, through `@inkform/astro`.

## Quick start

Needs Node.js 22.23.4 or later (`nvm use` reads `.nvmrc`).

```bash
npm install
npm run dev
```

Open [http://localhost:4321](http://localhost:4321).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the dev server |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run check` | Type-check `.astro` and `.ts` files |

## Project structure

```
content/blog/        # MDX blog posts (Inkform format)
public/              # Icons, manifest, Cloudflare Pages _headers
src/
  pages/             # /, /blog, /blog/<slug>, /resources, /projects, 404, rss.xml, robots.txt
  layouts/           # BaseLayout (head, SEO, font), SiteLayout (header, footer)
  components/        # Seo, Icon, Carousel, blog cards
  data/resources.ts  # The resources page's links
  lib/               # Site facts, shadcn class recipes, icon SVGs
  styles/global.css  # Tailwind v4 and the color tokens
```

Pages ship no JavaScript, except the home page's carousel (Embla, about 7 KB gzipped). Blog posts render at build time.

## Blog

Add posts as `.mdx` files in `content/blog/` with frontmatter:

```yaml
---
title: Post Title
date: 2026-01-15
author: Charan Manikanta Nalla
description: Short summary for SEO and cards.
coverImage: https://placehold.co/1200x675
tags:
  - hardware
status: published
---
```

`@inkform/astro` loads them (`getBlogPosts()`) and renders each body with the framework's MDX pipeline and components (`<Content>`), inside this site's layout. Drafts (`status: draft`) and posts scheduled for a later date are left out. Every post is in the sitemap and the RSS feed (`/rss.xml`).

## SEO

Each page has a canonical URL, Open Graph and Twitter tags, and JSON-LD (`WebSite` and `Person` on the home page, `Blog` on `/blog`, `BlogPosting` and `BreadcrumbList` on posts). `/sitemap-index.xml` and `/robots.txt` are generated at build.

## Deploy (Cloudflare Pages)

- Build command `npm run build`, output directory `dist`, environment variable `NODE_VERSION=22.23.4`.
- No adapter and no Functions: every route is a static file. With `build.format: 'file'`, `/blog` is `blog.html` and Pages serves it without a trailing slash, as the old site did.
- `public/_headers` sets long-lived caching for `/_astro/*` and basic security headers.
- Analytics: turn on Cloudflare Web Analytics for the Pages project; it injects its own beacon.
- Custom domain: add `hardware.charan.dev` in the Pages project first, then a `CNAME hardware → <project>.pages.dev` at the DNS provider.

## License

MIT — see [LICENSE.md](LICENSE.md).
