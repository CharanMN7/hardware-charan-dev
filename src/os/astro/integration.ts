import { fileURLToPath } from 'node:url'
import type { AstroIntegration } from 'astro'
import type { SiteConfig } from '../core/site'
import { bundleReport, writeServiceWorker } from './vite'

/**
 * The desktop's Astro integration (every site gets it from defineDesktopConfig
 * in ./config.ts). It injects the pages every site shares, so a site's
 * src/pages holds only its home, its 404 and its own apps' pages:
 *
 *   /blog, /blog/<slug>                     the Blog app (unless the site excludes it)
 *   /data/posts.json, /data/posts/<slug>.json   the Blog app's data (Inkform, at build time)
 *   /rss.xml                                the Blog's feed
 *   /gallery                                the Gallery app (unless excluded)
 *   /robots.txt
 *
 * and adds the bundle report (for the budgets, src/os/scripts/size.mjs) and, on
 * sites with the pwa feature, writes the service worker once the pages exist.
 */
export default function desktop(site: SiteConfig): AstroIntegration {
  const on = (app: string) => !site.apps?.exclude?.includes(app)
  let root: URL | undefined
  return {
    name: 'os-desktop',
    hooks: {
      'astro:config:setup': ({ injectRoute, updateConfig, config }) => {
        const route = (pattern: string, file: string) =>
          injectRoute({ pattern, entrypoint: fileURLToPath(new URL(`./routes/${file}`, import.meta.url)), prerender: true })
        if (on('blog')) {
          route('/blog', 'blog.astro')
          route('/blog/[slug]', 'blog-post.astro')
          route('/data/posts.json', 'posts.json.ts')
          route('/data/posts/[slug].json', 'post.json.ts')
          route('/rss.xml', 'rss.xml.ts')
        }
        if (on('gallery')) route('/gallery', 'gallery.astro')
        route('/robots.txt', 'robots.txt.ts')

        root = config.root
        updateConfig({ vite: { plugins: [bundleReport(config.root)] } })
      },
      'astro:build:done': ({ dir }) => {
        if (site.features?.pwa && root) writeServiceWorker(root, dir, new URL('../sw/sw.js', import.meta.url))
      },
    },
  }
}
