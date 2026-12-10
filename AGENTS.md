# Hardware with Charan

## Stack

- Astro 7, fully static (`output: 'static'`, no adapter), deployed as an assets-only Cloudflare Worker (`wrangler.jsonc`, no `main`) by Workers Builds. Node 22.23.4+ (`.nvmrc`).
- Tailwind CSS v4 through `@tailwindcss/vite`; color tokens in `src/styles/global.css`.
- The shadcn/ui look is kept as class recipes in `src/lib/ui.ts` (`button()`, `badge()`), used from `.astro` files. There is no React on the client.
- Icons are inline SVG strings in `src/lib/icons.ts`, rendered by `src/components/Icon.astro`.

## Project-specific notes

- **Blog**: `content/blog/*.mdx`, loaded and rendered by `@inkform/astro` with `docs: false` (`getBlogPosts()`, `<Content>`). React runs at build time only, for Inkform's MDX components. Changes Inkform needs go to `inkform-dev/framework` as PRs.
- **No JavaScript by default.** Only the home carousel ships a script (vanilla Embla). Add client code only where a page needs it, and prefer an Astro `<script>` over a React island.
- **URLs**: `trailingSlash: 'never'` + `build.format: 'file'`, served with `html_handling: "drop-trailing-slash"`. Canonicals, the sitemap and RSS links have no trailing slash. Trailing-slash forms of any path 308 via the generic rules in `public/_redirects`; add a `/:a/:b/:c/` rule if a URL ever goes deeper than two segments.
- **Check against Cloudflare locally** with `npm run cf:preview` (wrangler dev), not only `astro preview`: redirects, headers and the 404 page come from the asset router.
- **No server code.** If some ever becomes necessary, add a Worker entry (`main`, `assets.binding: "ASSETS"`, `assets.run_worker_first` for its paths) rather than a Pages Function. Runtime secrets are Worker secrets, not build variables.
- **SEO**: every page goes through `SiteLayout` → `BaseLayout` → `Seo.astro`. Pass `title`, `description` and JSON-LD per page.
- **No auth and no database.** If one is ever needed, use Neon.
- **Images**: placeholders come from `placehold.co`; swap for real assets before launch.
- **Port**: `astro dev` on 4321.
