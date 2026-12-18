import { defineDesktopConfig } from './src/os/astro/config';

// hardware.charan.dev: a fully static site, deployed as an assets-only
// Cloudflare Worker (wrangler.jsonc): no adapter, no server code.
// `build.format: 'file'` writes /blog.html and /blog/<slug>.html, which the
// Worker serves at /blog and /blog/<slug> (html_handling: drop-trailing-slash).
//
// Everything the desktop needs (static build, React, Inkform's blog, the
// sitemap, the shared pages, the @os/@site aliases) comes from the engine
// (src/os, synced from the os repo); what makes this site itself is
// src/site/config.ts. The framed course files stay out of the sitemap.
export default defineDesktopConfig({ sitemapExclude: ['/course-files/'] });
