import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/**
 * Vite plugins for the desktop's client build (Astro runs Vite for the server
 * render too: these only act on the browser bundle).
 */

interface Chunk {
  type: 'chunk' | 'asset'
  fileName: string
  isEntry?: boolean
  isDynamicEntry?: boolean
  facadeModuleId?: string | null
  moduleIds?: string[]
  imports?: string[]
  dynamicImports?: string[]
  viteMetadata?: { importedCss: Set<string> }
}

/** Is this the browser build? (Vite 6+ environments; older Astro passes ssr in options.) */
function isClient(ctx: unknown, opts?: { ssr?: boolean }): boolean {
  const env = (ctx as { environment?: { name?: string; config?: { consumer?: string } } }).environment
  if (env?.config?.consumer) return env.config.consumer === 'client'
  if (env?.name) return env.name === 'client'
  return !opts?.ssr
}

/**
 * Writes node_modules/.cache/os-desktop/bundle.json after a client build: every
 * chunk with its source, imports and CSS. src/os/scripts/size.mjs reads it to
 * check the bundle budgets (Astro doesn't write Vite's manifest for us).
 */
export function bundleReport(root: URL): Plugin {
  return {
    name: 'os-desktop:bundle-report',
    apply: 'build',
    generateBundle(opts, bundle) {
      if (!isClient(this, opts as { ssr?: boolean })) return
      const rel = (id?: string | null) => (id ? id.replace(fileURLToPath(root), '').replace(/\?.*$/, '') : null)
      const chunks = Object.values(bundle as unknown as Record<string, Chunk>)
        .filter(c => c.type === 'chunk')
        .map(c => ({
          file: c.fileName,
          entry: !!c.isEntry,
          dynamic: !!c.isDynamicEntry,
          source: rel(c.facadeModuleId),
          modules: (c.moduleIds ?? []).map(rel).filter(Boolean),
          imports: c.imports ?? [],
          css: [...(c.viteMetadata?.importedCss ?? [])],
        }))
      const out = reportPath(root)
      mkdirSync(dirname(out), { recursive: true })
      writeFileSync(out, JSON.stringify({ builtAt: new Date().toISOString(), chunks }, null, 1))
    },
  }
}

const reportPath = (root: URL) => fileURLToPath(new URL('node_modules/.cache/os-desktop/bundle.json', root))

/**
 * Writes dist/sw.js from src/os/sw/sw.js (sites with the pwa feature), after
 * the pages are written: a build id and the boot set to precache, which is
 * exactly what the home page loads (its module script, that script's static
 * imports from the bundle report, and its stylesheets). Lazy chunks (apps,
 * other themes) are cached on first use, not up front.
 */
export function writeServiceWorker(root: URL, dist: URL, source: URL) {
  const html = readFileSync(new URL('index.html', dist), 'utf8')
  const report = existsSync(reportPath(root)) ? (JSON.parse(readFileSync(reportPath(root), 'utf8')) as { chunks: { file: string; imports: string[]; css: string[] }[] }) : { chunks: [] }
  const byFile = new Map(report.chunks.map(c => [c.file, c]))
  const files = new Set<string>(['/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'])
  const walk = (f: string) => {
    if (files.has(`/${f}`)) return
    files.add(`/${f}`)
    const c = byFile.get(f)
    c?.css.forEach(css => files.add(`/${css}`))
    c?.imports.forEach(walk)
  }
  for (const m of html.matchAll(/<script[^>]+type="module"[^>]+src="\/([^"]+)"/g)) walk(m[1])
  for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="(\/[^"]+)"/g)) files.add(m[1])
  const list = [...files].filter(f => f === '/' || existsSync(new URL(`.${f}`, dist))).sort()
  const build = createHash('sha256').update(list.join('\n') + html).digest('hex').slice(0, 12)
  const text = readFileSync(fileURLToPath(source), 'utf8').replace("'__BUILD__'", JSON.stringify(build)).replace("'__PRECACHE__'", JSON.stringify(list))
  writeFileSync(new URL('sw.js', dist), text)
}
