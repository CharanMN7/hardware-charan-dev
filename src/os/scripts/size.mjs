// Bundle budgets (os repo: docs/research/performance.md §8). Prints raw/gzip/brotli
// per chunk and FAILS (exit 1) when the initial load or an engine chunk is over
// its cap. A site's own apps (src/site/...) are reported against the app budget
// but never fail the build (a 3D cabinet may need its weight).
// Sizes are in 1000-byte KB, gzip -9, like the research doc.
// Reads node_modules/.cache/os-desktop/bundle.json, written by the client build
// (src/os/astro/vite.ts), and dist/index.html. Run after `astro build`.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'

const root = process.cwd()
const dist = join(root, 'dist')
const reportFile = join(root, 'node_modules/.cache/os-desktop/bundle.json')
if (!existsSync(reportFile)) {
  console.error('size: no bundle report; run `astro build` first.')
  process.exit(1)
}
const { chunks } = JSON.parse(readFileSync(reportFile, 'utf8'))
const byFile = new Map(chunks.map(c => [c.file, c]))

const cache = new Map()
const size = f => {
  if (!cache.has(f)) {
    const b = readFileSync(join(dist, f))
    cache.set(f, { raw: b.length, gz: gzipSync(b, { level: 9 }).length, br: brotliCompressSync(b).length })
  }
  return cache.get(f)
}
const files = c => [c.file, ...c.css].filter(f => existsSync(join(dist, f)))
const sum = (list, field = 'gz') => [...new Set(list.flatMap(files))].reduce((n, f) => n + size(f)[field], 0)

// The initial load: what the home page's own module script pulls in statically, and its stylesheets.
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const scripts = [...html.matchAll(/<script[^>]+type="module"[^>]+src="\/([^"]+)"/g)].map(m => m[1])
const links = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="\/([^"]+)"/g)].map(m => m[1])
const initial = new Set()
;(function walk(list) {
  for (const f of list) {
    if (initial.has(f) || !byFile.has(f)) continue
    initial.add(f)
    walk(byFile.get(f).imports)
  }
})(scripts)
const initialChunks = [...initial].map(f => byFile.get(f))
const initialGz = sum(initialChunks) + links.filter(l => !initialChunks.some(c => c.css.includes(l))).reduce((n, f) => n + size(f).gz, 0)
const initialBr = sum(initialChunks, 'br') + links.filter(l => !initialChunks.some(c => c.css.includes(l))).reduce((n, f) => n + size(f).br, 0)

const label = c => c.source ?? `${c.file} (${c.modules[0] ?? 'shared'}${c.modules.length > 1 ? ` +${c.modules.length - 1}` : ''})`
const isSite = c => (c.source ?? c.modules[0] ?? '').startsWith('src/site/')
const rows = [['initial load (page script + static imports + CSS)', initialGz, initialBr, 95_000, 110_000, false]]
for (const c of chunks) {
  if (initial.has(c.file)) continue
  const src = c.source ?? ''
  const themeCode = c.modules.some(m => m.includes('/themes/')) && !c.dynamic
  // Glass's theme module is shared with Tron (which re-skins Glass's desktop), so it is split into a
  // shared chunk; it is still theme code and gets a theme's budget.
  const [budget, cap] = src.includes('/themes/') || themeCode ? [30_000, 40_000]
    : src.includes('/apps/') ? [20_000, 40_000]
    : [15_000, 20_000]
  rows.push([label(c), sum([c]), sum([c], 'br'), budget, cap, isSite(c) || src.startsWith('node_modules/')])
}
const page = readFileSync(join(dist, 'index.html'))
rows.push(['index.html', gzipSync(page, { level: 9 }).length, brotliCompressSync(page).length, 4_000, 6_000, false])

const kb = n => (n / 1000).toFixed(1).padStart(6)
let failed = 0
console.log('chunk'.padEnd(58), '  gzip', 'brotli', 'budget', '   cap')
for (const [name, gz, br, budget, cap, soft] of rows.sort((a, b) => b[1] - a[1])) {
  const over = gz > cap
  const flag = over ? (soft ? '  ! over cap (site code: not failing)' : '  ✗ OVER CAP') : gz > budget ? '  ! over budget' : ''
  if (over && !soft) failed++
  console.log(name.slice(-58).padEnd(58), kb(gz), kb(br), kb(budget), kb(cap) + flag)
}
if (existsSync(join(dist, 'assets'))) for (const f of readdirSync(join(dist, 'assets')).filter(f => f.endsWith('.wasm'))) console.log(`wasm ${f}: ${size(`assets/${f}`).raw} bytes`)
if (failed) {
  console.error(`\n${failed} chunk(s) over their hard cap.`)
  process.exit(1)
}
