# Hardware with Charan

## Stack

- Astro 7, fully static (`output: 'static'`, no adapter), deployed on Cloudflare Pages. Node 22.23.4+ (`.nvmrc`).
- Tailwind CSS v4 through `@tailwindcss/vite`; color tokens in `src/styles/global.css`.
- The shadcn/ui look is kept as class recipes in `src/lib/ui.ts` (`button()`, `badge()`), used from `.astro` files. There is no React on the client.
- Icons are inline SVG strings in `src/lib/icons.ts`, rendered by `src/components/Icon.astro`.

## Project-specific notes

- **Blog**: `content/blog/*.mdx`, loaded and rendered by `@inkform/astro` with `docs: false` (`getBlogPosts()`, `<Content>`). React runs at build time only, for Inkform's MDX components. Changes Inkform needs go to `inkform-dev/framework` as PRs.
- **No JavaScript by default.** Only the home carousel ships a script (vanilla Embla). Add client code only where a page needs it, and prefer an Astro `<script>` over a React island.
- **URLs**: `trailingSlash: 'never'` + `build.format: 'file'`. Canonicals, the sitemap and RSS links have no trailing slash. Keep it that way.
- **SEO**: every page goes through `SiteLayout` → `BaseLayout` → `Seo.astro`. Pass `title`, `description` and JSON-LD per page.
- **No auth and no database.** If one is ever needed, use Neon.
- **Images**: placeholders come from `placehold.co`; swap for real assets before launch.
- **Port**: `astro dev` on 4321.
