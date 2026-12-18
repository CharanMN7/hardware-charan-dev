---
name: os-desktop
description: Use for any change to Charan's OS-style desktop sites (os.devsforfun.com, the engine repo devsForFun/os; hardware.charan.dev; swe.charan.dev) and any new site built the same way. Covers adding or changing an app (engine or site), a theme, an icon, a theme touch for a site's app, an engine fix found while working in a site, syncing the engine into the sites, and starting a new desktop site. Read it before editing src/os, src/site, src/pages or a theme in any of these repos.
---

# OS-style desktop sites

## The model

- **One engine.** `src/os/` is the engine. Its home is the os repo (github.com/devsForFun/os, local `/Volumes/t7pro/projects/os`). Every site keeps a byte-for-byte copy in its own `src/os/`, stamped by `os-engine.lock.json`. **Never edit `src/os/` in a site**: `npm run build` runs `os:check` and fails.
- **The site is `src/site/`.** Its config, its own apps, its per-theme touches, its Terminal commands. Plus thin routes in `src/pages/` and posts in `content/blog/`.
- **Only the apps differ.** Every theme ships on every site. Apps are written and themed one way everywhere. Every app with a page is a real static page (title, description, canonical, JSON-LD, readable content) under the desktop.

| Site | Repo | Local checkout | Deploys | Default theme | Own apps | Leaves out |
| --- | --- | --- | --- | --- | --- | --- |
| os.devsforfun.com | devsForFun/os | /Volumes/t7pro/projects/os | AWS S3 + CloudFront, GitHub Actions on push to main | newos | none | nothing |
| hardware.charan.dev | CharanMN7/hardware-charan-dev | /Volumes/t7pro/projects/hardware.charan.dev | Cloudflare Worker, Workers Builds on push to main | glass | parts, courses, resources, checklist | paint, web |
| swe.charan.dev | CharanMN7/swe.charan.dev | /Volumes/t7pro/projects/swe.charan.dev | Cloudflare Worker, Workers Builds on push to main | exp | projects, courses, resources | web |

When a site joins, add its row here (in the os repo) in the same PR.

Full references, kept with this skill: `reference/sites.md` (layout, SiteConfig, pages, sync, photos) and `reference/icons.md` (the icon vocabulary and every theme's icon kit). Read the one your change touches.

## Where does a change go?

| Change | Where | Then |
| --- | --- | --- |
| A new theme | os: `src/os/themes/<id>/` | sync every site; each site draws its own icon names and restyles its own apps for the theme |
| An app every site should have, or that os itself shows | os: `src/os/apps/<id>/` | sync every site; a site that shouldn't have it lists it in `apps.exclude` |
| An app only one site has | that site: `src/site/apps/<id>/` | nothing to sync |
| A bug or feature in core, shell, ui, a theme or an engine app, even when found in a site | os first | sync every site; never patch a site's `src/os/` |
| Something one site does differently (name, default theme, welcome, Dock order, Start menu, Terminal, About) | that site's `src/site/config.ts` | if SiteConfig can't say it, add a field in os (`src/os/core/site.ts`), then sync |
| An icon any app might use | os: the shared vocabulary, drawn in every theme | sync |
| An icon only one site's app uses | that site: `src/site/icons.ts` (the name) + `src/site/themes/<theme>/index.tsx` (one drawing per theme) | |
| How a site's app looks in one theme | that site: `src/site/themes/<theme>/index.tsx` `css`, every rule under `[data-theme="<theme>"]` | |
| An engine app's look in one theme | os: the app's CSS or the theme's `theme.css` | sync |

## Recipes

### Add an app to one site
1. `src/site/apps/<id>/manifest.ts`: `{ id, name, icon, load: () => import('./App'), size, minSize?, pinned?, desktop?, singleton?, bare?, description, keywords }`. An id equal to an engine app's replaces it on this site.
2. `App.tsx`: `export default function X({ winId, args }: AppProps)`. Use only `@os/ui` primitives (`Button`, `Input`, `Select`, `Sidebar`/`SidebarItem`, `Toolbar`/`ToolbarGroup`/`ToolbarButton`, `Sym`, `Group`…) and `var(--os-*)` tokens. Set menus with `useWindowMenus` and the title with `useWindowTitle` (`@os/core/appkit`).
3. CSS: `import css from './<id>.css?inline'` plus `appStyle('<id>', css)` at module level. Never `import './x.css'`: Astro would put it on every page.
4. If it has a page: call `useAddress('/<id>')` (or `/<id>/<slug>`) in the app. Add `src/pages/<id>.astro` with `<Desktop title description jsonLd open="<id>" args={…}>` from `@os/astro/Desktop.astro` and real static content (the text a search engine and a no-JS visitor read). Use `[slug].astro` with `getStaticPaths` for item pages.
5. Icon: a name from the shared vocabulary (`BaseIconName`), or a new site name (see "Add an icon").
6. Check it in **every theme** (see "Before a PR"); add `[data-theme=…]` touches in `src/site/themes/<theme>/` where a theme needs them.

### Add an engine app (every site)
Same steps, in the os repo under `src/os/apps/<id>/`, with generic copy (no site's name or content: read site specifics from `SiteConfig`). Shared pages belong in `src/os/astro/integration.ts` (injected unless the site excludes the app). Then sync every site and decide per site: keep or `apps.exclude`.

### Add a theme (every site)
In the os repo, first:
1. `src/os/themes/<id>/`: `manifest.ts`, `boot.ts` (pre-paint colours), `index.tsx` (ThemeModule: Shell, WindowFrame, insets, labels, features, wallpapers), `theme.css` loaded `?inline` and scoped to `[data-theme="<id>"]`, fonts registered through `core/themes` (so `themeFontSources` sees them).
2. Icons for the **whole shared vocabulary** through the theme's own `icon-kit.tsx` (the theme uses its kit too). Typecheck fails on a missing name (retro is the exception: its colour bitmaps live in `icons.txt`, drawn by `tools/draw-icons.py`; check them by eye).
3. Add the id to `ThemeId` and `THEME_ORDER`, give engine apps their touches, check every engine app in it, and keep the theme's chunk under its budget (`npm run build`).
4. Merge in os, then for each site: `npm run os:sync`, draw the site's own icon names with the new kit in `src/site/themes/<id>/index.tsx`, restyle the site's apps there where needed, check every site app in the theme, then open the site's PR.

### Re-theme a site's apps for a theme
`src/site/themes/<theme>/index.tsx`:
```tsx
import type { SiteThemeExtension } from '@os/core/site'
import { glassIcon } from '@os/themes/glass/icon-kit'
export default {
  icons: { parts: glassIcon({ /* … */ }) },
  css: `[data-theme="glass"] .parts-main { /* … */ }`,
} satisfies SiteThemeExtension
```
It loads lazily with that theme only. Prefer fixing an app with tokens (so every theme benefits) over per-theme rules.

### Add an icon
- **For any app:** add the name to `BaseIconName` and `ICON_NAMES` in os's `src/os/core/types.ts` and draw it in all six themes with their kits (`reference/icons.md`: grids, palettes, sizes per theme). Then sync.
- **For one site's app:** in the site, `src/site/icons.ts`: `declare module '@os/core/types' { interface SiteIcons { <name>: true } }`. Draw it in `src/site/themes/<theme>/index.tsx` for every theme. A missing drawing shows that theme's `app` icon.

### Sync the engine into a site
From the site's root (the os checkout at `../os` on the commit you want, normally main after the os PR merged):
```bash
npm run os:sync
```
```bash
npm install
```
```bash
npm run build
```
`os:sync -- --from <path> --ref <branch>` syncs an unmerged os branch (for a site PR that goes with an os PR). `--dirty` takes the os working tree, for local iteration only: never commit a dirty sync. The lock file names the os commit: say it in the site's PR.

### Fix an engine bug found in a site
Reproduce it, fix it in the os repo (its own PR), sync into each site, then rebuild and check each site. If a site needs the fix before os merges, sync from the os branch with `--from`/`--ref`, and say in both PRs which merges first.

### Start a new desktop site
1. New Astro repo: `astro.config.ts` = `export default defineDesktopConfig({ … })` from `./src/os/astro/config`; tsconfig `paths` for `@os/*` and `@site/*`; scripts `os:sync`, `os:check`, `photos`, `size`, and `build` running `os:check` first (copy them from hardware's package.json).
2. Run os's `src/os/scripts/sync.mjs --from ../os` once (that brings `src/os`, `engine.json`'s packages and this skill), then `npm install`.
3. `src/site/config.ts` (`satisfies SiteConfig`), `src/pages/index.astro` and `404.astro` (copy from a site), `content/blog/`, and your apps.
4. Hosting: the Cloudflare sites use an assets-only Worker with `public/_headers` (`/assets/*` immutable) and `public/_redirects`. os uses S3 + CloudFront (`scripts/deploy-aws.sh`).
5. Add the site's row to the table at the top of this skill and to `reference/sites.md`, in the os repo.

## App rules (engine and site apps)
- Only `@os/ui` primitives and `--os-*` tokens: no theme markup, no raw colours unless the app draws its own object (a sheet of paper, a cabinet), no browser-native widgets (`Select` from `@os/ui`), no `title` tooltips.
- Sidebars and full screen belong to the engine. An app's first `.os-sidebar`, or a first column marked `[data-os-side]`, gets the window's sidebar button. Size it `var(--os-side-w, <width>)`, and a secondary list `var(--os-list-w, <width>)` with `data-os-list`. Don't hide sidebars with your own container queries.
- `bare: true` in the manifest for apps that are an object (Checklist's sheet): no window chrome, drag by any part.
- Theme values in script (WebGL colours, an iframe's skin): `rootToken('--os-…')`, re-read on `useThemeTick()`. Fonts for a same-origin iframe: `themeFontSources()`.
- Data from the build (posts, courses) is static JSON under `/data/…` written by an Astro route; the app fetches it. No server code, no database (Neon if one is ever needed).
- Content: never invent posts, resources, projects, photos or numbers; Charan supplies them. Each site's AGENTS.md has its own content rules (hardware: readers anywhere, no shop names; swe: never name his employer or clients, never promise jobs).

## Before a PR
1. `npm run build` passes: it runs `os:check`, the typecheck, the Astro build and the bundle budgets (initial load cap 110 KB gzip). `astro check` where the site has it.
2. Look at the change in **every theme** (retro = Mac OS 9 Platinum, light only; exp = XP; os7 = Windows 7; newos; glass; tron), at desktop and phone, light and dark, with QA overrides that don't touch saved settings: `/?theme=<id>&form=phone&input=touch&perf=lite&scheme=dark`. The dev build exposes `window.__os` (`openApp`, settings, fs). Wait about 3 s after opening a window before a screenshot: open animations look half transparent.
3. For pages: build and compare the page's `<head>` and static content with main. On the Cloudflare sites check redirects, headers and the 404 page with `npm run cf:preview` (wrangler dev).
4. Lockfiles: os builds with Node 24 (npm 11); hardware and swe build on Cloudflare with Node 22.23.4 from `.nvmrc` (npm 10), whose `npm ci` rejects a lock written by npm 11. After changing a site's dependencies (os:sync may add some), run `npm install` there with Node 22.23.4 and check `npm ci && npm run build` in a fresh clone.
5. One PR per repo, against main (never stacked). An engine change: the os PR first, then each site's sync PR naming the os commit. No Claude attribution in commits or PRs.

## Keeping this skill current
This skill lives in the os repo at `.claude/skills/os-desktop/` (`SKILL.md` + `reference/`), and `os:sync` copies it into every site. When a convention, an API, a SiteConfig field, a theme or the list of sites changes, update it in os in the same PR, then sync. Don't edit the copy in a site.
