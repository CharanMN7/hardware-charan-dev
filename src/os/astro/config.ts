import { fileURLToPath } from 'node:url'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import inkform from '@inkform/astro'
import type { AstroIntegration, AstroUserConfig } from 'astro'
import { defineConfig } from 'astro/config'
import site from '../../site/config'
import desktop from './integration'

export interface DesktopConfigOptions {
  /** The site's own integrations, after the engine's. */
  integrations?: AstroIntegration[]
  /** Paths left out of the sitemap besides /404 and /data/, e.g. '/course-files/'. */
  sitemapExclude?: string[]
  /** Folder for hashed build files (default 'assets'): `/assets/*` is cached for a year. */
  assets?: string
  /** More Vite settings, merged over the engine's. */
  vite?: AstroUserConfig['vite']
}

/**
 * The Astro config every desktop site uses (its astro.config.ts is
 * `export default defineDesktopConfig()`): a fully static build, every page
 * the desktop (src/os/astro/Desktop.astro), served without trailing slashes
 * (`build.format: 'file'` writes /blog.html for /blog), React for the
 * desktop, Inkform for the blog (content/blog/*.mdx), a sitemap, the engine's
 * shared pages (./integration.ts), and the @os / @site aliases.
 */
export function defineDesktopConfig(options: DesktopConfigOptions = {}) {
  const exclude = ['/404', '/data/', ...(options.sitemapExclude ?? [])]
  return defineConfig({
    site: site.url,
    output: 'static',
    // The desktop fills the viewport; Astro's dev toolbar would sit on top of the Dock.
    devToolbar: { enabled: false },
    trailingSlash: 'never',
    build: { format: 'file', assets: options.assets ?? 'assets' },
    integrations: [
      react(),
      // Inkform's blog: content/blog/*.mdx, listed and rendered at build time into /data/posts*.json. Inkform adds no routes.
      inkform({ docs: false, contentRoot: './content' }),
      sitemap({ filter: page => !exclude.some(x => new URL(page).pathname.startsWith(x)) }),
      desktop(site),
      ...(options.integrations ?? []),
    ],
    vite: {
      ...options.vite,
      resolve: {
        ...options.vite?.resolve,
        alias: {
          '@os': fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, ''),
          '@site': fileURLToPath(new URL('../../site/', import.meta.url)).replace(/\/$/, ''),
          ...(options.vite?.resolve?.alias as Record<string, string> | undefined),
        },
      },
      build: { target: 'es2022', ...options.vite?.build },
      worker: { format: 'es', ...options.vite?.worker },
    },
  })
}
