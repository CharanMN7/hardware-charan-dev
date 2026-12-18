# Hardware with Charan

## Stack

- Astro 7, fully static (`output: 'static'`, no adapter), deployed as an assets-only Cloudflare Worker (`wrangler.jsonc`, no `main`) by Workers Builds. Node 22.23.4+ (`.nvmrc`).
- **The site is a desktop: the os engine plus this site's own apps.** `src/os/` is the engine (window manager, menu bar, Dock, every theme, the engine apps, the Astro layer), a byte-for-byte copy of github.com/devsForFun/os's `src/os`, stamped by `os-engine.lock.json`. **Never edit `src/os` here**: `npm run build` runs `os:check` and fails. Fix or extend the engine in the os repo, then `npm run os:sync` (and `npm install` when it says so). What makes this site itself is `src/site/`. Read the os-desktop skill (`.claude/skills/os-desktop/`, synced with the engine; its `reference/sites.md` and `reference/icons.md` hold the details) before adding an app or a theme.
- Every route renders `@os/astro/Desktop.astro`, which boots the desktop. The route only picks the first app (`open`/`args` on `#root`).
- Look: opens in **Glass** (default theme in `src/site/config.ts`), modelled on the latest macOS with original artwork; its spec is `docs/design/macos-research.md`, the static reference `docs/design/sample/`. Every engine theme is offered in Settings: retro, exp, OS 7, new os, Glass, **Tron** (from the "parts cabinet (grid)" artifact).

## Layout

- `src/os/`: the engine (synced, read-only here). Engine apps used here: blog, gallery, files, notes, terminal, calculator, clock, settings, trash, viewer, about, controls (every control, for theme work: `/?app=controls`). Paint and Web are left out (`apps.exclude`).
- `src/site/config.ts`: everything that makes this site differ: name, URLs, author, default theme, excluded apps, Dock order, the welcome note/toast and first-visit layout, the Terminal's host/logo/about rows, exp's Start menu, the About panel, the Gallery's description.
- `src/site/apps/<id>/`: this site's own apps (`manifest.ts` eager, `App.tsx` lazy): `parts` (Parts Cabinet), `courses`, `resources`, `checklist`. CSS as `?inline` + `appStyle`; the address bar via `useAddress`.
- `src/site/icons.ts` + `src/site/themes/<theme>/index.ts`: the site's own icon name (`parts`) drawn in every theme with its icon kit, and theme touches for the site's apps (`site.css` in exp).
- `src/site/terminal.ts`: Terminal commands (resources, ohm, resistor, led); blog/posts come from the engine.
- `src/site/Head.astro`: favicons and the web app manifest.
- `src/pages`: this site's own routes: `/`, `404`, `/resources`, `/parts`, `/parts/<id>`, `/courses`, `/courses/<slug>`, `/checklist`, `/data/courses.json`, the framed course files `/course-files/<slug>`. The engine adds `/blog`, `/blog/<slug>`, `/gallery`, `/data/posts*.json`, `rss.xml`, `robots.txt`.
- `src/lib/site.ts`: SITE/AUTHOR for this site's pages, read from `src/site/config.ts`.

## Project-specific notes

- **Imports**: `@os/*` → `src/os/*`, `@site/*` → `src/site/*`, `@/*` → `src/*`.
- **Blog**: `content/blog/*.mdx`, loaded and rendered by `@inkform/astro` with `docs: false` at build time into JSON; the Blog app shows that HTML with Inkform's prose CSS mapped onto theme tokens. Changes Inkform needs go to `inkform-dev/framework` as PRs.
- **Parts Cabinet**: data in `src/data/parts.ts` (no prices or shop links: the repo is public). Drawings are canvas code in `src/site/apps/parts/drawings.ts` (keyed by a part's `icon`); the 3D cabinet is three.js in `apps/parts/cabinet.ts`, loaded only when the Cabinet view opens (its own ~150 KB gzip chunk; the budget report flags it, site code only warns). The labels use Barlow Condensed (`apps/parts/fonts.ts`). Tron draws holograms (`apps/parts/holo.ts`) and a black, edge-lit cabinet.
- **Courses**: drop a self-contained course `.html` in `content/courses/` (see its README). `src/lib/courses.ts` reads titles and lessons at build; `/course-files/<slug>` serves the file with `src/site/apps/courses/bridge.ts` and `skin.css` injected. The app frames it (same origin; `public/_headers` allows SAMEORIGIN framing there only), drives the course's own lesson buttons, and the skin restyles it with the theme's tokens (View ▸ Original Style turns it off).
- **Checklist**: project ideas in `src/data/checklist.ts` (`{ text, done }`), written on a torn notepad sheet: `paper.ts` paints the sheet on a canvas, `hand.ts` has the handwriting font (Reenie Beanie) and the seeded pen strokes. Its manifest is `bare` (an engine feature), so on the desktop the sheet is the window.
- **Resources**: `src/data/resources.ts`, one entry per place with a `summary` (what it is) and a `note` (why Charan likes it). Only add what he asks for.
- **First visit**: `welcome.firstVisit` in `src/site/config.ts` opens what a new visitor sees: Parts Cabinet and Gallery side by side, the Checklist on top.
- **Gallery** (engine app): photos live in the R2 bucket `charan-photos`, public at `photos.charan.dev`, not in this repo. `npm run photos -- add <files, folders or links>` (`src/os/scripts/photos.mjs`; needs `npx wrangler login`) writes resized WebP copies without metadata (no location) and updates `index.json`, which the app fetches when it opens. os.devsforfun.com and swe.charan.dev read the same library. A photo added here is shared with os.devsforfun.com (no `site`); `--site hardware` keeps it to this site (`--site` takes any site ids, comma-separated).
- **Sidebars and full screen are the engine's**: an app's first `.os-sidebar`, or a first column marked `[data-os-side]` (Notes' list) (first child of its root, or of the root's first child) gets the window's sidebar button (⌃⌘S). Size its grid column `var(--os-side-w, <width>)`, and a secondary list column `var(--os-list-w, <width>)` with `data-os-list` on that pane; the window sets them to 0 when the sidebar is hidden, overlaid (windows under 720 px) or in full screen (⌃⌘F, the green button). Don't hide sidebars with your own container queries.
- **No browser-native widgets**: `Select` from `@os/ui` is a pop-up button with the theme's menu; use `Toolbar`/`ToolbarGroup`/`ToolbarButton` and `Sym` for toolbars; no `title` tooltips.
- **Apps use only `@os/ui` primitives and `--os-*` tokens**, never theme markup or raw colours, so they look right in every theme. Theme touches for this site's apps are `[data-theme=<id>]` rules (in the app's CSS, like Tron's, or in `src/site/themes/<id>/site.css`).
- **CSS order**: app CSS (`appStyle`) is added after the theme's stylesheet, so a plain app rule beats a theme rule of the same specificity.
- **Engine changes**: there are no local patches to re-apply any more. Something the engine can't do yet (a config field, a fix in core/shell/ui/a theme/an engine app) is changed in the os repo first, then synced here. A new theme arrives with a sync; then draw the `parts` icon for it in `src/site/themes/<theme>/index.ts` (with that theme's icon kit) and restyle this site's apps where they need it.
- **SEO is secondary** but kept: each route has its title, description, canonical and JSON-LD, and its content as static HTML under the desktop.
- **URLs**: `trailingSlash: 'never'` + `build.format: 'file'`, served with `html_handling: "drop-trailing-slash"`. Trailing-slash forms of any path 308 via the generic rules in `public/_redirects`.
- **Check against Cloudflare locally** with `npm run cf:preview` (wrangler dev): redirects, headers and the 404 page come from the asset router.
- **No server code.** If some becomes necessary, add a Worker entry (`main`, `assets.binding: "ASSETS"`, `assets.run_worker_first`) rather than a Pages Function.
- **No auth and no database.** If one is ever needed, use Neon.
- **Dev server**: `npm run dev` (`astro dev`); the Claude launch config is `hardware-dev` on port 4330. QA overrides that don't touch saved settings: `/?theme=glass&scheme=dark&form=phone&perf=lite`.
