# One engine, three sites

os.devsforfun.com (this repo), hardware.charan.dev and swe.charan.dev are the same
desktop. The engine lives here, in `src/os/`, and every site carries a byte-identical
copy of that folder. What makes a site itself is its own `src/site/`, its pages and its
content. **Only the apps differ**: the way apps are written and themed is the same
everywhere, and every theme ships on every site.

| site | repo | host | default theme | its own apps | leaves out |
|---|---|---|---|---|---|
| os.devsforfun.com | devsForFun/os | AWS (S3 + CloudFront) | new os | none | nothing |
| hardware.charan.dev | CharanMN7/hardware-charan-dev | Cloudflare Worker | Glass | Parts Cabinet, Courses, Checklist, Resources | Paint, Web |
| swe.charan.dev | CharanMN7/swe.charan.dev | Cloudflare Worker | exp | Projects, Courses, Resources | Web |

## Layout (the same in every repo)

```
src/os/                  THE ENGINE. Owned by this repo; synced into the sites, never edited there.
  core/ shell/ ui/       state and services, the theme-agnostic shell, the controls apps use (@os/ui)
  styles/ gpu/ wasm/ workers/ sw/
  themes/<id>/           every theme: manifest.ts, boot.ts, index.tsx, theme.css, icons.tsx, icon-kit
  apps/<id>/             engine apps: about blog calculator clock controls files gallery notes
                         paint settings terminal trash viewer web
  astro/                 the Astro layer: config.ts (defineDesktopConfig), integration.ts (shared
                         pages), Desktop.astro, Seo.astro, routes/, vite.ts
  scripts/               sync.mjs (os:sync, os:check), size.mjs (budgets), photos.mjs (Gallery), site.mjs
  engine.json            the npm packages the engine needs
src/site/                THE SITE.
  config.ts              export default { … } satisfies SiteConfig (types only: no runtime imports)
  icons.ts               optional: the site's own icon names (declaration merging)
  apps/<id>/             the site's own apps (same contract as engine apps)
  themes/<id>/index.ts(x) optional: the site's icons and CSS for one theme
  terminal.ts            optional: the site's own Terminal commands
  Head.astro             optional: favicons, web app manifest
src/pages/               the site's home, its 404 and its own apps' pages; nothing else
content/blog/*.mdx       posts (Inkform); may be empty
astro.config.ts          export default defineDesktopConfig({ … })
os-engine.lock.json      sites only: which os commit src/os is, with a hash of every file
.claude/skills/os-desktop/  the skill for adding apps and themes (synced with the engine)
```

Imports: `@os/*` is `src/os/*`, `@site/*` is `src/site/*` (set by `defineDesktopConfig`; add
both to tsconfig `paths`). The engine finds the site's things with relative globs
(`../../site/apps/*/manifest.ts`, `../../site/themes/*/index.{ts,tsx}`) and `@site/config`.

## SiteConfig (`src/os/core/site.ts`)

Everything that differs between the sites is said in `src/site/config.ts`. It imports only
types from the engine, so the browser bundle, the Astro build and the Node scripts can all
read it.

| field | what it does |
|---|---|
| `id` | short id: the Gallery's site key, the Terminal's host, where `npm run photos` puts a new photo on a site without shared photos |
| `name`, `about` | the site's name (system menu, titles, feeds) and the system menu's "About …" item |
| `url`, `description`, `locale`, `lang` | canonical origin and default SEO |
| `author`, `twitter` | structured data, feeds, Twitter cards |
| `blog` | the Blog page's and feed's title and description |
| `theme`, `themes` | the default theme; the themes offered (default: all) |
| `apps.exclude` | engine apps the site leaves out (hardware: paint, web) |
| `apps.overrides` | manifest changes by app id: Dock order (`pinned`), names, descriptions, size |
| `welcome` | the Welcome.txt note, the first-visit toast, and `firstVisit(os)` to lay out windows |
| `terminal` | host, shell name, logo, `about` rows, the win banner's copyright, `commands: () => import('./terminal')` |
| `start` | exp's Start menu: apps bold at the top, their subtitles, the name at the top |
| `gallery` | the /gallery description; the photo-index key (default `id`); `shared`: also show photos with no site (default true) |
| `aboutPanel` | About as the site's panel (title, subtitle, specs, More Info, links, legal); without it, os's system panel |
| `features.pwa` | os only: service worker, share target, "Make it your desktop", extension downloads |

Engine behaviour every site gets: bare windows (manifest `bare`), the theme's own Settings
section opening first, `handlePageLaunch` (a page's `data-open`/`data-args`, `notfound`,
and a home page served at an unknown path counts as a 404), `useAddress` (the address bar
follows an app with a page), `appStyle` (lazy app CSS), `useThemeTick`/`rootToken`,
`themeFontSources`.

## Pages

`defineDesktopConfig()` (src/os/astro/config.ts) is the whole Astro config: static,
`trailingSlash: 'never'`, `build.format: 'file'` (`/blog.html` served at `/blog`),
`build.assets: 'assets'`, React, Inkform's blog (`content/`), the sitemap, the aliases. Its
integration injects the pages every site shares:

| page | when |
|---|---|
| `/blog`, `/blog/<slug>`, `/data/posts.json`, `/data/posts/<slug>.json`, `/rss.xml` | unless the site excludes `blog` |
| `/gallery` | unless the site excludes `gallery` |
| `/robots.txt` | always |

A site's own `src/pages` holds `index.astro`, `404.astro` (`open="notfound"`) and one page
per own app with a page (`<Desktop title=… description=… open="parts">` + static content).
Every page is `@os/astro/Desktop.astro`: SEO tags, the pre-paint boot script (colours from
each theme's `boot.ts`), the static content under the desktop (search engines, no-JS), and
`#root` with the app to open.

Options: `defineDesktopConfig({ integrations, sitemapExclude, assets, vite })`. The Cloudflare
sites keep their `public/_headers` and `_redirects`; with `assets: 'assets'` their immutable
cache rule is `/assets/*`.

## Adding an app to one site

1. `src/site/apps/<id>/manifest.ts`: `{ id, name, icon, load: () => import('./App'), size,
   pinned?, desktop?, singleton?, description, keywords }`. Same id as an engine app replaces it.
2. `App.tsx` default-exports `({ winId, args }: AppProps) => JSX`, built only from `@os/ui`
   primitives and `var(--os-*)` tokens, menus via `useWindowMenus`, title via `useWindowTitle`.
3. CSS: `import css from './<id>.css?inline'` and `appStyle('<id>', css)` at module level
   (never a plain `import './x.css'`: Astro would put it on every page).
4. If it has a page: `useAddress('/<id>')` in the app, and `src/pages/<id>.astro`.
5. Icon: a name from the shared vocabulary (`BaseIconName` in core/types.ts), or the site's own
   name: declare it in `src/site/icons.ts` and draw it per theme in
   `src/site/themes/<theme>/index.tsx` with that theme's icon kit. A theme without the drawing
   shows its generic `app` icon.
6. Theme touches for the app go in `src/site/themes/<theme>/index.tsx` `css`, every rule under
   `[data-theme="<theme>"]`.

## Adding an engine app (every site)

Same as above in `src/os/apps/<id>/`, in this repo. Then sync every site. A site that
shouldn't have it adds the id to `apps.exclude`.

## Adding a theme (every site)

In this repo, first: `src/os/themes/<id>/` with `manifest.ts`, `boot.ts`, `index.tsx`,
`theme.css` (?inline, scoped to `[data-theme="<id>"]`), icons for the whole shared vocabulary,
and its icon kit; add the id to `ThemeId` and `THEME_ORDER`. Then sync every site, and in each
site draw its own icon names for the theme (`src/site/themes/<id>/`) and restyle its own apps
where they need it.

## Sync

From a site's root:

```bash
npm run os:sync                                  # src/os + the skill from ../os at main
npm run os:sync -- --from ../os-engine --ref engine/shared
npm run os:sync -- --dirty                       # the os checkout's working tree (iterating)
npm install                                      # when sync says package.json changed
npm run os:check                                 # `build` runs it: fails if src/os was edited
```

The sync copies one commit with `git archive`, writes `os-engine.lock.json` (repo, ref,
commit, a sha256 per file) and adds `src/os/engine.json`'s packages to package.json. Never
edit `src/os` in a site; fix the engine here and sync. In this repo (`"osEngine": "source"`
in package.json) `os:check` passes and `os:sync` refuses.

## The Gallery's photos

One library in R2 (`photos.charan.dev`) for every site. `npm run photos -- add <files>`
in any repo (needs `npx wrangler login`). A photo with no `site` is shared: every site with
`gallery.shared` (on unless set false: os and hardware) shows it. A new photo is shared when
the repo's site shows shared photos, otherwise (swe) it belongs to that site alone. `--site
hardware,os` names sites, `--site shared` gives no site. `--local <dir>` tries it without R2.
