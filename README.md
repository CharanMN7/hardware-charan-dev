# Hardware with Charan

A public learning journal for exploring electronics and hardware, built as a desktop in the browser: the blog, resources, a 3D parts cabinet (with take-apart 3D models of the parts), the projects, the courses and a project checklist are apps that open in windows. It opens in **Glass**, modelled on the latest macOS with original artwork, and every theme of the [os](https://os.devsforfun.com) desktop is one click away in Settings (retro, exp, OS 7, new os, Glass, Tron), along with light/dark, accent colour, glass level, wallpaper and Dock. Static [Astro](https://astro.build) + React, deployed as an assets-only Cloudflare Worker. The blog is [Inkform](https://github.com/inkform-dev/framework)'s, through `@inkform/astro`.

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
| `npm run photos -- add …` | Resize photos and put them in the Gallery (R2); see the top of `src/os/scripts/photos.mjs` |
| `npm run os:sync` | Copy the desktop engine (`src/os`) from the os repo (`../os`, main) |
| `npm run os:check` | Fail if `src/os` differs from what was synced (`build` runs it) |
| `npm run size` | Bundle budgets for the last build |
| `npm run cf:preview` | Build, then serve `dist/` through Cloudflare's asset router (`wrangler dev`) |
| `npm run cf:deploy` | Build and deploy by hand (`wrangler deploy`) |

## Project structure

```
content/blog/        # MDX blog posts (Inkform format)
content/courses/     # courses, one self-contained HTML file each
docs/design/         # the Glass theme's design research and static sample
public/              # icons, manifest, Cloudflare _headers and _redirects
src/
  os/                # THE ENGINE: the desktop (React), its themes, engine apps (Blog, Gallery, Files, Notes, Terminal…)
                     # and the Astro layer. A copy of github.com/devsForFun/os's src/os (npm run os:sync); never edit it here.
  site/              # this site: config.ts (name, default theme, Dock order, welcome, terminal, About),
                     # apps/ (parts, projects, courses, resources, checklist), models/ (the take-apart 3D models and their viewer),
                     # themes/<id>/ (the parts and projects icons per theme), terminal.ts
  pages/             # /, 404, /resources, /parts, /parts/<id>, /projects, /projects/<slug>, /courses, /courses/<slug>, /checklist,
                     # data/courses.json, data/projects.json, data/projects/<slug>.json, course-files/<slug>
                     # (the engine adds /blog, /blog/<slug>, /gallery, rss.xml, robots.txt, data/posts*.json)
  data/resources.ts  # the Resources app's links
  data/parts.ts      # the Parts Cabinet's inventory
  lib/courses.ts     # reads content/courses/*.html at build
  lib/projects.ts    # reads content/projects/*.md at build
scripts/model.mjs    # npm run model: compresses a Blender GLB into src/site/models/files
```

Each URL opens the desktop with its app: `/blog/<slug>` opens that post in the Blog window. Each page still ships its title, description, JSON-LD and text as static HTML for search engines and visitors without JavaScript.

## Parts Cabinet

Every part on the bench, in `src/data/parts.ts`: a kind, a label for the drawer tape, what it is, what it's good for, specs and notes. The app shows them as a 3D cabinet of drawers (three.js, loaded on demand), an icon grid or a sortable list, with an Info pane per part; `/parts/<id>` links to one. Each part's picture is drawn in code (`src/site/apps/parts/drawings.ts`), so a new part needs either a new drawing or an existing `icon`.

Parts with a take-apart 3D model (`model` in `src/data/parts.ts`) show it in Info instead of the drawing: drag to turn it, slide to pull it apart, click a part for its name. The expand button makes Info cover the window, with the model on top and the details in columns below.

## 3D models

Charan's Blender models, exported to GLB with their take-apart animation, live in `src/site/models/files/` (`<id>.glb` plus the Blender studio's `<id>.studio.json`). `npm run model -- add <file.glb> --id <id>` compresses one for the site (meshopt geometry, WebP textures: about a quarter of the size) and puts it there. They ship with the site as fingerprinted static files under `/assets/`, which Cloudflare serves from Workers static assets at no cost; the three.js viewer (`src/site/models/viewer.ts`) loads only when a model is shown.

## Projects

The things Charan built, one Markdown file each in `content/projects/` (see its README): front matter for the card, the big photo, the 3D model, the video, the parts and the gallery; the body is the step-by-step How-to. The app opens each on its photo (switch to 3D), then How to and Gallery tabs; `/projects/<slug>` links to one. Photos come from the same photo library as the Gallery.

## Courses

Courses are self-contained HTML files in `content/courses/`; adding one is dropping a file there (see `content/courses/README.md`). The Courses app lists them with their lessons, shows each in a frame restyled to match the desktop (or as written: View ▸ Original Style), and remembers which lessons you've marked done in your browser.

## Gallery

Photos by Charan, in an R2 bucket at `photos.charan.dev` that os.devsforfun.com's and swe.charan.dev's Galleries read too. Add some with `npm run photos -- add ~/Pictures/bench --album "Workbench"`: the script resizes them, strips their metadata and updates the index, and the sites show them without a deploy. Photos added here are shared with os.devsforfun.com; `--site hardware` keeps one to this site (`--site` takes any site ids, comma-separated).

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

`@inkform/astro` loads them (`getBlogPosts()`) and renders each body with the framework's MDX pipeline at build time into `/data/posts/<slug>.json`, which the Blog app displays. Drafts (`status: draft`) and posts scheduled for a later date are left out. Every post is in the sitemap and the RSS feed (`/rss.xml`).

## SEO

Each page has a canonical URL, Open Graph and Twitter tags, and JSON-LD (`WebSite` and `Person` on the home page, `Blog` on `/blog`, `BlogPosting` and `BreadcrumbList` on posts). `/sitemap-index.xml` and `/robots.txt` are generated at build.

## Deploy (Cloudflare Workers)

The site is an assets-only Worker (`wrangler.jsonc`): no code runs, and every request is a free static request. This is Cloudflare's current recommendation for new sites, in place of Pages. Workers Builds builds and deploys it from Git.

### 1. Connect the repository

Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** → `CharanMN7/hardware-charan-dev`.

| Setting | Value |
| --- | --- |
| Project name | `hardware-charan-dev` (must match `name` in `wrangler.jsonc`) |
| Production branch | `main` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build variables | None. The posts are MDX files in this repo, so nothing is fetched at build time. |
| Runtime secrets | None. There's no server code. |

Node comes from `.nvmrc` (Workers Builds would otherwise use Node 24). Every push to `main` deploys; other branches get preview URLs. A new post is a commit, so it deploys like any other change, and no scheduled rebuild is needed.

### 2. Go live, in this order

1. **charan.dev's zone is active on Cloudflare.** The zone moves once, during the charan.dev go-live; this site needs no Namecheap change of its own.
2. **Delete the old `hardware` CNAME** (the one pointing at Vercel) in the Cloudflare DNS for charan.dev, if the import brought it across. The next step fails while a CNAME for the hostname exists.
3. **Connect the repo in Workers Builds** (step 1 above), or redeploy if it's already connected. `routes` in `wrangler.jsonc` attaches `hardware.charan.dev` as a custom domain: Cloudflare creates the DNS record and the certificate on deploy.

### 3. After it's live

- **Analytics:** **Web Analytics** → **Add a site** → `hardware.charan.dev` → automatic setup. Cloudflare injects the beacon at its edge; there's no code to add.
- **Search Console:** add `hardware.charan.dev` and submit `https://hardware.charan.dev/sitemap-index.xml`.
- **Vercel:** disconnect this repo from the old Vercel project, so pull requests stop getting a Vercel check.

### How URLs are served

- `build.format: 'file'` writes `blog.html`; `html_handling: "drop-trailing-slash"` serves it at `/blog`, the URL shape the Next.js site had.
- Any URL ending in a slash, unknown ones included, 308s to the clean URL with its query kept, through two generic rules in `public/_redirects` (`/:a/` and `/:a/:b/`; no URL is deeper than `/blog/<slug>`), as Next did. `.html` URLs redirect to the clean URL (Next answered 404).
- Unknown paths get `404.html` with a 404 status (`not_found_handling: "404-page"`).
- `public/_headers` caches `/assets/*` for a year (immutable), adds basic security headers, and sends `X-Robots-Tag: noindex` on the `*.workers.dev` address and preview URLs so only `hardware.charan.dev` gets indexed.

## License

MIT — see [LICENSE.md](LICENSE.md).
