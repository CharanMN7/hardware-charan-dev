/**
 * Notes' module-level state, shared by every Notes window:
 *  - view preferences (persisted in localStorage, a few bytes)
 *  - first-line previews for the list. File bodies are never kept: a preview is
 *    read once per file version, trimmed to one line, and the text is dropped.
 */
import { getNode, readText, type FsNode } from '@os/core/fs'
import { createStore } from '@os/core/store'

export interface Prefs { mono: boolean; wrap: boolean; /** px; 0 = theme default */ size: number }

const PREFS_KEY = 'os.notes.prefs'
function readPrefs(): Prefs {
  const d: Prefs = { mono: false, wrap: true, size: 0 }
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>) }
  } catch {
    return d
  }
}
export const prefs = createStore<Prefs>(readPrefs())
prefs.subscribe(() => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs.get()))
  } catch {
    /* private mode: keep in memory */
  }
})
export const setPrefs = (p: Partial<Prefs>) => prefs.set(s => ({ ...s, ...p }))

export const SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32]

/* ------------------------------------------------------------- previews */

/** `m` is the file's `modified` time the preview belongs to; PENDING = written by us, write in flight. */
const PENDING = -1
const previews = new Map<string, { m: number; text: string }>()
/** Bumped when previews change, so lists re-render once per batch. */
export const previewVersion = createStore(0)

/** Extensions Notes names its files with. */
export const NOTE_EXT = /\.(txt|md|json)$/i
const NOTE_MIME = new Set(['text/plain', 'text/markdown', 'application/json'])
/** A note by its name or by its content type, so renaming a note (e.g. to "Plan v2.0") never hides it. */
export const isNote = (n: FsNode) => n.kind === 'file' && (NOTE_EXT.test(n.name) || NOTE_MIME.has(n.mime))

/** First non-blank line, at most 120 characters. Scans only the start of the text. */
export function firstLine(text: string): string {
  let i = 0
  const n = Math.min(text.length, 4000)
  while (i < n && text.charCodeAt(i) <= 32) i++
  let j = text.indexOf('\n', i)
  if (j < 0 || j - i > 120) j = Math.min(text.length, i + 120)
  return text.slice(i, j).trim()
}

export const getPreview = (id: string) => previews.get(id)?.text

/** Record a preview from text we already have in memory (the editor), skipping a re-read. */
export function rememberPreview(id: string, text: string, pending = false) {
  const prev = previews.get(id)
  const line = firstLine(text)
  previews.set(id, { m: pending ? PENDING : (getNode(id)?.modified ?? 0), text: line })
  if (prev?.text !== line) previewVersion.set(v => v + 1)
}

const queue: string[] = []
let pumping = false

/** Ask for previews of these files; missing or stale ones are read one by one in the background. */
export function wantPreviews(nodes: FsNode[]) {
  for (const n of nodes) {
    const p = previews.get(n.id)
    if (p && (p.m === n.modified || p.m === PENDING)) continue
    if (n.size > 2_000_000) {
      previews.set(n.id, { m: n.modified, text: '' })
      continue
    }
    if (!queue.includes(n.id)) queue.push(n.id)
  }
  void pump()
}

async function pump() {
  if (pumping) return
  pumping = true
  let changed = 0
  while (queue.length) {
    const id = queue.shift()!
    const n = getNode(id)
    const p = previews.get(id)
    if (!n || (p && (p.m === n.modified || p.m === PENDING))) continue
    try {
      const line = firstLine(await readText(id))
      const cur = previews.get(id)
      if (cur?.m === PENDING) continue // the editor wrote a newer version meanwhile
      previews.set(id, { m: n.modified, text: line })
      changed++
    } catch {
      /* unreadable: leave without preview */
    }
    // Publish in batches so a big folder does not re-render the list per file.
    if (changed >= 16) {
      previewVersion.set(v => v + 1)
      changed = 0
    }
  }
  pumping = false
  if (changed) previewVersion.set(v => v + 1)
}

/* ---------------------------------------------------------------- counts */

/** Words and characters (Unicode code points) in one pass, without allocating. */
export function countText(text: string): { words: number; chars: number } {
  let words = 0
  let chars = 0
  let inWord = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 0xdc00 || c > 0xdfff) chars++ // skip low surrogates: one char per code point
    const space = c === 32 || (c >= 9 && c <= 13) || c === 160 || c === 0x2028 || c === 0x2029 || c === 0x3000
    if (space) inWord = false
    else if (!inWord) {
      inWord = true
      words++
    }
  }
  return { words, chars }
}
