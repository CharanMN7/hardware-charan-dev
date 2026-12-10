import inkform from '@inkform/astro';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, fontProviders } from 'astro/config';

// A fully static site, deployed as an assets-only Cloudflare Worker
// (wrangler.jsonc): no adapter, no server code. `build.format: 'file'` writes
// /blog.html and /blog/<slug>.html, which the Worker serves at /blog and
// /blog/<slug> (html_handling: drop-trailing-slash): the same URLs, without
// trailing slashes, that the Next.js site used.
export default defineConfig({
  site: 'https://hardware.charan.dev',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    // Inkform's blog (content/blog/*.mdx) rendered inside this site's own
    // pages; Inkform adds no routes of its own.
    inkform({ docs: false, contentRoot: './content' }),
    sitemap({ filter: (page) => !page.endsWith('/404') }),
  ],
  fonts: [
    {
      // Inter, as next/font served it: self-hosted, the latin subset of the
      // variable font, preloaded, with a metric-matched fallback so the swap
      // doesn't shift layout. The file comes from @fontsource-variable/inter,
      // so builds need no font CDN.
      provider: fontProviders.local(),
      name: 'Inter',
      cssVariable: '--font-inter',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          {
            src: ['@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],
            weight: '100 900',
            style: 'normal',
            unicodeRange: [
              'U+0000-00FF',
              'U+0131',
              'U+0152-0153',
              'U+02BB-02BC',
              'U+02C6',
              'U+02DA',
              'U+02DC',
              'U+0304',
              'U+0308',
              'U+0329',
              'U+2000-206F',
              'U+20AC',
              'U+2122',
              'U+2191',
              'U+2193',
              'U+2212',
              'U+2215',
              'U+FEFF',
              'U+FFFD',
            ],
          },
        ],
      },
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
