/**
 * Launch parameters: `?app=notes&new=1` (manifest shortcuts, links) and files
 * opened with os from the operating system (PWA file_handlers → launchQueue):
 * they are imported into Documents/Pictures and opened with the right app.
 */
import { createFile, DOCS, ensureFs, PICS } from './fs'
import { kv } from './kv'
import { openNode } from './open'
import { ephemeral, settings, updateSettings } from './settings'
import { env } from './env'
import { commitRect, openApp, wm, workArea } from './wm'

type LaunchParams = { files: FileSystemFileHandle[] }

/**
 * The page's own launch request: `<div id="root" data-open="blog" data-args='{"slug":"…"}'>`,
 * set by the Astro route (/blog, /blog/<slug>, /resources) so a URL opens its app.
 */
export function handlePageLaunch(root: HTMLElement) {
  const app = root.dataset.open
  if (!app) {
    welcome()
    return
  }
  if (app === 'notfound') {
    void import('./notify').then(({ notify }) =>
      notify({ title: 'Page not found', body: `Nothing lives at ${location.pathname}.`, icon: 'search' }),
    )
    history.replaceState(null, '', '/')
    return
  }
  let args: Record<string, unknown> | undefined
  try {
    args = root.dataset.args ? (JSON.parse(root.dataset.args) as Record<string, unknown>) : undefined
  } catch {
    args = undefined
  }
  openApp(app, args)
}

/**
 * First visit to the desktop (/) with nothing restored: lay out what a new
 * visitor sees (firstVisit) and say hello once. Later visits start where the
 * visitor left off.
 */
function welcome() {
  if (settings.get().onboarded || ephemeral) return
  updateSettings({ onboarded: true })
  if (Object.keys(wm.get().wins).length) return
  firstVisit()
  void import('./notify').then(({ notify }) =>
    notify({
      title: 'Welcome to Hardware with Charan',
      body: 'A learning journal you can poke around in. Make it yours in Settings.',
      icon: 'about',
      duration: 8000,
      action: { label: 'Settings', run: () => openApp('settings') },
    }),
  )
}

/**
 * What a first-time visitor sees: the Parts Cabinet, the Gallery just in front
 * of its edge, and the Checklist lying on top of both. On phones and tablets
 * apps open full screen, the Checklist in front and the others behind it.
 */
function firstVisit() {
  const parts = openApp('parts')
  const gallery = openApp('gallery')
  const checklist = openApp('checklist')
  if (env.get().form !== 'desktop' || !gallery || !parts || !checklist) return
  const a = workArea()
  const pad = 16
  // Leave the desktop icons (two columns on the right) uncovered when there is room.
  const room = a.w - pad * 2 - (a.w >= 1180 ? 190 : 0)
  const clamp = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)))
  // From 720 px wide the Cabinet keeps its sidebar.
  const pw = room >= 1150 ? clamp(room * 0.6, 720, 1000) : clamp(room * 0.56, 560, 720)
  const ph = clamp(a.h - pad * 2 - 36, 420, 680)
  const gw = clamp(room * 0.48, 420, 760)
  const gh = clamp(a.h * 0.6, 340, 540)
  const gx = a.x + pad + room - gw
  commitRect(parts, { x: a.x + pad, y: a.y + pad, w: pw, h: ph })
  commitRect(gallery, { x: gx, y: a.y + pad + 28, w: gw, h: gh })
  const sheet = wm.get().wins[checklist]
  if (sheet) commitRect(checklist, { x: gx + Math.round(gw * 0.36), y: a.y + a.h - sheet.h + 18, w: sheet.w, h: sheet.h })
}

export function handleLaunch() {
  const q = new URLSearchParams(location.search)
  const app = q.get('app')
  if (app) {
    const args: Record<string, unknown> = {}
    for (const [k, v] of q) if (k !== 'app' && k !== 'source') args[k] = v === '1' ? true : v
    openApp(app, Object.keys(args).length ? args : undefined)
  }
  if (q.has('shared')) void importShared()
  if (q.has('app') || q.has('open') || q.has('source') || q.has('shared')) {
    // Drop one-shot params but keep ephemeral overrides (?theme=…) so a reload stays in that mode.
    for (const k of ['app', 'open', 'source', 'new', 'file', 'folder', 'tab', 'photo', 'shared']) q.delete(k)
    history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : ''))
  }

  const lq = (window as Window & { launchQueue?: { setConsumer(cb: (p: LaunchParams) => void): void } }).launchQueue
  lq?.setConsumer(async params => {
    if (!params.files?.length) return
    await ensureFs()
    for (const h of params.files) {
      const file = await h.getFile()
      const node = await createFile(file.type.startsWith('image/') ? PICS : DOCS, file.name, file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name) ? await file.text() : file)
      openNode(node)
    }
  })
}

/** Files and text shared to os from the OS share sheet (stored by the service worker). */
async function importShared() {
  const items = await kv.get<{ name: string; blob?: Blob; text?: string }[]>('share:inbox', 'blobs')
  if (!items?.length) return
  await kv.del('share:inbox', 'blobs')
  await ensureFs()
  for (const it of items) {
    const isImage = it.blob?.type.startsWith('image/')
    const node = await createFile(isImage ? PICS : DOCS, it.name, it.text ?? (it.blob as Blob))
    openNode(node)
  }
}

/** The service worker found a new build: offer a reload instead of swapping code under the user. */
export function listenForUpdates() {
  navigator.serviceWorker?.addEventListener('message', async e => {
    if ((e.data as { type?: string })?.type !== 'os-updated') return
    const { notify } = await import('./notify')
    notify({ title: 'os was updated', body: 'Reload to use the new version.', icon: 'about', duration: 0, action: { label: 'Reload', run: () => location.reload() } })
  })
}
