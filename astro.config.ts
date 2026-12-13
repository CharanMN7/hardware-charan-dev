import { fileURLToPath } from 'node:url';
import inkform from '@inkform/astro';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

// A fully static site, deployed as an assets-only Cloudflare Worker
// (wrangler.jsonc): no adapter, no server code. `build.format: 'file'` writes
// /blog.html and /blog/<slug>.html, which the Worker serves at /blog and
// /blog/<slug> (html_handling: drop-trailing-slash).
//
// Every page is the same desktop (src/os, a React app booted by
// src/layouts/Desktop.astro); the route only decides which app opens first.
export default defineConfig({
  site: 'https://hardware.charan.dev',
  output: 'static',
  // The desktop fills the viewport; Astro's dev toolbar would sit on top of the Dock.
  devToolbar: { enabled: false },
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    react(),
    // Inkform's blog (content/blog/*.mdx): listed and rendered at build time
    // into /data/posts*.json for the Blog app. Inkform adds no routes.
    inkform({ docs: false, contentRoot: './content' }),
    sitemap({ filter: (page) => !page.endsWith('/404') && !page.includes('/data/') && !page.includes('/course-files/') }),
  ],
  vite: {
    resolve: { alias: { '@os': fileURLToPath(new URL('./src/os', import.meta.url)) } },
    build: { target: 'es2022' },
    worker: { format: 'es' },
  },
});
