/**
 * The terminal's shell ("osh", or the site's name for it): a small tokenizer, a command set over the
 * virtual file system (@os/core/fs) and tab completion. No React in here:
 * commands write into an `Out` buffer that the App appends to its capped line
 * list, or into a file when the command line ends in `> file` / `>> file`.
 *
 * Two dialects share one implementation:
 *  - unix (retro, new os): `guest@os ~ %`, backslash escapes, 'single' quotes, $VARS
 *  - win  (exp, OS 7):     `C:\Users\guest>`, backslash is a path separator, %VARS%
 * The disk root is the user's home in both: `~` = `/` = `C:\Users\guest`.
 *
 * The site (SiteConfig.terminal) names the host and the shell, draws the logo,
 * and can add its own commands (src/site/terminal.ts, loaded with this file).
 */
import { appName, apps, getApp } from '@os/core/apps'
import { env } from '@os/core/env'
import {
  children, createFile, DESKTOP, DOCS, ensureFs, formatSize, getNode, isText, mkdir, move, pathOf, PICS,
  readBlob, readText, rename, ROOT, trash, writeFile, type FsNode,
} from '@os/core/fs'
import { openNode } from '@os/core/open'
import { settings, updateSettings, type PerfSetting } from '@os/core/settings'
import { site, type SiteTerminal, type TerminalIO } from '@os/core/site'
import { THEME_ORDER, themeManifests } from '@os/core/themes'
import type { AppManifest } from '@os/core/types'
import { openApp, wm } from '@os/core/wm'

export const USER = 'guest'
export const HOST = site.terminal?.host ?? site.id
/** The shell's name, in errors and `about`. */
const SH = site.terminal?.shell ?? 'osh'
/** Most lines the terminal keeps; older ones are dropped (bounded memory). */
export const CAP = 500
/** `cat` refuses files bigger than this: open them in Notes instead. */
const CAT_MAX = 1024 * 1024
const WIN_HOME = 'C:\\Users\\guest'
const SYSTEM = new Set([ROOT, DOCS, PICS, DESKTOP])

export type Style = 'unix' | 'win'
export type Tone = 'err' | 'dim' | 'ok'
export interface Prompt { uh: string; dir: string; sym: string }
export type LineData =
  | { kind: 'text'; text: string; tone?: Tone }
  | { kind: 'cmd'; prompt: Prompt; text: string; cancelled?: boolean }
  | { kind: 'cols'; items: { name: string; dir: boolean }[] }
  | { kind: 'fetch'; logo: string; rows: [string, string][] }
export type Line = LineData & { id: number }

/** Mutable per-window shell state. The App reads `cwd` back after each run. */
export interface Session {
  style: Style
  cwd: string
  prev: string | null
  themeName: string
  winId: string
}

export interface RunResult { out: LineData[]; cleared: boolean; exit: boolean }

class ShellError extends Error {}

/* ------------------------------------------------------------- output */

class Out {
  lines: LineData[] = []
  /** Set while stdout is redirected to a file. Errors and notes still show. */
  capture: string | null = null
  cleared = false
  exit = false

  private push(l: LineData) {
    this.lines.push(l)
    // Amortised trim: a huge `cat` never holds more than ~2×CAP line objects.
    if (this.lines.length > CAP * 2) this.lines = this.lines.slice(-CAP)
  }
  /** stdout, one line per `\n`. */
  print(text = '') {
    if (this.capture !== null) this.capture += text + '\n'
    else for (const t of text.split('\n')) this.push({ kind: 'text', text: t })
  }
  /** stdout without a trailing newline (echo -n). */
  write(text: string) {
    if (this.capture !== null) this.capture += text
    else this.push({ kind: 'text', text })
  }
  ok(text: string) {
    for (const t of text.split('\n')) this.push({ kind: 'text', text: t, tone: 'ok' })
  }
  /** Informational (stderr-like): never redirected. */
  note(text: string) {
    for (const t of text.split('\n')) this.push({ kind: 'text', text: t, tone: 'dim' })
  }
  err(text: string) {
    for (const t of text.split('\n')) this.push({ kind: 'text', text: t, tone: 'err' })
  }
  cols(items: { name: string; dir: boolean }[]) {
    if (!items.length) return
    if (this.capture !== null) this.capture += items.map(i => i.name).join('\n') + '\n'
    else this.push({ kind: 'cols', items })
  }
  fetch(logo: string, rows: [string, string][]) {
    if (this.capture !== null) this.capture += rows.map(([k, v]) => (k ? `${k}: ${v}` : v)).join('\n') + '\n'
    else this.push({ kind: 'fetch', logo, rows })
  }
}

interface Ctx { s: Session; out: Out; name: string }
type Cmd = (args: string[], c: Ctx) => number | Promise<number>

/* -------------------------------------------------------------- paths */

/** Normalise a path argument to `/`-separated form rooted at home. */
function norm(p: string, style: Style): string {
  let x = style === 'win' ? p.replace(/\\/g, '/') : p
  x = x.replace(/^[a-zA-Z]:(?=\/|$)/, '')
  if (/^\/users\/guest(\/|$)/i.test(x)) x = x.slice('/users/guest'.length) || '/'
  if (x === '~') x = '/'
  else if (x.startsWith('~/')) x = x.slice(1)
  return x || '.'
}

/** Resolve a path from the session's folder. Names match exactly first, then case-insensitively (like macOS and Windows disks). */
export function resolve(p: string, s: Pick<Session, 'style' | 'cwd'>): FsNode | undefined {
  const x = norm(p, s.style)
  let cur = x.startsWith('/') ? getNode(ROOT) : getNode(s.cwd)
  for (const part of x.split('/')) {
    if (!cur) return undefined
    if (!part || part === '.') continue
    if (part === '..') {
      cur = cur.parent ? getNode(cur.parent) : cur
      continue
    }
    if (cur.kind !== 'folder') return undefined
    const kids = children(cur.id)
    const lower = part.toLowerCase()
    cur = kids.find(k => k.name === part) ?? kids.find(k => k.name.toLowerCase() === lower)
  }
  return cur
}

/** Parent folder + new name for a path that may not exist yet. Returns an error string on failure. */
function target(p: string, s: Session): { parent: FsNode; name: string } | string {
  const x = norm(p, s.style).replace(/(.)\/+$/, '$1')
  const i = x.lastIndexOf('/')
  const dir = i < 0 ? '.' : i === 0 ? '/' : x.slice(0, i)
  const name = x.slice(i + 1)
  if (!name || name === '.' || name === '..') return 'Invalid name'
  const parent = resolve(dir, s)
  if (!parent) return 'No such file or directory'
  if (parent.kind !== 'folder') return 'Not a directory'
  return { parent, name }
}

/** True if `id` and all its ancestors exist and are not in the Trash. */
export function alive(id: string): boolean {
  for (let n = getNode(id); n; n = n.parent ? getNode(n.parent) : undefined) {
    if (n.trashed) return false
    if (n.id === ROOT) return true
  }
  return false
}

/**
 * Text for cat and >>: text types, plus untyped files (no or an unknown extension, e.g. README,
 * data.csv), which older versions stored as application/octet-stream although the shell wrote text.
 */
const textual = (n: FsNode) => isText(n) || n.mime === 'application/octet-stream'

const isInside = (folder: string, id: string) => {
  for (let n = getNode(id); n; n = n.parent ? getNode(n.parent) : undefined) if (n.id === folder) return true
  return false
}

export function winPath(id: string): string {
  const p = getNode(id) ? pathOf(id) : '/'
  return WIN_HOME + (p === '/' ? '' : p.replace(/\//g, '\\'))
}

const shown = (id: string, style: Style) => (style === 'win' ? winPath(id) : getNode(id) ? pathOf(id) : '/')

export function promptFor(s: Pick<Session, 'style' | 'cwd'>): Prompt {
  if (s.style === 'win') return { uh: '', dir: winPath(s.cwd), sym: '>' }
  const n = getNode(s.cwd)
  return { uh: `${USER}@${HOST}`, dir: !n || n.id === ROOT ? '~' : n.name, sym: ' % ' }
}

/* ------------------------------------------------------------- lexing */

type Tok = { v: string; op?: ';' | '&&' | '>' | '>>' | '|' }

function variable(name: string, s: Session): string | undefined {
  const k = name.toUpperCase()
  if (s.style === 'win') {
    if (k === 'USERNAME') return USER
    if (k === 'CD') return winPath(s.cwd)
    if (k === 'USERPROFILE' || k === 'HOMEPATH') return WIN_HOME
    if (k === 'COMPUTERNAME') return HOST.toUpperCase()
    return undefined
  }
  if (k === 'USER' || k === 'LOGNAME') return USER
  if (k === 'HOME') return '/'
  if (k === 'PWD') return shown(s.cwd, 'unix')
  if (k === 'SHELL') return `/bin/${SH}`
  if (k === 'HOST' || k === 'HOSTNAME') return HOST
  if (k === 'THEME') return s.themeName
  return ''
}

function lex(src: string, s: Session): Tok[] {
  const unix = s.style === 'unix'
  const toks: Tok[] = []
  let cur = ''
  let has = false
  const push = () => {
    if (has) toks.push({ v: cur })
    cur = ''
    has = false
  }
  const dollar = (i: number): number => {
    const m = /^\$(?:\{(\w+)\}|(\w+))/.exec(src.slice(i))
    if (!m) {
      cur += '$'
      return i + 1
    }
    cur += variable(m[1] ?? m[2], s) ?? ''
    return i + m[0].length
  }
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === ' ' || c === '\t') {
      push()
      i++
    } else if (c === "'" && unix) {
      const j = src.indexOf("'", i + 1)
      if (j < 0) throw new ShellError('unmatched quote')
      cur += src.slice(i + 1, j)
      has = true
      i = j + 1
    } else if (c === '"') {
      has = true
      i++
      while (i < src.length && src[i] !== '"') {
        if (unix && src[i] === '\\' && i + 1 < src.length && '"\\$`'.includes(src[i + 1])) {
          cur += src[i + 1]
          i += 2
        } else if (unix && src[i] === '$') i = dollar(i)
        else cur += src[i++]
      }
      if (i >= src.length) throw new ShellError('unmatched quote')
      i++
    } else if (c === '\\' && unix) {
      if (i + 1 < src.length) cur += src[i + 1]
      has = true
      i += 2
    } else if (c === ';') {
      push()
      toks.push({ v: ';', op: ';' })
      i++
    } else if (c === '&' && src[i + 1] === '&') {
      push()
      toks.push({ v: '&&', op: '&&' })
      i += 2
    } else if (c === '|') {
      push()
      toks.push({ v: '|', op: '|' })
      i += src[i + 1] === '|' ? 2 : 1
    } else if (c === '>') {
      push()
      const app = src[i + 1] === '>'
      toks.push({ v: app ? '>>' : '>', op: app ? '>>' : '>' })
      i += app ? 2 : 1
    } else if (c === '$' && unix) {
      has = true
      i = dollar(i)
    } else if (c === '%' && !unix) {
      const m = /^%(\w+)%/.exec(src.slice(i))
      const v = m ? variable(m[1], s) : undefined
      if (m && v !== undefined) {
        cur += v
        i += m[0].length
      } else {
        cur += c
        i++
      }
      has = true
    } else {
      cur += c
      has = true
      i++
    }
  }
  push()
  return toks
}

interface Step { argv: string[]; redirect?: { path: string; append: boolean }; and: boolean }

function parse(toks: Tok[]): Step[] {
  const steps: Step[] = []
  let cur: Step = { argv: [], and: false }
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.op === '|') throw new ShellError('pipes are not supported (yet)')
    if (t.op === '>' || t.op === '>>') {
      const file = toks[i + 1]
      if (!file || file.op) throw new ShellError(`parse error near \`${file?.v ?? '\\n'}'`)
      cur.redirect = { path: file.v, append: t.op === '>>' }
      i++
    } else if (t.op === ';' || t.op === '&&') {
      if (cur.argv.length) steps.push(cur)
      else if (t.op === '&&') throw new ShellError("parse error near `&&'")
      cur = { argv: [], and: t.op === '&&' }
    } else cur.argv.push(t.v)
  }
  if (cur.argv.length) steps.push(cur)
  return steps
}

/** -l -rf style flags (and /s /q for the win dialect). Unknown flags are ignored. */
function flags(args: string[], style: Style): { f: Set<string>; rest: string[] } {
  const f = new Set<string>()
  const rest: string[] = []
  let done = false
  for (const a of args) {
    if (!done && a === '--') done = true
    else if (!done && /^-[a-zA-Z]+$/.test(a)) for (const ch of a.slice(1)) f.add(ch)
    else if (!done && style === 'win' && /^\/[a-zA-Z?]$/.test(a)) f.add(a[1].toLowerCase())
    else rest.push(a)
  }
  return { f, rest }
}

/* ----------------------------------------------------------- history */

const HKEY = 'os.terminal.history'
const HMAX = 200
let hist: string[] | null = null

/** Shared by every terminal window, like a shell's history file. */
export function history(): string[] {
  if (!hist) {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(HKEY) ?? '[]')
      hist = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-HMAX) : []
    } catch {
      hist = []
    }
  }
  return hist
}

function saveHistory() {
  try {
    localStorage.setItem(HKEY, JSON.stringify(history()))
  } catch {
    /* private mode / quota: history stays in memory */
  }
}

export function pushHistory(cmd: string) {
  const h = history()
  if (h[h.length - 1] !== cmd) h.push(cmd)
  if (h.length > HMAX) h.splice(0, h.length - HMAX)
  saveHistory()
}

/* ---------------------------------------------------------- formatting */

const pad2 = (n: number) => String(n).padStart(2, '0')
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'short' })
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short' })

function lsDate(t: number): string {
  const d = new Date(t)
  const head = `${MONTH.format(d)} ${String(d.getDate()).padStart(2)}`
  return d.getFullYear() === new Date().getFullYear() ? `${head} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : `${head}  ${d.getFullYear()}`
}

function winDate(t: number): string {
  const d = new Date(t)
  const h = d.getHours() % 12 || 12
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}  ${pad2(h)}:${pad2(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`
}

function duration(ms: number): string {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`
}

const sizeOf = (n: FsNode) => (n.kind === 'folder' ? children(n.id).length : n.size)

/* ------------------------------------------------------------ commands */

const HELP: [string, string][] = [
  ['help', 'show this list'],
  ['ls [-l] [path]', 'list a folder (dir works too)'],
  ['cd [path]', 'change folder: ~ is home, .. goes up, - goes back'],
  ['pwd', 'print the current folder'],
  ['cat <file>', 'print a text file (type works too)'],
  ['echo <text>', 'print text; > file writes it, >> file appends'],
  ['mkdir [-p] <name>', 'make a folder (md)'],
  ['touch <file>', 'make an empty file'],
  ['rm [-r] <path>', 'move to the Trash; -r for folders (del)'],
  ['mv <from> <to>', 'move or rename (move, ren)'],
  ['cp <file> <to>', 'copy a file (copy)'],
  ['open <path|app|url>', 'open with the right app (start)'],
  ['clear', 'clear the screen (cls, Ctrl+L)'],
  ['history [-c]', 'recent commands (-c clears them)'],
  ['date', 'the date and time'],
  ['whoami', 'your user name'],
  ['theme [name]', 'show or switch the theme'],
  ['perf [auto|full|lite]', 'show or set the performance mode'],
  ['about', 'a summary of this system'],
  ...(getApp('blog') ? ([['blog [search]', 'open the blog, or a post whose title matches'], ['posts', 'list the blog posts']] as [string, string][]) : []),
  ['exit', 'close this window'],
]

const LOGO = site.terminal?.logo ?? String.raw`  ___  ___
 / _ \/ __|
| (_) \__ \
 \___/|___/`

/** The blog's index (a static JSON file written at build time). */
async function fetchPosts(): Promise<{ slug: string; title: string; date: string }[]> {
  try {
    const r = await fetch('/data/posts.json')
    return r.ok ? ((await r.json()) as { slug: string; title: string; date: string }[]) : []
  } catch {
    return []
  }
}

/** The site's own commands (src/site/terminal.ts), loaded with the Terminal. */
const siteTerminal: Promise<SiteTerminal | null> = site.terminal?.commands
  ? site.terminal.commands().then(
      m => m.default,
      () => null,
    )
  : Promise.resolve(null)

function findApp(q: string): AppManifest | undefined {
  const k = q.trim().toLowerCase()
  if (!k) return undefined
  return apps.find(a => a.id === k || a.name.toLowerCase() === k || Object.values(a.names ?? {}).some(n => n?.toLowerCase() === k))
}

function notFound(c: Ctx, path: string): number {
  if (c.s.style === 'win') c.out.err(c.name === 'cd' ? 'The system cannot find the path specified.' : 'The system cannot find the file specified.')
  else c.out.err(`${c.name}: ${path}: No such file or directory`)
  return 1
}

const ls: Cmd = (args, c) => {
  const { f, rest } = flags(args, c.s.style)
  const dirFmt = c.name === 'dir'
  const targets = rest.length ? rest : ['.']
  let status = 0
  targets.forEach((t, k) => {
    const n = resolve(t, c.s)
    if (!n) {
      if (dirFmt) c.out.err('File Not Found')
      else c.out.err(`ls: ${t}: No such file or directory`)
      status = 1
      return
    }
    const list = n.kind === 'folder' ? children(n.id) : [n]
    if (dirFmt) return dirListing(n, list, c)
    if (targets.length > 1 && n.kind === 'folder') {
      if (k) c.out.print('')
      c.out.print(`${t}:`)
    }
    if (f.has('l')) longListing(list, f.has('h'), c)
    else c.out.cols(list.map(x => ({ name: x.name, dir: x.kind === 'folder' })))
  })
  return status
}

function longListing(list: FsNode[], human: boolean, c: Ctx) {
  const sizes = list.map(n => (human && n.kind === 'file' ? formatSize(n.size).replace(' ', '') : String(sizeOf(n))))
  const w = Math.max(1, ...sizes.map(s => s.length))
  c.out.print(`total ${list.length}`)
  list.forEach((n, i) => {
    const perm = n.kind === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--'
    c.out.print(`${perm}  ${USER}  staff  ${sizes[i].padStart(w)} ${lsDate(n.modified)} ${n.name}`)
  })
}

function dirListing(n: FsNode, list: FsNode[], c: Ctx) {
  const folder = n.kind === 'folder' ? n : getNode(n.parent ?? ROOT)!
  c.out.print(' Volume in drive C is OS')
  c.out.print(` Directory of ${winPath(folder.id)}`)
  c.out.print('')
  const rows: FsNode[] = n.kind === 'folder' && n.id !== ROOT ? [{ ...n, name: '.' }, { ...n, name: '..' }, ...list] : list
  let files = 0
  let dirs = 0
  let bytes = 0
  for (const r of rows) {
    if (r.kind === 'folder') {
      dirs++
      c.out.print(`${winDate(r.modified)}    <DIR>          ${r.name}`)
    } else {
      files++
      bytes += r.size
      c.out.print(`${winDate(r.modified)} ${r.size.toLocaleString('en-US').padStart(17)} ${r.name}`)
    }
  }
  c.out.print(`${String(files).padStart(16)} File(s) ${bytes.toLocaleString('en-US').padStart(14)} bytes`)
  c.out.print(`${String(dirs).padStart(16)} Dir(s)`)
}

const cd: Cmd = (args, c) => {
  const { rest } = flags(args, c.s.style)
  const t = rest.join(' ').trim() || undefined
  if (!t && c.s.style === 'win') {
    c.out.print(winPath(c.s.cwd))
    return 0
  }
  if (t === '-') {
    if (!c.s.prev || !alive(c.s.prev)) {
      c.out.err('cd: no previous directory')
      return 1
    }
    ;[c.s.cwd, c.s.prev] = [c.s.prev, c.s.cwd]
    if (c.s.style === 'unix') c.out.print(shown(c.s.cwd, 'unix'))
    return 0
  }
  const n = resolve(t ?? '~', c.s)
  if (!n) {
    if (c.s.style === 'win') c.out.err('The system cannot find the path specified.')
    else c.out.err(`cd: no such file or directory: ${t}`)
    return 1
  }
  if (n.kind !== 'folder') {
    c.out.err(c.s.style === 'win' ? 'The directory name is invalid.' : `cd: not a directory: ${t}`)
    return 1
  }
  if (n.id !== c.s.cwd) {
    c.s.prev = c.s.cwd
    c.s.cwd = n.id
  }
  return 0
}

const cat: Cmd = async (args, c) => {
  const { rest } = flags(args, c.s.style)
  if (!rest.length) {
    c.out.err(`usage: ${c.name} <file>…`)
    return 1
  }
  let status = 0
  for (const t of rest) {
    const n = resolve(t, c.s)
    if (!n) {
      status = notFound(c, t)
      continue
    }
    if (n.kind === 'folder') {
      c.out.err(c.s.style === 'win' ? 'Access is denied.' : `cat: ${t}: Is a directory`)
      status = 1
    } else if (!textual(n)) {
      c.out.err(`${c.name}: ${t}: not a text file (${n.mime}, ${formatSize(n.size)}). Try: open ${t}`)
      status = 1
    } else if (n.size > CAT_MAX) {
      c.out.err(`${c.name}: ${t}: too big to print (${formatSize(n.size)}). Try: open ${t}`)
      status = 1
    } else {
      const text = await readText(n.id)
      c.out.print(text.endsWith('\n') ? text.slice(0, -1) : text)
    }
  }
  return status
}

const echo: Cmd = (args, c) => {
  if (c.s.style === 'unix' && args[0] === '-n') {
    c.out.write(args.slice(1).join(' '))
    return 0
  }
  if (c.s.style === 'win' && !args.length && c.name === 'echo') c.out.print('ECHO is on.')
  else c.out.print(args.join(' '))
  return 0
}

const mkdirCmd: Cmd = async (args, c) => {
  const { f, rest } = flags(args, c.s.style)
  if (!rest.length) {
    c.out.err(`usage: ${c.name} [-p] <folder>…`)
    return 1
  }
  let status = 0
  for (const t of rest) {
    if (resolve(t, c.s)) {
      if (!f.has('p')) {
        c.out.err(c.s.style === 'win' ? `A subdirectory or file ${t} already exists.` : `mkdir: ${t}: File exists`)
        status = 1
      }
      continue
    }
    // -p (and cmd's md, which always does this): create the missing parents too.
    if (f.has('p') || c.s.style === 'win') {
      const x = norm(t, c.s.style)
      let cur = x.startsWith('/') ? getNode(ROOT)! : getNode(c.s.cwd)!
      for (const part of x.split('/').filter(p => p && p !== '.')) {
        if (part === '..') {
          cur = cur.parent ? getNode(cur.parent)! : cur
          continue
        }
        const lower = part.toLowerCase()
        const next = children(cur.id).find(k => k.name.toLowerCase() === lower)
        if (next && next.kind !== 'folder') {
          c.out.err(`mkdir: ${t}: Not a directory`)
          status = 1
          break
        }
        cur = next ?? (await mkdir(cur.id, part))
      }
      continue
    }
    const tg = target(t, c.s)
    if (typeof tg === 'string') {
      c.out.err(`mkdir: ${t}: ${tg}`)
      status = 1
      continue
    }
    await mkdir(tg.parent.id, tg.name)
  }
  return status
}

const touch: Cmd = async (args, c) => {
  const { rest } = flags(args, c.s.style)
  if (!rest.length) {
    c.out.err('usage: touch <file>…')
    return 1
  }
  let status = 0
  for (const t of rest) {
    if (resolve(t, c.s)) continue // already there: nothing to do
    const tg = target(t, c.s)
    if (typeof tg === 'string') {
      c.out.err(`touch: ${t}: ${tg}`)
      status = 1
      continue
    }
    await createFile(tg.parent.id, tg.name, '')
  }
  return status
}

const rm: Cmd = async (args, c) => {
  const { f, rest } = flags(args, c.s.style)
  const dirOnly = c.name === 'rmdir' || c.name === 'rd'
  const recursive = f.has('r') || f.has('R') || f.has('s')
  if (!rest.length) {
    c.out.err(`usage: ${c.name} ${dirOnly ? '' : '[-r] '}<path>…`)
    return 1
  }
  let status = 0
  let moved = 0
  for (const t of rest) {
    const n = resolve(t, c.s)
    if (!n) {
      if (!f.has('f') && !f.has('q')) status = notFound(c, t)
      continue
    }
    if (SYSTEM.has(n.id)) {
      c.out.err(c.s.style === 'win' ? 'Access is denied.' : `${c.name}: ${t}: Operation not permitted`)
      status = 1
      continue
    }
    if (dirOnly && n.kind !== 'folder') {
      c.out.err(c.s.style === 'win' ? 'The directory name is invalid.' : `${c.name}: ${t}: Not a directory`)
      status = 1
      continue
    }
    if (n.kind === 'folder' && !recursive && (!dirOnly || children(n.id).length)) {
      c.out.err(dirOnly ? (c.s.style === 'win' ? 'The directory is not empty.' : `${c.name}: ${t}: Directory not empty`) : `${c.name}: ${t}: is a directory (use -r)`)
      status = 1
      continue
    }
    await trash(n.id)
    moved++
  }
  if (moved) c.out.note(`Moved ${moved === 1 ? '1 item' : `${moved} items`} to the Trash.`)
  return status
}

const mv: Cmd = async (args, c) => {
  const { rest } = flags(args, c.s.style)
  if (rest.length < 2) {
    c.out.err(`usage: ${c.name} <from>… <to>`)
    return 1
  }
  const dest = rest.pop()!
  const d = resolve(dest, c.s)
  let status = 0
  const fail = (msg: string) => {
    c.out.err(`${c.name}: ${msg}`)
    status = 1
  }
  if (rest.length > 1 && d?.kind !== 'folder') {
    fail(`${dest}: Not a directory`)
    return status
  }
  for (const t of rest) {
    const n = resolve(t, c.s)
    if (!n) {
      status = notFound(c, t)
      continue
    }
    if (SYSTEM.has(n.id)) {
      fail(`${t}: Operation not permitted`)
      continue
    }
    if (rest.length === 1 && d?.id === n.id) {
      // `dest` names the node itself (names match case-insensitively): `mv a.txt A.txt` and
      // `mv docs Docs` change only the case; `mv a.txt a.txt` does nothing.
      const tg = target(dest, c.s)
      if (typeof tg !== 'string' && tg.parent.id === n.parent && tg.name !== n.name) await rename(n.id, tg.name)
      continue
    }
    if (d?.kind === 'folder') {
      // Move into a folder, keeping the name.
      if (d.id === n.id || isInside(n.id, d.id)) {
        fail(`cannot move '${t}' into itself`)
        continue
      }
      const clash = children(d.id).find(k => k.name === n.name && k.id !== n.id)
      if (clash) {
        if (clash.kind === 'folder' || n.kind === 'folder') {
          fail(`${dest}/${n.name}: already exists`)
          continue
        }
        await trash(clash.id) // overwrite, recoverably
      }
      await move(n.id, d.id)
      continue
    }
    // Move and/or rename to a new path.
    const tg = target(dest, c.s)
    if (typeof tg === 'string') {
      fail(`${dest}: ${tg}`)
      continue
    }
    if (d) {
      if (n.kind === 'folder') {
        fail(`${dest}: already exists`)
        continue
      }
      await trash(d.id)
    }
    if (tg.parent.id === n.id || isInside(n.id, tg.parent.id)) {
      fail(`cannot move '${t}' into itself`)
      continue
    }
    if (n.parent !== tg.parent.id) await move(n.id, tg.parent.id)
    if (getNode(n.id)?.name !== tg.name) await rename(n.id, tg.name)
  }
  return status
}

const cp: Cmd = async (args, c) => {
  const { rest } = flags(args, c.s.style)
  if (rest.length < 2) {
    c.out.err(`usage: ${c.name} <file>… <to>`)
    return 1
  }
  const dest = rest.pop()!
  const d = resolve(dest, c.s)
  if (rest.length > 1 && d?.kind !== 'folder') {
    c.out.err(`${c.name}: ${dest}: Not a directory`)
    return 1
  }
  let status = 0
  let copied = 0
  for (const t of rest) {
    const n = resolve(t, c.s)
    if (!n) {
      status = notFound(c, t)
      continue
    }
    if (n.kind === 'folder') {
      c.out.err(`${c.name}: ${t} is a directory (not copied)`)
      status = 1
      continue
    }
    // Text stays a string in storage; anything else is copied as a Blob.
    const content = isText(n) ? await readText(n.id) : ((await readBlob(n.id)) ?? '')
    if (d?.kind === 'folder') {
      const clash = children(d.id).find(k => k.name === n.name)
      if (clash?.id === n.id) {
        c.out.err(`${c.name}: ${t} and ${dest}/${n.name} are identical (not copied)`)
        status = 1
        continue
      }
      if (clash?.kind === 'folder') {
        c.out.err(`${c.name}: ${dest}/${n.name}: is a directory`)
        status = 1
        continue
      }
      if (clash) await writeFile(clash.id, content)
      else await createFile(d.id, n.name, content)
    } else if (d) {
      if (d.id === n.id) {
        c.out.err(`${c.name}: ${t} and ${dest} are identical (not copied)`)
        status = 1
        continue
      }
      await writeFile(d.id, content)
    } else {
      const tg = target(dest, c.s)
      if (typeof tg === 'string') {
        c.out.err(`${c.name}: ${dest}: ${tg}`)
        status = 1
        continue
      }
      await createFile(tg.parent.id, tg.name, content)
    }
    copied++
  }
  if (c.s.style === 'win' && copied) c.out.print(`        ${copied} file(s) copied.`)
  return status
}

const open: Cmd = (args, c) => {
  const { f, rest } = flags(args, c.s.style)
  if (!rest.length) {
    c.out.err(`usage: ${c.name} <file|folder|app|url>   or   ${c.name} -a <app>`)
    return 1
  }
  if (f.has('a')) {
    const app = findApp(rest.join(' '))
    if (!app) {
      c.out.err(`Unable to find application named '${rest.join(' ')}'`)
      return 1
    }
    openApp(app.id)
    return 0
  }
  let status = 0
  for (const t of rest) {
    if (/^https?:\/\/\S+$/i.test(t)) {
      window.open(t, '_blank', 'noopener,noreferrer')
      continue
    }
    const n = resolve(t, c.s)
    if (n) {
      openNode(n)
      continue
    }
    const app = findApp(t)
    if (app) {
      openApp(app.id)
      continue
    }
    c.out.err(c.s.style === 'win' ? `The system cannot find the file ${t}.` : `The file ${t} does not exist.`)
    status = 1
  }
  return status
}

const historyCmd: Cmd = (args, c) => {
  const h = history()
  if (args[0] === '-c') {
    h.length = 0
    saveHistory()
    return 0
  }
  const w = String(h.length).length
  h.forEach((cmd, i) => c.out.print(`${String(i + 1).padStart(Math.max(4, w + 1))}  ${cmd}`))
  return 0
}

const date: Cmd = (_args, c) => {
  const d = new Date()
  if (c.s.style === 'win') {
    c.out.print(`The current date is: ${WEEKDAY.format(d)} ${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}`)
    return 0
  }
  const tz = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName')?.value ?? ''
  c.out.print(`${WEEKDAY.format(d)} ${MONTH.format(d)} ${String(d.getDate()).padStart(2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${tz} ${d.getFullYear()}`)
  return 0
}

const theme: Cmd = (args, c) => {
  const cur = settings.get().theme
  if (!args.length) {
    for (const m of themeManifests) c.out.print(`${m.id === cur ? '*' : ' '} ${m.id.padEnd(6)} ${m.name}`)
    c.out.note('Switch with: theme <name>')
    return 0
  }
  const q = args.join('').toLowerCase()
  const m = themeManifests.find(t => t.id === q || t.name.toLowerCase().replace(/\s+/g, '') === q)
  if (!m) {
    const soon = (THEME_ORDER as string[]).includes(q) ? ' is not installed yet' : ': no such theme'
    c.out.err(`theme: ${args.join(' ')}${soon} (installed: ${themeManifests.map(t => t.id).join(', ')})`)
    return 1
  }
  if (m.id === cur) c.out.print(`Already using ${m.name}.`)
  else {
    updateSettings({ theme: m.id })
    c.out.ok(`Switched to ${m.name}.`)
  }
  return 0
}

const perf: Cmd = (args, c) => {
  const set = settings.get().perf
  if (!args.length) {
    const e = env.get()
    c.out.print(`Performance mode: ${set} (now ${e.perf}${e.perfReason ? ` — ${e.perfReason}` : ''})`)
    c.out.note('Set with: perf auto | full | lite')
    return 0
  }
  const v = args[0].toLowerCase()
  if (v !== 'auto' && v !== 'full' && v !== 'lite') {
    c.out.err('usage: perf [auto|full|lite]')
    return 1
  }
  updateSettings({ perf: v as PerfSetting })
  c.out.ok(`Performance mode set to ${v}.`)
  return 0
}

function browser(): string {
  const ua = navigator.userAgent
  const pick = (re: RegExp, name: string) => {
    const m = re.exec(ua)
    return m ? `${name} ${m[1]}` : null
  }
  return pick(/Edg\/(\d+)/, 'Edge') ?? pick(/Firefox\/(\d+)/, 'Firefox') ?? pick(/Chrome\/(\d+)/, 'Chrome') ?? pick(/Version\/([\d.]+).*Safari/, 'Safari') ?? 'unknown'
}

const about: Cmd = async (_args, c) => {
  const nav = navigator as Navigator & { deviceMemory?: number; gpu?: unknown }
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory
  const e = env.get()
  const set = settings.get().perf
  const wins = wm.get().order.length
  const est = await navigator.storage?.estimate?.().catch(() => undefined)
  const t = themeManifests.find(m => m.id === settings.get().theme)
  const rows: [string, string][] = [
    ['', `${USER}@${HOST}`],
    ['', '-'.repeat(USER.length + HOST.length + 1)],
    ...(site.terminal?.about ?? ([['OS', `${site.name}, a desktop in your browser`]] as [string, string][])),
    ['Shell', SH],
    ['Theme', t?.name ?? c.s.themeName],
    ['Layout', `${e.form}, ${e.input} input, ${e.scheme}`],
    ['Performance', `${set}${set === 'auto' ? ` (now ${e.perf}${e.perfReason ? `: ${e.perfReason}` : ''})` : ''}`],
    ['WebGPU', nav.gpu ? 'available' : 'not available'],
    ['WebAssembly', typeof WebAssembly === 'object' ? 'available' : 'not available'],
    ['CPU', nav.hardwareConcurrency ? `${nav.hardwareConcurrency} cores` : 'unknown'],
    ['Memory', nav.deviceMemory ? `${nav.deviceMemory} GB or more` : 'not reported by this browser'],
    ['JS heap', mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(1)} MB of ${Math.round(mem.jsHeapSizeLimit / 1048576)} MB` : 'not reported by this browser'],
    ['Storage', est?.usage !== undefined ? `${formatSize(est.usage)} used${est.quota ? ` of ${formatSize(est.quota)}` : ''}` : 'unknown'],
    ['Windows', `${wins} open`],
    ['Display', `${screen.width}×${screen.height} @${Math.round(devicePixelRatio * 100) / 100}x, viewport ${e.vw}×${e.vh}`],
    ['Browser', browser()],
    ['Uptime', duration(performance.now())],
  ]
  c.out.fetch(LOGO, rows)
  return 0
}

const help: Cmd = async (_args, c) => {
  const extra = (await siteTerminal)?.help ?? []
  const rows = [...HELP.slice(0, -1), ...extra, HELP[HELP.length - 1]]
  const w = Math.max(...rows.map(([k]) => k.length)) + 2
  c.out.print('Commands:')
  for (const [k, v] of rows) c.out.print(`  ${k.padEnd(w)}${v}`)
  c.out.note('Keys: ↑ ↓ history · Tab completes · Ctrl+L clears · Ctrl+C cancels the line')
  return 0
}

const COMMANDS: Record<string, Cmd> = {
  help, ls, cd, pwd: (_a, c) => (c.out.print(shown(c.s.cwd, c.s.style)), 0), cat, echo, mkdir: mkdirCmd, touch, rm, mv, cp, open,
  clear: (_a, c) => ((c.out.lines = []), (c.out.cleared = true), 0),
  history: historyCmd, date, whoami: (_a, c) => (c.out.print(c.s.style === 'win' ? `${HOST}\\${USER}` : USER), 0),
  theme, perf, about,
  exit: (_a, c) => ((c.out.exit = true), 0),
}

if (getApp('blog')) {
  COMMANDS.blog = async (args, c) => {
    const q = args.join(' ').trim().toLowerCase()
    if (!q) return (openApp('blog'), 0)
    const posts = await fetchPosts()
    const hit = posts.find(p => p.slug === q || p.title.toLowerCase().includes(q))
    if (!hit) return (c.out.err(`no post matches “${q}”; try posts`), 1)
    openApp('blog', { slug: hit.slug })
    return 0
  }
  COMMANDS.posts = async (_a, c) => {
    const posts = await fetchPosts()
    if (!posts.length) return (c.out.print('no posts yet'), 0)
    for (const p of posts) c.out.print(`${p.date}  ${p.title}`)
    c.out.note('blog <words> opens one')
    return 0
  }
}

/** Other names for commands: the win dialect's, and a few unix habits. Values are [command, ...preset args]. */
const ALIASES: Record<string, string[]> = {
  dir: ['ls'], ll: ['ls', '-l'], la: ['ls'], cls: ['clear'], type: ['cat'], del: ['rm'], erase: ['rm'],
  rmdir: ['rm'], rd: ['rm'], copy: ['cp'], move: ['mv'], ren: ['mv'], rename: ['mv'], md: ['mkdir'],
  chdir: ['cd'], start: ['open'], neofetch: ['about'], ver: ['about'], '?': ['help'],
}

export const COMMAND_NAMES = [...Object.keys(COMMANDS), ...Object.keys(ALIASES).filter(a => a !== '?')].sort()

/** A site command runs with a small I/O object instead of the shell's internals. */
function siteCommand(run: SiteTerminal['commands'][string]): Cmd {
  return async (args, c) => {
    const io: TerminalIO = { print: t => c.out.print(t), note: t => c.out.note(t), err: t => c.out.err(t), open: (id, a) => void openApp(id, a) }
    return (await run(args, io)) ?? 0
  }
}
void siteTerminal.then(t => {
  if (!t) return
  for (const [name, run] of Object.entries(t.commands)) if (!COMMANDS[name]) COMMANDS[name] = siteCommand(run)
  COMMAND_NAMES.splice(0, COMMAND_NAMES.length, ...new Set([...COMMAND_NAMES, ...Object.keys(t.commands)].sort()))
})

async function exec(argv: string[], s: Session, out: Out): Promise<number> {
  let [name, ...args] = argv
  name = name.toLowerCase()
  // cmd accepts `cd..`, `cd\` and `echo.` without a space.
  const glued = /^(cd|chdir)([.\\/].*)$/.exec(name)
  if (glued) {
    name = 'cd'
    args = [argv[0].slice(glued[1].length), ...args]
  }
  if (name === 'echo.') {
    out.print('')
    return 0
  }
  const alias = ALIASES[name]
  if (!COMMANDS[alias ? alias[0] : name]) await siteTerminal
  const run = COMMANDS[alias ? alias[0] : name]
  if (!run) {
    if (s.style === 'win') out.err(`'${argv[0]}' is not recognized as an internal or external command,\noperable program or batch file.`)
    else out.err(`${SH}: command not found: ${argv[0]}`)
    return 127
  }
  const c: Ctx = { s, out, name }
  try {
    return await run(alias ? [...alias.slice(1), ...args] : args, c)
  } catch (e) {
    out.err(`${name}: ${e instanceof Error ? e.message : String(e)}`)
    return 1
  }
}

/** Write captured stdout to a file for `>` / `>>`. */
async function redirect(path: string, text: string, append: boolean, s: Session, out: Out): Promise<boolean> {
  const n = resolve(path, s)
  if (n) {
    if (n.kind === 'folder') {
      out.err(`${SH}: ${path}: is a directory`)
      return false
    }
    if (append && !textual(n)) {
      out.err(`${SH}: ${path}: not a text file`)
      return false
    }
    await writeFile(n.id, append ? (await readText(n.id)) + text : text)
    return true
  }
  const tg = target(path, s)
  if (typeof tg === 'string') {
    out.err(`${SH}: ${path}: ${tg}`)
    return false
  }
  await createFile(tg.parent.id, tg.name, text)
  return true
}

/** Run one command line (`a; b && c > file`). Mutates `s.cwd` / `s.prev`. */
export async function run(line: string, s: Session): Promise<RunResult> {
  const out = new Out()
  await ensureFs()
  if (!alive(s.cwd)) s.cwd = ROOT
  let steps: Step[]
  try {
    steps = parse(lex(line, s))
  } catch (e) {
    out.err(`${SH}: ${e instanceof Error ? e.message : String(e)}`)
    return { out: out.lines, cleared: false, exit: false }
  }
  let status = 0
  for (const step of steps) {
    if (step.and && status !== 0) continue
    if (step.redirect) out.capture = ''
    status = await exec(step.argv, s, out)
    if (step.redirect) {
      const text = out.capture ?? ''
      out.capture = null
      if (!(await redirect(step.redirect.path, text, step.redirect.append, s, out))) status = 1
    }
    if (out.exit) break
    // A command may have trashed the folder we are in.
    if (!alive(s.cwd)) s.cwd = ROOT
  }
  return { out: out.lines, cleared: out.cleared, exit: out.exit }
}

/* ---------------------------------------------------------- completion */

const UNIX_SPECIAL = /[\s'"\\$&;|<>()*?!#`]/g

/**
 * Tab completion of command names (first word) and paths (other words).
 * One match completes it; several complete their common prefix, and when
 * nothing more can be added the candidates are returned for listing.
 */
export function complete(line: string, cursor: number, s: Session): { line: string; cursor: number } | { options: { name: string; dir: boolean }[] } | null {
  const unix = s.style === 'unix'
  const before = line.slice(0, cursor)
  const after = line.slice(cursor)
  // Find where the current word starts, honouring quotes and escapes.
  let start = 0
  let q: string | null = null
  for (let i = 0; i < before.length; i++) {
    const ch = before[i]
    if (q) {
      if (ch === q) q = null
    } else if (ch === '\\' && unix) i++
    else if (ch === '"' || (ch === "'" && unix)) q = ch
    else if (' ;&|>'.includes(ch)) start = i + 1
  }
  const head = before.slice(0, start)
  const raw = before.slice(start)
  let word = raw
  if (word.startsWith('"') || (unix && word.startsWith("'"))) word = word.slice(1).replace(/["']$/, '')
  if (unix) word = word.replace(/\\(.)/g, '$1')

  const segment = head.split(/;|&&/).pop() ?? ''
  const isCmd = segment.trim() === ''
  if (isCmd) {
    const lw = word.toLowerCase()
    const names = COMMAND_NAMES.filter(n => n.startsWith(lw))
    return finish(head, word, '', names.map(n => ({ name: n, dir: false })), after, unix, true)
  }

  if (!getNode(ROOT)) return null // file system not loaded yet
  const cmd = segment.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  const w = unix ? word : word.replace(/\\/g, '/')
  const slash = w.lastIndexOf('/')
  const dirPart = word.slice(0, slash + 1)
  const base = w.slice(slash + 1)
  const dir = slash >= 0 ? resolve(dirPart || '/', s) : getNode(s.cwd)
  if (!dir || dir.kind !== 'folder') return null
  let kids = children(dir.id)
  if (['cd', 'chdir', 'rmdir', 'rd', 'md', 'mkdir'].includes(cmd)) kids = kids.filter(k => k.kind === 'folder')
  const lb = base.toLowerCase()
  const matches = kids.filter(k => k.name.toLowerCase().startsWith(lb)).map(k => ({ name: k.name, dir: k.kind === 'folder' }))
  return finish(head, base, dirPart, matches, after, unix, false)
}

function finish(
  head: string, base: string, dirPart: string, matches: { name: string; dir: boolean }[], after: string, unix: boolean, isCmd: boolean,
): { line: string; cursor: number } | { options: { name: string; dir: boolean }[] } | null {
  if (!matches.length) return null
  const quote = (text: string, closed: boolean) => {
    if (unix) return text.replace(UNIX_SPECIAL, '\\$&')
    if (!/[\s&()^,;=]/.test(text)) return text
    return closed ? `"${text}"` : `"${text}`
  }
  const sep = unix ? '/' : '\\'
  let word: string
  let tail = ''
  if (matches.length === 1) {
    const m = matches[0]
    word = quote(dirPart + m.name + (m.dir && !isCmd ? sep : ''), true)
    tail = m.dir && !isCmd ? '' : ' '
  } else {
    // Longest common prefix (case-insensitive), spelled like the first match.
    let p = matches[0].name
    for (const m of matches) {
      let i = 0
      while (i < p.length && i < m.name.length && p[i].toLowerCase() === m.name[i].toLowerCase()) i++
      p = p.slice(0, i)
    }
    if (p.length <= base.length) return { options: matches }
    word = quote(dirPart + p, false)
  }
  const next = head + word + tail
  return { line: next + after, cursor: next.length }
}

/* -------------------------------------------------------------- banner */

/**
 * "Last login" is the previous page session that opened a terminal. Read and
 * stamped once per page load (module scope), so StrictMode double renders and
 * extra windows all agree.
 */
const lastLogin = (() => {
  try {
    const v = Number(localStorage.getItem('os.terminal.last'))
    localStorage.setItem('os.terminal.last', String(Date.now()))
    return v > 0 ? v : null
  } catch {
    return null
  }
})()

export function banner(style: Style, themeId: string, themeName: string): LineData[] {
  if (style === 'win') {
    const ver = themeId === 'exp' ? '1.0' : themeId === 'os7' ? '7.0' : '1.0' // our own versions, not the originals' build numbers
    return [
      { kind: 'text', text: `${themeName} [Version ${ver}]` },
      { kind: 'text', text: site.terminal?.copyright ?? `(C) ${site.name}. All rights reserved.` },
      { kind: 'text', text: '' },
      { kind: 'text', text: 'Type help for a list of commands.', tone: 'dim' },
      { kind: 'text', text: '' },
    ]
  }
  const lines: LineData[] = []
  if (lastLogin) {
    const d = new Date(lastLogin)
    lines.push({ kind: 'text', text: `Last login: ${WEEKDAY.format(d)} ${MONTH.format(d)} ${String(d.getDate()).padStart(2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} on ttys000` })
  }
  lines.push({ kind: 'text', text: 'Type help for a list of commands.', tone: 'dim' })
  return lines
}

/** The per-theme window title name ("Console" in exp/OS 7). */
export function terminalName(themeId: Parameters<typeof appName>[1]): string {
  const app = apps.find(a => a.id === 'terminal')
  return app ? appName(app, themeId) : 'Terminal'
}
