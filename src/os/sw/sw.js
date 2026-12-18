// os service worker (sites with the pwa feature). Generated at build time from
// src/os/sw/sw.js by the service-worker plugin (src/os/astro/vite.ts), which fills
// in BUILD (a hash) and PRECACHE (the home page's boot set).
// - Navigations to /: cache-first (the desktop opens instantly, even offline),
//   then revalidated in the background; when a new build is found, open pages
//   get an "os-updated" message and offer a reload.
// - Other pages (/blog, /blog/<slug>, /gallery): network-first, so they are
//   always that page; offline, the cached desktop opens instead.
// - /assets/* (hashed, immutable): cache-first, kept across builds, trimmed.
// - POST /share (share_target): files and text are put in IndexedDB for the
//   app to import, then the page is redirected to /?shared=1.
// Cross-origin requests are never touched.
const BUILD = '__BUILD__'
const PRECACHE = '__PRECACHE__'
const SHELL = `os-shell-${BUILD}`
const ASSETS = 'os-assets'
const MAX_ASSETS = 250

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys()
      // Keep the current shell and the newest previous one (pages still open may need it).
      const shells = keys.filter(k => k.startsWith('os-shell-') && k !== SHELL)
      await Promise.all(shells.slice(0, Math.max(0, shells.length - 1)).map(k => caches.delete(k)))
      const assets = await caches.open(ASSETS)
      const reqs = await assets.keys()
      for (const r of reqs.slice(0, Math.max(0, reqs.length - MAX_ASSETS))) await assets.delete(r)
      if (self.registration.navigationPreload) await self.registration.navigationPreload.disable()
      await self.clients.claim()
    })(),
  )
})

async function revalidateShell() {
  try {
    const res = await fetch('/', { cache: 'no-cache' })
    if (!res.ok) return
    const html = await res.clone().text()
    const cache = await caches.open(SHELL)
    const old = await cache.match('/')
    const oldHtml = old ? await old.text() : ''
    if (html !== oldHtml) {
      await cache.put('/', res)
      // A different index.html means a new build: tell open pages.
      if (oldHtml) for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'os-updated' })
    }
  } catch {
    /* offline: keep the cached shell */
  }
}

self.addEventListener('fetch', e => {
  const req = e.request
  const url = new URL(req.url)
  if (url.origin !== location.origin) return

  if (req.method === 'POST' && url.pathname === '/share') {
    e.respondWith(receiveShare(req))
    return
  }
  if (req.method !== 'GET') return

  if (req.mode === 'navigate') {
    if (url.pathname !== '/') {
      e.respondWith(fetch(req).catch(() => caches.match('/', { ignoreSearch: true }).then(hit => hit || Response.error())))
      return
    }
    e.respondWith(
      caches.match('/', { ignoreSearch: true }).then(hit => {
        e.waitUntil(revalidateShell())
        return hit || fetch(req)
      }),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.open(ASSETS).then(c =>
        c.match(req).then(hit => hit || fetch(req).then(res => (res.ok && c.put(req, res.clone()), res))),
      ),
    )
    return
  }

  e.respondWith(caches.match(req).then(hit => hit || fetch(req)))
})

/* ------------------------------------------------------------ share target */

function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('os', 1)
    r.onupgradeneeded = () => {
      for (const s of ['kv', 'files', 'blobs']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s)
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

async function receiveShare(req) {
  try {
    const form = await req.formData()
    const items = []
    for (const f of form.getAll('files')) if (f && typeof f !== 'string') items.push({ name: f.name || 'Shared file', blob: f })
    const text = [form.get('title'), form.get('text'), form.get('url')].filter(Boolean).join('\n')
    if (text) items.push({ name: 'Shared note.txt', text })
    const db = await idb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction('blobs', 'readwrite')
      tx.objectStore('blobs').put(items, 'share:inbox')
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    /* fall through to the redirect */
  }
  return Response.redirect('/?shared=1', 303)
}
