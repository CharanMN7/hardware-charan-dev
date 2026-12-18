import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useWindowMenus } from '@os/core/appkit'
import { BRAND } from '@os/core/brand'
import { useEnv } from '@os/core/env'
import { dither } from '@os/core/dither'
import { decodeFitted } from '@os/core/image'
import { kv, requestPersistence } from '@os/core/kv'
import { canInstallNow, fullscreenSupported, install, toggleFullscreen, usePwa } from '@os/core/pwa'
import { updateSettings, useSetting, type Settings } from '@os/core/settings'
import { hasFeature } from '@os/core/site'
import { themeManifests, useTheme } from '@os/core/themes'
import type { AppProps, IconName } from '@os/core/types'
import { appStyle } from '@os/core/styles'
import { Button, Checkbox, Field, Group, Input, Segmented, Select, Sidebar, SidebarItem, Switch } from '@os/ui'
import css from './settings.css?inline'

appStyle('settings', css)

type Tab = 'appearance' | 'theme' | 'performance' | 'desktop' | 'device' | 'clock'
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'appearance', label: 'Appearance', icon: 'paint' },
  { id: 'performance', label: 'Performance', icon: 'about' },
  // Installing, starting at sign-in, home page: os.devsforfun.com's own (the pwa feature).
  ...(hasFeature('pwa') ? [{ id: 'desktop' as const, label: 'Make it your desktop', icon: 'computer' as const }] : []),
  { id: 'device', label: 'Device', icon: 'drive' },
  { id: 'clock', label: 'Date & time', icon: 'clock' },
]

/**
 * The section list for the active theme: a theme with its own SettingsPanel
 * gets an extra section after Appearance, and the general one is renamed so
 * the two never share a label.
 */
function useTabs() {
  const theme = useTheme()
  return useMemo(() => {
    if (!theme.SettingsPanel) return TABS
    const label = theme.settingsLabel ?? theme.name
    return TABS.flatMap(t =>
      t.id === 'appearance'
        ? [{ ...t, label: label === t.label ? 'Theme & Wallpaper' : t.label }, { id: 'theme' as const, label, icon: 'paint' as const }]
        : [t],
    )
  }, [theme])
}

export default function SettingsApp({ winId, args }: AppProps) {
  const tabs = useTabs()
  // Opens on the theme's own section when it has one (Glass, Tron), else Appearance.
  const [want, setTab] = useState<Tab>((args?.tab as Tab) ?? (tabs.some(t => t.id === 'theme') ? 'theme' : 'appearance'))
  // A theme section only exists while its theme is active.
  const tab = tabs.some(t => t.id === want) ? want : 'appearance'
  const form = useEnv('form')
  const [phoneList, setPhoneList] = useState(form === 'phone' && !args?.tab)
  // Settings is a single window: every new open request (new args object) switches tab.
  useEffect(() => {
    if (args?.tab) setTab(args.tab as Tab)
  }, [args])
  useWindowMenus(winId, useMemo(() => [{ label: 'View', items: tabs.map(t => ({ label: t.label, checked: t.id === tab, onSelect: () => setTab(t.id) })) }], [tab, tabs]))

  if (form === 'phone' && phoneList)
    return (
      <div className="set-phone-list os-scroll">
        {tabs.map(t => (
          <SidebarItem key={t.id} icon={t.icon} label={t.label} onClick={() => { setTab(t.id); setPhoneList(false) }} />
        ))}
      </div>
    )

  return (
    <div className="set-root" data-form={form}>
      {form !== 'phone' && (
        <Sidebar label="Settings sections">
          {tabs.map(t => (
            <SidebarItem key={t.id} icon={t.icon} label={t.label} current={t.id === tab} onClick={() => setTab(t.id)} />
          ))}
        </Sidebar>
      )}
      <div className="set-pane os-scroll">
        {form === 'phone' && (
          <Button variant="ghost" onClick={() => setPhoneList(true)}>
            ‹ All settings
          </Button>
        )}
        {tab === 'appearance' && <Appearance />}
        {tab === 'theme' && <ThemePanel />}
        {tab === 'performance' && <Performance />}
        {tab === 'desktop' && <MakeDesktop />}
        {tab === 'device' && <Device />}
        {tab === 'clock' && <ClockPane />}
      </div>
    </div>
  )
}

function Section({ title, children, hint }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="set-section">
      <h3 className="set-h">{title}</h3>
      {hint && <p className="os-hint">{hint}</p>}
      {children}
    </section>
  )
}

/* ------------------------------------------------------------ appearance */

/** The active theme's own settings (ThemeModule.SettingsPanel), possibly lazy. */
function ThemePanel() {
  const Panel = useTheme().SettingsPanel
  return Panel ? (
    <Suspense fallback={<div className="os-app-loading" aria-busy="true" />}>
      <Panel />
    </Suspense>
  ) : null
}

function Appearance() {
  const current = useSetting('theme')
  const scheme = useSetting('scheme')
  const live = useSetting('liveWallpaper')
  const chosen = useSetting('wallpaper')
  const theme = useTheme()
  const perf = useEnv('perf')
  const envScheme = useEnv('scheme')
  const [busy, setBusy] = useState(false)
  const [oneBit, setOneBit] = useState(true)
  const [note, setNote] = useState<string | null>(null)
  const walls = theme.wallpapers.filter(w => !w.scheme || w.scheme === envScheme)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setNote(null)
    try {
      if (theme.id === 'retro' && oneBit) {
        // Classic Mac look: Atkinson-dither to 1 bit at CSS-pixel size (WASM, in a worker).
        const r = await dither(file, { w: window.innerWidth, h: window.innerHeight })
        await kv.set(`wallpaper:${theme.id}`, r.blob, 'blobs')
        updateSettings(s => ({ wallpaper: { ...s.wallpaper, [theme.id]: 'custom' } }))
        setNote(`Dithered ${window.innerWidth}×${window.innerHeight} in ${Math.round(r.ms)} ms (${r.engine === 'wasm' ? 'WebAssembly' : 'JavaScript'}).`)
        return
      }
      // Decode straight to screen size: a 12 MP photo never lives in memory at full size.
      const max = Math.round(Math.max(screen.width, screen.height) * Math.min(2, devicePixelRatio))
      const bmp = await decodeFitted(file, max)
      const w = bmp.width
      const h = bmp.height
      const canvas = new OffscreenCanvas(w, h)
      canvas.getContext('2d')!.drawImage(bmp, 0, 0)
      bmp.close()
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })
      await kv.set(`wallpaper:${theme.id}`, blob, 'blobs')
      updateSettings(s => ({ wallpaper: { ...s.wallpaper, [theme.id]: 'custom' } }))
    } catch (e) {
      setNote((e as Error).message || 'That picture could not be used.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Section title="Theme">
        <div className="set-themes" role="radiogroup" aria-label="Theme">
          {themeManifests.map(t => (
            <button key={t.id} role="radio" aria-checked={t.id === current} className="set-theme" onClick={() => updateSettings({ theme: t.id })}>
              <span className="set-theme-preview" style={{ background: t.preview.background }}>
                <span className="set-theme-win" style={{ background: t.preview.chrome, borderColor: t.preview.accent }} />
              </span>
              <span className="set-theme-name">{t.name}</span>
            </button>
          ))}
        </div>
      </Section>
      {theme.features.dark && (
        <Section title="Appearance">
          <Segmented
            label="Color scheme"
            value={scheme}
            onChange={v => updateSettings({ scheme: v })}
            options={[
              { id: 'auto', label: 'Auto' },
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
            ]}
          />
        </Section>
      )}
      <Section title="Wallpaper">
        <div className="set-walls">
          {walls.map(w => (
            <button
              key={w.id}
              className="set-wall"
              aria-pressed={(chosen[theme.id] ?? walls[0]?.id) === w.id}
              title={w.name}
              style={{ background: w.css ?? w.lite }}
              onClick={() => updateSettings(s => ({ wallpaper: { ...s.wallpaper, [theme.id]: w.id } }))}
            >
              <span>{w.name}</span>
            </button>
          ))}
          <label className="set-wall set-wall-custom" aria-pressed={chosen[theme.id] === 'custom'}>
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={e => {
                void onFile(e.target.files?.[0])
                e.target.value = '' // allow picking the same file again
              }}
            />
            <span>{busy ? 'Preparing…' : 'Your photo…'}</span>
          </label>
        </div>
        {theme.id === 'retro' && <Checkbox label="Dither photos to 1-bit, like an early black-and-white screen" checked={oneBit} onChange={e => setOneBit(e.target.checked)} />}
        {note && <p className="os-hint">{note}</p>}
        {theme.wallpapers.some(w => w.live) && (
          <Switch
            label={`Live wallpaper (WebGPU)${perf === 'lite' ? ' — off in performance mode' : ''}`}
            checked={live}
            disabled={perf === 'lite'}
            onChange={e => updateSettings({ liveWallpaper: e.target.checked })}
          />
        )}
      </Section>
    </>
  )
}

/* ----------------------------------------------------------- performance */

function Performance() {
  const mode = useSetting('perf')
  const effective = useEnv('perf')
  const reason = useEnv('perfReason')
  const restore = useSetting('restoreSession')
  const [mem, setMem] = useState<string | null>(null)
  useEffect(() => {
    const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    if (m) setMem(`${(m.usedJSHeapSize / 1048576).toFixed(1)} MB JavaScript heap in use`)
  }, [])
  return (
    <>
      <Section
        title="Performance mode"
        hint={`Lite mode makes ${BRAND.name} faster and lighter on slower machines: no blur or big shadows, windows drag as an outline, animations and live wallpapers are off, and clocks tick less often.`}
      >
        <Segmented
          label="Performance mode"
          value={mode}
          onChange={v => updateSettings({ perf: v })}
          options={[
            { id: 'auto', label: 'Automatic' },
            { id: 'full', label: 'Full' },
            { id: 'lite', label: 'Lite' },
          ]}
        />
        <p className="os-hint">
          Now: <strong>{effective === 'lite' ? 'Lite' : 'Full'}</strong>
          {reason ? ` (${reason})` : ''}
        </p>
        {mem && <p className="os-hint">{mem}</p>}
      </Section>
      <Section title="Windows">
        <Checkbox label="Reopen my windows next time" checked={restore} onChange={e => updateSettings({ restoreSession: e.target.checked })} />
      </Section>
    </>
  )
}

/* --------------------------------------------------- make it your desktop */

function detect() {
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other'
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : /Mac/.test(ua) ? 'mac' : /Win/.test(ua) ? 'windows' : /Linux|CrOS/.test(ua) ? 'linux' : 'other'
  return { browser, os }
}

function MakeDesktop() {
  const p = usePwa()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [usage, setUsage] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [restoreFile, setRestoreFile] = useState<File | null>(null)
  const url = location.origin + '/'
  const { browser, os } = detect()
  const chromium = browser === 'chrome' || browser === 'edge'

  const refreshStorage = () => {
    navigator.storage?.persisted?.().then(setPersisted)
    navigator.storage?.estimate?.().then(e => e.usage !== undefined && setUsage(`${(e.usage / 1048576).toFixed(1)} MB used${e.quota ? ` of ${Math.round(e.quota / 1073741824)} GB available` : ''}`))
  }
  useEffect(refreshStorage, [])

  const kiosk =
    browser === 'edge'
      ? `msedge --kiosk ${url} --edge-kiosk-type=fullscreen`
      : browser === 'firefox'
        ? `firefox -kiosk ${url}`
        : os === 'mac'
          ? `open -na "Google Chrome" --args --app=${url} --start-fullscreen --user-data-dir=$HOME/.os-chrome`
          : `chrome --app=${url} --start-fullscreen --user-data-dir=%LOCALAPPDATA%\\os-chrome`

  const download = async () => {
    const { exportDesktop } = await import('@os/core/backup')
    const blob = await exportDesktop()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `os-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const restore = async () => {
    if (!restoreFile) return
    try {
      const { importDesktop } = await import('@os/core/backup')
      const r = await importDesktop(restoreFile)
      setMsg(`Restored ${r.files} files and your settings.`)
    } catch (e) {
      setMsg((e as Error).message)
    }
    setRestoreFile(null)
  }

  return (
    <>
      <Section title="1. Install os" hint="An installed os opens in its own window without browser bars, works offline and can start when you sign in.">
        {p.installed ? (
          <p className="os-hint">os is installed and running as an app.</p>
        ) : canInstallNow() ? (
          <Button variant="primary" onClick={() => void install()}>
            Install os
          </Button>
        ) : (
          <p className="os-hint">
            {os === 'ios'
              ? 'Tap Share, then “Add to Home Screen”. Install before you create files: Safari and the installed app keep separate storage.'
              : browser === 'safari'
                ? 'In Safari: File › Add to Dock.'
                : browser === 'firefox'
                  ? os === 'windows'
                    ? 'In Firefox: open the address bar’s page menu and choose “Add to taskbar” (Taskbar Tabs).'
                    : 'Firefox can’t install web apps here: use the home page and kiosk options below.'
                  : 'Use your browser’s menu: “Install os…” or “Cast, save and share › Install page as app”.'}
          </p>
        )}
      </Section>
      <Section title="2. Start os when you sign in">
        <ul className="set-steps">
          {chromium && <li>Open {browser === 'edge' ? 'edge://apps' : 'chrome://apps'}, right-click os and turn on “Start app when you sign in”.</li>}
          {os === 'mac' && <li>macOS: System Settings › General › Login Items › add the os app (or the browser with the kiosk command below).</li>}
          {os === 'windows' && <li>Windows: press Win+R, type shell:startup, and put an os shortcut (or a kiosk shortcut) in that folder.</li>}
          {(os === 'ios' || os === 'android') && <li>Phones can’t replace their home screen with a web app; keep os on your home screen instead.</li>}
        </ul>
      </Section>
      <Section title="3. Open os in every browser window" hint="Set this address as your home page and startup page:">
        <div className="set-row">
          <Input readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label="os address" />
          <Button onClick={() => void navigator.clipboard?.writeText(url)}>Copy</Button>
        </div>
        <ul className="set-steps">
          {browser === 'chrome' && <li>Chrome: Settings › On start-up › Open a specific page; Settings › Appearance › Show home button.</li>}
          {browser === 'edge' && <li>Edge: Settings › Start, home, and new tabs › When Edge starts › Open these pages.</li>}
          {browser === 'firefox' && <li>Firefox: Settings › Home › Homepage and new windows › Custom URLs; set New tabs to the same.</li>}
          {browser === 'safari' && <li>Safari: Settings › General › Homepage, then “New windows open with” and “New tabs open with”: Homepage.</li>}
          {(chromium || browser === 'firefox') && (
            <li>
              New tabs too:{' '}
              <a className="os-link" href="/downloads/os-new-tab.zip" download>
                download the os new tab extension
              </a>
              , unzip it, then load it from {browser === 'firefox' ? 'about:debugging' : browser === 'edge' ? 'edge://extensions' : 'chrome://extensions'} (Developer mode › Load unpacked).
            </li>
          )}
        </ul>
      </Section>
      {fullscreenSupported() && (
        <Section title="Full screen" hint="Hides the browser’s bars and lets os use keys like Esc and Ctrl/⌘+W where supported. Hold Esc to leave full screen.">
          <Button onClick={() => void toggleFullscreen()}>{p.fullscreen ? 'Exit full screen' : 'Go full screen'}</Button>
        </Section>
      )}
      <Section title="Kiosk command (power users)" hint="Runs os full screen in its own browser profile. Use it in a startup shortcut or login script.">
        <div className="set-row">
          <Input readOnly value={kiosk} onFocus={e => e.currentTarget.select()} aria-label="Kiosk command" />
          <Button onClick={() => void navigator.clipboard?.writeText(kiosk)}>Copy</Button>
        </div>
      </Section>
      <Section title="Storage" hint={usage ?? undefined}>
        <p className="os-hint">
          {persisted === null ? 'Checking…' : persisted ? 'Your files and settings are stored durably on this device.' : 'Your browser may clear os data when the device runs low on space.'}
        </p>
        {persisted === false && (
          <Button onClick={() => void requestPersistence().then(refreshStorage)}>Keep my files safe</Button>
        )}
        <div className="set-row">
          <Button onClick={() => void download()}>Download backup</Button>
          <label className="os-btn" data-variant="default">
            Restore from backup…
            <input type="file" accept="application/json,.json" hidden onChange={e => setRestoreFile(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        {restoreFile && (
          <div className="os-dialog" role="alertdialog" aria-label="Restore backup">
            <div className="os-dialog-message">
              <strong>Replace everything with “{restoreFile.name}”?</strong>
              <p className="os-hint">All files and settings on this device are replaced by the backup. This can’t be undone.</p>
            </div>
            <div className="os-dialog-actions">
              <Button onClick={() => setRestoreFile(null)}>Cancel</Button>
              <Button variant="danger" onClick={() => void restore()}>
                Replace
              </Button>
            </div>
          </div>
        )}
        {msg && <p className="os-hint">{msg}</p>}
      </Section>
    </>
  )
}

/* ------------------------------------------------------------- device */

function Device() {
  const searchUrl = useSetting('searchUrl')
  const form = useSetting('form')
  const input = useSetting('input')
  const effForm = useEnv('form')
  const effInput = useEnv('input')
  return (
    <>
      <Section title="Layout" hint={`Now using the ${effForm} layout with ${effInput} input.`}>
        <Field label="Layout">
          <Select value={form} onChange={e => updateSettings({ form: e.target.value as Settings['form'] })}>
            <option value="auto">Automatic</option>
            <option value="desktop">Desktop</option>
            <option value="tablet">Tablet (touch-friendly desktop)</option>
            <option value="phone">Phone</option>
          </Select>
        </Field>
        <Field label="Input">
          <Select value={input} onChange={e => updateSettings({ input: e.target.value as Settings['input'] })}>
            <option value="auto">Automatic</option>
            <option value="mouse">Mouse or trackpad</option>
            <option value="touch">Touch (bigger targets)</option>
          </Select>
        </Field>
      </Section>
      <Section title="Web search">
        <Field label="Search engine">
          <Select value={searchUrl} onChange={e => updateSettings({ searchUrl: e.target.value })}>
            <option value="https://duckduckgo.com/?q=%s">DuckDuckGo</option>
            <option value="https://www.google.com/search?q=%s">Google</option>
            <option value="https://www.bing.com/search?q=%s">Bing</option>
            <option value="https://search.brave.com/search?q=%s">Brave</option>
            <option value="https://www.startpage.com/do/search?q=%s">Startpage</option>
          </Select>
        </Field>
      </Section>
    </>
  )
}

function ClockPane() {
  const h24 = useSetting('clock24')
  const secs = useSetting('showSeconds')
  return (
    <Group title="Menu bar and taskbar clock">
      <div className="set-stack">
        <Checkbox label="Use a 24-hour clock" checked={h24} onChange={e => updateSettings({ clock24: e.target.checked })} />
        <Checkbox label="Show seconds (off in performance mode)" checked={secs} onChange={e => updateSettings({ showSeconds: e.target.checked })} />
      </div>
    </Group>
  )
}
