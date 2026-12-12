import { settings } from './settings'
import { createStore, keep, log, useStore } from './store'
import type { Form, Input, Scheme } from './types'

/**
 * Runtime environment: the *effective* form factor, input, scheme, motion and
 * performance mode, derived from settings + device signals. Mirrored onto
 * <html data-*> so CSS can react without JS.
 */
export interface Env {
  form: Form
  input: Input
  scheme: Scheme
  motion: 'full' | 'reduced'
  perf: 'full' | 'lite'
  /** Why auto mode picked lite, for the Settings app. */
  perfReason: string | null
  vw: number
  vh: number
  /** Window is visible (document not hidden). Live work pauses when false. */
  visible: boolean
  /** prefers-reduced-transparency: themes drop translucency (not the rest of lite). */
  transparency: 'full' | 'reduced'
  /** Installed desktop PWA with Window Controls Overlay: height of the title bar area, else 0. */
  wco: number
}

const mq = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null)
const coarse = mq('(pointer: coarse)')
const fine = mq('(pointer: fine)')
const darkQ = mq('(prefers-color-scheme: dark)')
const reducedQ = mq('(prefers-reduced-motion: reduce)')
const transQ = mq('(prefers-reduced-transparency: reduce)')

type WCO = EventTarget & { visible: boolean; getTitlebarAreaRect(): DOMRect }
const wcoApi = (typeof navigator !== 'undefined' ? (navigator as Navigator & { windowControlsOverlay?: WCO }).windowControlsOverlay : undefined)

function detectTouch(): boolean {
  return !!coarse?.matches || (navigator.maxTouchPoints > 1 && !fine?.matches)
}

function detectForm(w: number, prev: Form | null, touch: boolean): Form {
  // Narrow windows are phones (with hysteresis: enter below 600, leave above 640).
  // Touch devices with a phone-sized *screen* are phones in any orientation. The
  // screen is used, not the viewport, because the on-screen keyboard shrinks
  // the viewport height and must never flip a tablet into the phone shell.
  const narrow = prev === 'phone' ? w < 640 : w < 600
  if (narrow || (touch && Math.min(screen.width, screen.height) < 560)) return 'phone'
  if (touch) return 'tablet'
  return 'desktop'
}

/** Typing in a field (keyboard likely up): hold the form steady. */
const editing = () => {
  const a = document.activeElement as HTMLElement | null
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)
}

/**
 * Static hints that a device is low-end (see docs/research/performance.md §7.4).
 * Careful with CPU cores: WebKit reports 4 for every device under 8 cores, so
 * "cores <= 4" would send every iPhone to lite. Device memory is Chromium-only
 * and bucketed (Android 1/2/4/8, elsewhere 2..32 since Chrome 147).
 */
function staticPerfHint(): string | null {
  const n = navigator as Navigator & { deviceMemory?: number; cpuPerformance?: number; connection?: { saveData?: boolean } }
  if (n.connection?.saveData) return 'Data Saver is on'
  const mem = n.deviceMemory
  const android = /Android/i.test(n.userAgent)
  if (mem && mem <= (android ? 2 : 4)) return `${mem} GB device memory`
  const tier = n.cpuPerformance
  if (tier === 1) return 'Low-end CPU'
  if (tier === 2 && mem && mem <= 4) return 'Low-end CPU and memory'
  const cores = n.hardwareConcurrency
  if (!tier && mem !== undefined && cores && cores <= 2) return `${cores} CPU cores`
  const probe = readProbe()
  if (probe?.slow) return probe.reason
  return null
}

/** Result of a previous boot probe, applied from the next start (never mid-session). */
const PROBE_KEY = 'os.perfProbe'
type Probe = { slow: boolean; reason: string; ua: string; at: number }
function readProbe(): Probe | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROBE_KEY) || 'null') as Probe | null
    if (!p || p.ua !== navigator.userAgent || Date.now() - p.at > 7 * 864e5) return null
    return p
  } catch {
    return null
  }
}
function writeProbe(slow: boolean, reason: string) {
  try {
    localStorage.setItem(PROBE_KEY, JSON.stringify({ slow, reason, ua: navigator.userAgent, at: Date.now() }))
  } catch {
    /* ignore */
  }
}

function compute(prev?: Env): Env {
  const s = settings.get()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const touch = detectTouch()
  const input: Input = s.input === 'auto' ? (touch ? 'touch' : 'mouse') : s.input
  let form: Form = s.form === 'auto' ? detectForm(vw, prev?.form ?? null, input === 'touch') : s.form
  if (prev && s.form === 'auto' && form !== prev.form && editing() && vw === prev.vw) form = prev.form
  const scheme: Scheme = s.scheme === 'auto' ? (darkQ?.matches ? 'dark' : 'light') : s.scheme
  const motion = reducedQ?.matches ? 'reduced' : 'full'
  let perf: 'full' | 'lite' = 'full'
  let perfReason: string | null = null
  if (s.perf === 'lite') {
    perf = 'lite'
    perfReason = 'Turned on in Settings'
  } else if (s.perf === 'auto') {
    perfReason = staticPerfHint()
    if (perfReason) perf = 'lite'
  }
  const transparency = transQ?.matches ? 'reduced' : 'full'
  const wco = wcoApi?.visible ? Math.round(wcoApi.getTitlebarAreaRect().height) : 0
  return { form, input, scheme, motion, perf, perfReason, vw, vh, visible: document.visibilityState !== 'hidden', transparency, wco }
}

export const env = keep('env', () => createStore<Env>(compute()))

function applyRoot(e: Env) {
  const d = document.documentElement.dataset
  if (d.form !== e.form) d.form = e.form
  if (d.input !== e.input) d.input = e.input
  if (d.scheme !== e.scheme) d.scheme = e.scheme
  if (d.motion !== e.motion) d.motion = e.motion
  if (d.perf !== e.perf) d.perf = e.perf
  if (d.transparency !== e.transparency) d.transparency = e.transparency
  const w = e.wco ? 'on' : 'off'
  if (d.wco !== w) d.wco = w
}

function refresh() {
  const prev = env.get()
  const next = compute(prev)
  // Only publish when something changed: vw/vh changes alone still publish so
  // the window manager can clamp, but that is cheap (one selector per window).
  if (
    prev.form !== next.form || prev.input !== next.input || prev.scheme !== next.scheme ||
    prev.motion !== next.motion || prev.perf !== next.perf || prev.perfReason !== next.perfReason ||
    prev.vw !== next.vw || prev.vh !== next.vh || prev.visible !== next.visible ||
    prev.transparency !== next.transparency || prev.wco !== next.wco
  ) {
    env.set(next)
    applyRoot(next)
  }
}

let raf = 0
function scheduleRefresh() {
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    refresh()
  })
}

export function startEnv() {
  applyRoot(env.get())
  window.addEventListener('resize', scheduleRefresh, { passive: true })
  // Synchronous: rAF does not run in hidden tabs, so a deferred refresh would never publish visible=false.
  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('focusout', scheduleRefresh)
  for (const q of [coarse, fine, darkQ, reducedQ, transQ]) q?.addEventListener('change', scheduleRefresh)
  wcoApi?.addEventListener('geometrychange', scheduleRefresh)
  settings.subscribe(scheduleRefresh)
  sampleFrames()
}

/**
 * Auto perf mode, part 2: a boot probe, done at most once a week. It measures
 * frames while something must animate (the first seconds after boot, when the
 * desktop and its first windows paint) and compares the 75th percentile with
 * the display's own refresh interval. A steady ~33 ms is "power saving", not
 * "slow". The result only applies from the next start; if this session looks
 * slow we *offer* lite with a toast instead of flipping the UI under the user.
 */
function sampleFrames() {
  if (settings.get().perf !== 'auto' || env.get().perf === 'lite' || readProbe()) return
  const times: number[] = []
  let last = 0
  const start = performance.now()
  let longFrames = 0
  let po: PerformanceObserver | null = null
  try {
    po = new PerformanceObserver(l => {
      for (const e of l.getEntries() as (PerformanceEntry & { blockingDuration?: number })[]) if ((e.blockingDuration ?? 0) > 100) longFrames++
    })
    po.observe({ type: 'long-animation-frame', buffered: true })
  } catch {
    po = null
  }
  const tick = (t: number) => {
    if (last) times.push(t - last)
    last = t
    if (t - start < 2000) requestAnimationFrame(tick)
    else void finish()
  }
  const finish = async () => {
    po?.disconnect()
    if (document.visibilityState !== 'visible' || times.length < 10) return
    const sorted = [...times].sort((a, b) => a - b)
    const best = sorted[Math.floor(sorted.length * 0.05)] ?? 16.7
    const p75 = sorted[Math.floor(sorted.length * 0.75)] ?? 16.7
    let slow = (p75 > best * 1.6 && p75 > 25) || longFrames >= 3
    let reason = slow ? `Frames took ${Math.round(p75)} ms at start-up` : ''
    // Software rendering (no GPU raster) makes blur and shadows very slow.
    if (!slow && navigator.gpu) {
      try {
        const a = (await navigator.gpu.requestAdapter()) as (GPUAdapter & { info?: { isFallbackAdapter?: boolean } }) | null
        if (a?.info?.isFallbackAdapter) {
          slow = true
          reason = 'No graphics acceleration'
        }
      } catch {
        /* ignore */
      }
    }
    log('perf', 'boot probe', { p75: +p75.toFixed(1), best: +best.toFixed(1), longFrames, slow })
    writeProbe(slow, reason)
    if (slow) {
      const { notify } = await import('./notify')
      notify({
        title: 'Things look slow on this device',
        body: 'Lite mode turns off blur, shadows and animations.',
        icon: 'about',
        duration: 12000,
        action: { label: 'Use Lite', run: () => settings.set({ ...settings.get(), perf: 'lite' }) },
      })
    }
  }
  setTimeout(() => requestAnimationFrame(tick), 300)
}

export function useEnv<K extends keyof Env>(key: K): Env[K] {
  return useStore(env, e => e[key])
}
