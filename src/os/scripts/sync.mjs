// The engine sync. src/os is owned by the os repo (github.com/devsForFun/os); every
// desktop site carries a byte-identical copy next to its own src/site. Run from a
// site's root:
//
//   npm run os:sync                         copy src/os (and the os-desktop skill) from ../os at main
//   npm run os:sync -- --from <path> --ref <branch|tag|sha>
//   npm run os:sync -- --dirty              copy the os checkout's working tree (local iteration only)
//   npm run os:check                        fail if src/os differs from what was synced (`build` runs it)
//
// A sync copies exactly one commit of the os repo (git archive), so
// os-engine.lock.json names what src/os is; it records a hash of every file,
// which os:check compares. It also adds the npm packages the engine needs
// (src/os/engine.json) to package.json; run `npm install` after.
//
// Never edit src/os in a site: change the engine in the os repo, then sync. What
// a site may change is in src/site (see .claude/skills/os-desktop/reference/sites.md).
// In the os repo itself (package.json "osEngine": "source") os:check passes.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const ROOT = process.cwd()
const LOCK = join(ROOT, 'os-engine.lock.json')
/** What a sync owns in a site: the engine and the skill that explains it. */
const OWNED = ['src/os', '.claude/skills/os-desktop']
/** macOS litter (the external drive writes ._ files next to everything). */
const junk = name => name === '.DS_Store' || name.startsWith('._')

const { values: opt } = parseArgs({
  options: {
    check: { type: 'boolean' },
    from: { type: 'string', default: '../os' },
    ref: { type: 'string', default: 'main' },
    dirty: { type: 'boolean' },
  },
})

function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir).sort()) {
    if (junk(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

/**
 * sha256 of a file. Text (no NUL byte) is hashed with LF line ends, so a site's
 * line-ending normalisation (`* text=auto` in .gitattributes, core.autocrlf)
 * never reads as an edit: a fresh clone on the build machine must pass os:check.
 */
function hashFile(f) {
  const buf = readFileSync(f)
  const text = !buf.includes(0)
  return createHash('sha256').update(text ? Buffer.from(buf.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : buf).digest('hex')
}

/** sha256 of every owned file, keyed by its path from the repo root. */
function hashes(root) {
  const files = {}
  for (const base of OWNED) for (const f of walk(join(root, base))) files[relative(root, f).split('\\').join('/')] = hashFile(f)
  return files
}

const pkg = () => JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

function check() {
  if (pkg().osEngine === 'source') {
    console.log('os:check: this is the engine\'s own repo (src/os is the source); nothing to check.')
    return
  }
  if (!existsSync(LOCK)) {
    console.error('os:check: no os-engine.lock.json. Run `npm run os:sync` to copy the engine from the os repo.')
    process.exit(1)
  }
  const lock = JSON.parse(readFileSync(LOCK, 'utf8'))
  const now = hashes(ROOT)
  const changed = Object.keys(lock.files).filter(f => now[f] && now[f] !== lock.files[f])
  const missing = Object.keys(lock.files).filter(f => !now[f])
  const added = Object.keys(now).filter(f => !lock.files[f])
  if (!changed.length && !missing.length && !added.length) {
    console.log(`os:check: src/os is os@${lock.commit.slice(0, 7)}${lock.dirty ? ' (+ uncommitted changes)' : ''}, unchanged.`)
    return
  }
  console.error('os:check: src/os differs from the engine it was synced from (os@' + lock.commit.slice(0, 7) + ').')
  for (const f of changed) console.error(`  changed  ${f}`)
  for (const f of added) console.error(`  added    ${f}`)
  for (const f of missing) console.error(`  missing  ${f}`)
  console.error('Make engine changes in the os repo and run `npm run os:sync`; put site changes in src/site.')
  process.exit(1)
}

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
}

function sync() {
  if (pkg().osEngine === 'source') {
    console.error('os:sync: this is the engine\'s own repo; sync goes from here to the sites.')
    process.exit(1)
  }
  const from = resolve(ROOT, opt.from)
  if (!existsSync(join(from, 'src/os/core/site.ts'))) {
    console.error(`os:sync: ${from} is not the os repo (no src/os/core/site.ts). Pass --from <path to the os repo>.`)
    process.exit(1)
  }
  // A ref is a branch, tag or commit name: never an option for git.
  if (!opt.dirty && (!opt.ref || opt.ref.startsWith('-'))) {
    console.error(`os:sync: --ref takes a branch, tag or commit of the os repo, not "${opt.ref}".`)
    process.exit(1)
  }
  const commit = git(from, 'rev-parse', '--verify', '--end-of-options', `${opt.dirty ? 'HEAD' : opt.ref}^{commit}`)
  const tmp = mkdtempSync(join(tmpdir(), 'os-sync-'))
  try {
    if (opt.dirty) {
      for (const base of OWNED) if (existsSync(join(from, base))) cpSync(join(from, base), join(tmp, base), { recursive: true, filter: s => !junk(s.split('/').pop() ?? '') })
    } else {
      const present = OWNED.filter(base => git(from, 'ls-tree', '--name-only', commit, base))
      const tar = join(tmp, 'engine.tar')
      execFileSync('git', ['-C', from, 'archive', '--format=tar', '-o', tar, commit, ...present])
      execFileSync('tar', ['-xf', tar, '-C', tmp])
    }
    for (const base of OWNED) {
      rmSync(join(ROOT, base), { recursive: true, force: true })
      if (existsSync(join(tmp, base))) cpSync(join(tmp, base), join(ROOT, base), { recursive: true })
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  const dirty = !!opt.dirty && git(from, 'status', '--porcelain', '--', ...OWNED) !== ''
  const lock = { repo: 'devsForFun/os', ref: opt.dirty ? 'working tree' : opt.ref, commit, dirty, syncedAt: new Date().toISOString(), files: hashes(ROOT) }
  writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n')
  console.log(`os:sync: src/os is now os@${commit.slice(0, 7)} (${lock.ref}${dirty ? ', with uncommitted changes' : ''}), ${Object.keys(lock.files).length} files.`)

  // The engine's npm packages, at the engine's ranges.
  const engine = JSON.parse(readFileSync(join(ROOT, 'src/os/engine.json'), 'utf8'))
  const p = pkg()
  const changes = []
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, range] of Object.entries(engine[field] ?? {})) {
      const other = field === 'dependencies' ? 'devDependencies' : 'dependencies'
      if (p[other]?.[name]) delete p[other][name]
      if (p[field]?.[name] === range) continue
      p[field] = { ...p[field], [name]: range }
      changes.push(`${name}@${range}`)
    }
    if (p[field]) p[field] = Object.fromEntries(Object.entries(p[field]).sort(([a], [b]) => a.localeCompare(b)))
  }
  if (changes.length) {
    writeFileSync(join(ROOT, 'package.json'), JSON.stringify(p, null, 2) + '\n')
    console.log(`os:sync: package.json now asks for ${changes.join(', ')}. Run npm install.`)
  }
}

if (opt.check) check()
else sync()
