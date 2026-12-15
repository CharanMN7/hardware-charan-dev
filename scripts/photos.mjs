/**
 * The Gallery's photo library: resizes photos and puts them, with the index the
 * app reads, in the R2 bucket behind https://photos.charan.dev. Both sites
 * (hardware.charan.dev and os.devsforfun.com) show the change at once; neither
 * needs a deploy.
 *
 *   npm run photos -- add ~/Pictures/bench            a folder, files, or https links (UploadThing…)
 *   npm run photos -- add desk.heic --album "Workbench" --title "New desk" --alt "A desk with…"
 *   npm run photos -- list
 *   npm run photos -- set <id> --title "…" --alt "…" --album "…" --taken 2026-10-03
 *   npm run photos -- set <id> --site hardware        show it on one site only (hardware, os or both)
 *   npm run photos -- remove <id>…
 *
 * Every copy is WebP without metadata: no location, no camera details. Only the
 * day a photo was taken is read from the original, for sorting and its caption.
 * Uploads use wrangler's login (`npx wrangler login`). `--local <dir>` writes
 * to a folder instead of R2, to try things out.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import sharp from 'sharp'

const run = promisify(execFile)
const BUCKET = 'charan-photos'
const PUBLIC = 'https://photos.charan.dev'
const WIDTHS = [400, 800, 1200, 1800, 2560]
const QUALITY = 80
const SITES = ['hardware', 'os', 'both']
const PICTURE = /\.(jpe?g|png|webp|avif|heic|heif|tiff?)$/i

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(['album', 'title', 'alt', 'taken', 'site', 'local'].map(k => [k, { type: 'string' }])),
})
const [command, ...rest] = positionals
const tmp = mkdtempSync(join(tmpdir(), 'photos-'))

/* -------------------------------------------------------------- storage */

async function readIndex() {
  if (opt.local) {
    try {
      return JSON.parse(readFileSync(join(opt.local, 'index.json'), 'utf8'))
    } catch {
      return { photos: [] }
    }
  }
  const r = await fetch(`${PUBLIC}/index.json?at=${Date.now()}`)
  if (r.status === 404) return { photos: [] } // a new library
  // Anything else unexpected must stop here: writing a fresh index would drop every photo from the sites.
  if (!r.ok) throw new Error(`Could not read the current index (${r.status}). Nothing was changed.`)
  return r.json()
}

async function put(key, body, type, cache) {
  if (opt.local) {
    const to = join(opt.local, key)
    mkdirSync(dirname(to), { recursive: true })
    return writeFileSync(to, body)
  }
  const file = join(tmp, key.replaceAll('/', '-'))
  writeFileSync(file, body)
  await run('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--remote', '--file', file, '--content-type', type, '--cache-control', cache])
}

async function del(key) {
  if (opt.local) return rmSync(join(opt.local, key), { force: true })
  await run('npx', ['wrangler', 'r2', 'object', 'delete', `${BUCKET}/${key}`, '--remote'])
}

async function writeIndex(photos) {
  photos.sort((a, b) => (b.taken ?? b.added).localeCompare(a.taken ?? a.added))
  await put('index.json', JSON.stringify({ photos }), 'application/json', 'public, max-age=60')
}

/* --------------------------------------------------------------- photos */

/** Files, folders (not their subfolders) and links, as local files. */
async function collect(sources) {
  const files = []
  for (const s of sources) {
    if (/^https?:/.test(s)) {
      const r = await fetch(s)
      const type = r.headers.get('content-type') ?? ''
      if (!r.ok || !type.startsWith('image/')) throw new Error(`Not a picture: ${s} (${r.status} ${type})`)
      const file = join(tmp, `link-${files.length}.${type.slice(6).split(/[+;]/)[0]}`)
      writeFileSync(file, Buffer.from(await r.arrayBuffer()))
      files.push(file)
    } else if (statSync(s).isDirectory()) {
      files.push(...readdirSync(s).filter(f => PICTURE.test(f) && !f.startsWith('.')).sort().map(f => join(s, f)))
    } else files.push(s)
  }
  return files
}

/** sharp's build can't decode iPhone HEIC; macOS can. */
async function decodable(file) {
  if (!/^\.hei[cf]$/i.test(extname(file))) return file
  const out = join(tmp, `${basename(file)}.png`)
  await run('sips', ['-s', 'format', 'png', file, '--out', out])
  return out
}

/** The day it was taken: the earliest timestamp in the EXIF block (the others are later edits). */
async function takenOn(file) {
  const { exif } = await sharp(file).metadata().catch(() => ({}))
  const stamps = exif?.toString('latin1').match(/(?:19|20)\d\d:[01]\d:[0-3]\d \d\d:\d\d:\d\d/g)
  return stamps?.sort()[0].slice(0, 10).replaceAll(':', '-')
}

async function add(file) {
  const id = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12)
  const src = await decodable(file)
  const upright = sharp(src).rotate()
  const { width, height } = await upright.toBuffer({ resolveWithObject: true }).then(r => r.info)
  const top = Math.min(width, WIDTHS.at(-1))
  const ws = [...WIDTHS.filter(w => w < top), top]
  for (const w of ws) {
    const copy = await sharp(src).rotate().resize({ width: w }).webp({ quality: QUALITY, smartSubsample: true }).toBuffer()
    await put(`${id}/${w}.webp`, copy, 'image/webp', 'public, max-age=31536000, immutable')
  }
  const tiny = await sharp(src).rotate().resize({ width: 20, height: 20, fit: 'inside' }).flatten().toBuffer()
  const [r, g, b] = (await sharp(tiny).stats()).channels.map(c => Math.round(c.mean))
  const blur = await sharp(tiny).blur(0.8).webp({ quality: 40 }).toBuffer()
  return {
    id,
    w: top,
    h: Math.round((top * height) / width),
    ws,
    color: `#${[r, g ?? r, b ?? r].map(v => v.toString(16).padStart(2, '0')).join('')}`,
    blur: `data:image/webp;base64,${blur.toString('base64')}`,
    alt: opt.alt ?? opt.title ?? 'Photo',
    title: opt.title,
    album: opt.album,
    taken: opt.taken ?? (await takenOn(file)),
    added: new Date().toISOString().slice(0, 10),
    ...site(),
  }
}

/* ------------------------------------------------------------- commands */

const commands = {
  async add() {
    const files = await collect(rest)
    if (!files.length) throw new Error('No pictures found.')
    const { photos } = await readIndex()
    for (const f of files) {
      const p = await add(f)
      const old = photos.findIndex(x => x.id === p.id)
      // The same picture again: keep what was written about it unless this run says otherwise.
      if (old >= 0) photos[old] = { ...p, ...photos[old], ...given() }
      else photos.push(p)
      console.log(`${p.id}  ${p.w} × ${p.h}  ${basename(f)}${old >= 0 ? '  (already there)' : ''}`)
    }
    await writeIndex(photos)
  },
  async list() {
    for (const p of (await readIndex()).photos) console.log([p.id, p.site ?? 'both', p.taken ?? '—', p.album ?? '—', p.title ?? '—', p.alt].join('  '))
  },
  async set() {
    const { photos } = await readIndex()
    const p = photos.find(x => x.id === rest[0])
    if (!p) throw new Error(`No photo ${rest[0]}`)
    Object.assign(p, given())
    await writeIndex(photos)
  },
  async remove() {
    const { photos } = await readIndex()
    const gone = photos.filter(p => rest.includes(p.id))
    if (!gone.length) throw new Error('No photo with that id')
    await writeIndex(photos.filter(p => !gone.includes(p)))
    for (const p of gone) for (const w of p.ws) await del(`${p.id}/${w}.webp`)
  },
}
/** A photo without a site is on both. */
const site = () => (opt.site === undefined ? {} : { site: opt.site === 'both' ? undefined : opt.site })
const given = () => ({ ...Object.fromEntries(['title', 'alt', 'album', 'taken'].filter(k => opt[k] !== undefined).map(k => [k, opt[k] || undefined])), ...site() })

try {
  if (!commands[command]) throw new Error('Use add, list, set or remove (see the top of scripts/photos.mjs).')
  if (opt.site !== undefined && !SITES.includes(opt.site)) throw new Error(`--site is ${SITES.join(', ')}.`)
  await commands[command]()
} catch (e) {
  console.error(e.stderr?.trim() || e.message)
  process.exitCode = 1
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
