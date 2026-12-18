/**
 * Launch parameters: the page's own app (an Astro route sets data-open on
 * #root), `?app=notes&new=1` (manifest shortcuts, links), and files opened
 * with os from the operating system (PWA file_handlers → launchQueue): they
 * are imported into Documents/Pictures and opened with the right app.
 */
import { BRAND } from './brand'
import { env } from './env'
import { createFile, DOCS, ensureFs, PICS } from './fs'
import { kv } from './kv'
import { openNode } from './open'
import { ephemeral, settings, updateSettings } from './settings'
import { site } from './site'
import { commitRect, openApp, wm, workArea } from './wm'

type LaunchParams = { files: FileSystemFileHandle[] }

/**
 * The page's own launch request: `<div id="root" data-open="blog" data-args='{"slug":"…"}'>`,
 * set by the Astro route (/blog, /blog/<slug>, /gallery, a site app's page) so
 * a URL opens its app. `notfound` (the 404 page) says so and goes home. The
 * home page has no data-open: a first visit gets the site's welcome.
 */
export function handlePageLaunch(root: HTMLElement) {
  // A host that answers unknown paths with the home page (os's CloudFront) is a 404 too.
  const app = root.dataset.open ?? (location.pathname !== '/' && location.pathname !== '/index.html' ? 'notfound' : undefined)
  if (!app) {
    welcome()
    return
  }
  if (app === 'notfound') {
    const path = location.pathname // read now: the address is cleaned up before the message shows
    void import('./notify').then(({ notify }) => notify({ title: 'Page not found', body: `Nothing lives at ${path}.`, icon: 'search' }))
    history.replaceState(null, '', `/${location.search}`)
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
 * First visit to the desktop (/) with nothing restored: the site's first-visit
 * layout (SiteConfig.welcome.firstVisit) and its hello, once. Later visits
 * start where the visitor left off. Sites without a welcome get neither.
 */
function welcome() {
  const w = site.welcome
  if (!w?.toast && !w?.firstVisit) return
  if (settings.get().onboarded || ephemeral) return
  updateSettings({ onboarded: true })
  if (Object.keys(wm.get().wins).length) return
  w.firstVisit?.({
    openApp: (id, args) => openApp(id, args) ?? undefined,
    place: (id, rect) => commitRect(id, rect),
    size: id => {
      const win = wm.get().wins[id]
      return win ? { w: win.w, h: win.h } : undefined
    },
    area: () => workArea(),
    form: env.get().form,
  })
  const toast = w.toast
  if (toast)
    void import('./notify').then(({ notify }) =>
      notify({ title: toast.title, body: toast.body, icon: 'about', duration: 8000, action: { label: 'Settings', run: () => openApp('settings') } }),
    )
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
    notify({ title: `${BRAND.name} was updated`, body: 'Reload to use the new version.', icon: 'about', duration: 0, action: { label: 'Reload', run: () => location.reload() } })
  })
}
