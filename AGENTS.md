# Hardware with Charan

## Stack

- Astro 7, fully static (`output: 'static'`, no adapter), deployed as an assets-only Cloudflare Worker (`wrangler.jsonc`, no `main`) by Workers Builds. Node 22.23.4+ (`.nvmrc`).
- **The site is a desktop.** Every route renders `src/layouts/Desktop.astro`, which boots `src/os/main.tsx`: a React web desktop (window manager, menu bar, Dock, apps) ported from Charan's `os` repo (github.com/devsForFun/os). The route only picks the first app (`open`/`args` on `#root`, read by `src/os/core/launch.ts`).
- Look: the **Glass** theme (`src/os/themes/glass`), modelled on the latest macOS with original artwork. Its spec is `docs/design/macos-research.md`; the static reference is `docs/design/sample/`. Themes are swappable (a Tron theme is planned): a theme is `src/os/themes/<id>/` (manifest + ThemeModule + scoped CSS), see the os repo's `docs/architecture/`.

## Layout

- `src/os/core`: framework-free state and services (store, settings, env, window manager, themes, apps, fs).
- `src/os/shell`, `src/os/ui`: theme-agnostic shell and the control primitives apps use (`@os/ui`).
- `src/os/apps/<id>/`: one folder per app (`manifest.ts` eager, `App.tsx` lazy). Site apps: `blog`, `resources`, `parts` (Parts Cabinet), `courses`, `about`. From os: files, notes, terminal (with hardware commands in `apps/terminal/hardware.ts`), paint, calculator, clock, settings, trash, viewer, gallery.
- `src/pages`: one Astro page per route (`/`, `/blog`, `/blog/<slug>`, `/resources`, `/parts`, `/parts/<id>`, `/courses`, `/courses/<slug>`, `404`), plus build-time data for apps: `/data/posts.json`, `/data/posts/<slug>.json`, `/data/courses.json`, the framed course files `/course-files/<slug>`, and `rss.xml`, `robots.txt`.
- `src/layouts/Desktop.astro`: head tags (`Seo.astro`), the pre-paint boot script (theme, scheme, form, perf), static page content for search engines and no-JS visitors, and the desktop root.

## Project-specific notes

- **Imports**: `@os/*` → `src/os/*`, `@/*` → `src/*`.
- **Blog**: `content/blog/*.mdx`, loaded and rendered by `@inkform/astro` with `docs: false` at build time into JSON; the Blog app shows that HTML with Inkform's prose CSS mapped onto theme tokens. Changes Inkform needs go to `inkform-dev/framework` as PRs.
- **Parts Cabinet**: data in `src/data/parts.ts` (no prices or shop links: the repo is public). Drawings are canvas code in `apps/parts/drawings.ts` (keyed by a part's `icon`); the 3D cabinet is three.js in `apps/parts/cabinet.ts`, loaded only when the Cabinet view opens (its own ~150 KB gzip chunk). The labels use Barlow Condensed (`apps/parts/fonts.ts`).
- **Courses**: drop a self-contained course `.html` in `content/courses/` (see its README). `src/lib/courses.ts` reads titles and lessons at build; `/course-files/<slug>` serves the file with `apps/courses/bridge.ts` and `apps/courses/skin.css` injected. The app frames it (same origin; `public/_headers` allows SAMEORIGIN framing there only), drives the course's own lesson buttons, and the skin restyles it with the theme's tokens (View ▸ Original Style turns it off).
- **Sidebars and full screen are the engine's**: an app's first `.os-sidebar` (first child of its root, or of the root's first child) gets the window's sidebar button (⌃⌘S). Size its grid column `var(--os-side-w, <width>)`, and a secondary list column `var(--os-list-w, <width>)` with `data-os-list` on that pane; the window sets them to 0 when the sidebar is hidden, overlaid (windows under 720 px) or in full screen (⌃⌘F, the green button). Don't hide sidebars with your own container queries.
- **No browser-native widgets**: `Select` from `@os/ui` is a pop-up button with the theme's menu; use `Toolbar`/`ToolbarGroup`/`ToolbarButton` and `Sym` for toolbars; no `title` tooltips.
- **Apps use only `@os/ui` primitives and `--os-*` tokens**, never theme markup or raw colours, so they look right in every theme.
- **Porting from os**: core/shell/ui/theme files are copies. Local changes to them: `core/types.ts` (site icon names), `core/launch.ts` (`handlePageLaunch`), `main.tsx`, `core/fs.ts` (welcome note), `apps/terminal/*`, `apps/about/*`, `core/brand.ts`, `core/appkit.ts` (`useThemeTick`, `rootToken`), `core/themes.ts` (`themeFontSources`), and the sidebar/full-screen/controls work: `core/types.ts` + `core/wm.ts` (`side`, `sideOpen`, `full`; `toggleSidebar`, `toggleFullScreen`), `shell/Window.tsx`, `shell/Phone.tsx` (StrictMode-safe back sentinel), `shell/parts.tsx` (Window menu), `shell/Desktop.tsx` (⌃⌘S/⌃⌘F), `ui/index.tsx` (`Select` pop-up, `Sym`, `ToolbarGroup`, class merging), `styles/base.css`, and the Glass sidebar button and full-screen CSS. Re-apply these when syncing from os (or port them to os).
- **SEO is secondary** but kept: each route has its title, description, canonical and JSON-LD, and its content as static HTML under the desktop.
- **URLs**: `trailingSlash: 'never'` + `build.format: 'file'`, served with `html_handling: "drop-trailing-slash"`. Trailing-slash forms of any path 308 via the generic rules in `public/_redirects`.
- **Check against Cloudflare locally** with `npm run cf:preview` (wrangler dev): redirects, headers and the 404 page come from the asset router.
- **No server code.** If some becomes necessary, add a Worker entry (`main`, `assets.binding: "ASSETS"`, `assets.run_worker_first`) rather than a Pages Function.
- **No auth and no database.** If one is ever needed, use Neon.
- **Dev server**: `npm run dev` (`astro dev`); the Claude launch config is `hardware-dev` on port 4330. QA overrides that don't touch saved settings: `/?theme=glass&scheme=dark&form=phone&perf=lite`.
