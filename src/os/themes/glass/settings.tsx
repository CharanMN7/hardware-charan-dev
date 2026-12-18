import type { ReactNode } from 'react'
import { updateSettings, useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Icon } from '@os/core/themes'
import { Button, Group, Range, Segmented, Select, Switch } from '@os/ui'
import css from './settings.css?inline'
import { ACCENTS, DEFAULT_PREFS, DOCK_MAX, DOCK_MIN, prefs, setPrefs, type Accent, type Highlight, type IconStyle, type SidebarSize } from './state'

/**
 * Glass's section in Settings (ThemeModule.SettingsPanel, loaded lazily):
 * macOS Settings › Appearance and Desktop & Dock (spec 7.5), built from @os/ui
 * primitives plus our own appearance thumbnails and colour swatches. Every
 * change applies at once; URL-override sessions don't persist them.
 */

const NAMES: Record<Accent, string> = { multicolor: 'Multicolor', blue: 'Blue', purple: 'Purple', pink: 'Pink', red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', graphite: 'Graphite' }
const NOTCHES = [0, 50, 100]

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="g-set-row">
      <span className="g-set-label">
        {label}
        {hint && <small className="os-hint">{hint}</small>}
      </span>
      <span className="g-set-control">{children}</span>
    </div>
  )
}

function SchemePicker() {
  const scheme = useSetting('scheme')
  const opts = [
    { id: 'auto', label: 'Auto' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
  ] as const
  return (
    <span className="g-ap-list" role="radiogroup" aria-label="Appearance">
      {opts.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={scheme === o.id} className="g-ap" onClick={() => updateSettings({ scheme: o.id })}>
          <span className="g-ap-thumb" data-kind={o.id} aria-hidden>
            <i />
          </span>
          {o.label}
        </button>
      ))}
    </span>
  )
}

function Swatches() {
  const accent = useStore(prefs, p => p.accent)
  return (
    <span className="g-swatches" role="radiogroup" aria-label="Accent colour">
      {(Object.keys(ACCENTS) as Accent[]).map(a => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={accent === a}
          aria-label={NAMES[a]}
          title={NAMES[a]}
          data-accent={a}
          style={{ ['--c' as string]: ACCENTS[a] }}
          onClick={() => setPrefs({ accent: a })}
        />
      ))}
    </span>
  )
}

export default function GlassSettings() {
  const p = useStore(prefs, x => x)
  const glass = Math.round(p.glass * 100)
  return (
    <div className="g-set">
      <style>{css}</style>
      <Group>
        <Row label="Appearance">
          <SchemePicker />
        </Row>
        <Row label="Glass" hint="How much the glass tints what’s behind it">
          <span className="g-set-slider">
            <Range
              min={0}
              max={100}
              step={1}
              value={glass}
              aria-label="Glass"
              aria-valuetext={glass < 25 ? 'Clear' : glass > 75 ? 'Tinted' : 'Default'}
              onChange={e => {
                const raw = Number(e.target.value)
                setPrefs({ glass: (NOTCHES.find(n => Math.abs(n - raw) <= 4) ?? raw) / 100 })
              }}
            />
            <span className="g-set-ticks" aria-hidden>
              <span>Clear</span>
              <span>Default</span>
              <span>Tinted</span>
            </span>
          </span>
        </Row>
        <Row label="Color">
          <Swatches />
        </Row>
        <Row label="Text highlight color">
          <Select value={p.highlight} aria-label="Text highlight color" onChange={e => setPrefs({ highlight: e.target.value as Highlight })}>
            <option value="accent">Accent Color</option>
            {(Object.keys(ACCENTS) as Accent[])
              .filter(a => a !== 'multicolor')
              .map(a => (
                <option key={a} value={a}>
                  {NAMES[a]}
                </option>
              ))}
          </Select>
        </Row>
      </Group>
      <Group>
        <Row label="Icon & widget style">
          <span className="g-set-stack">
            <Segmented<IconStyle>
              label="Icon & widget style"
              value={p.icons}
              onChange={v => setPrefs({ icons: v })}
              options={[
                { id: 'default', label: 'Default' },
                { id: 'dark', label: 'Dark' },
                { id: 'clear', label: 'Clear' },
                { id: 'tinted', label: 'Tinted' },
              ]}
            />
            <span className="g-set-icons" aria-hidden>
              <Icon name="files" size={36} />
              <Icon name="notes" size={36} />
              <Icon name="web" size={36} />
              <Icon name="settings" size={36} />
              <Icon name="folder" size={36} />
            </span>
          </span>
        </Row>
        <Row label="Sidebar icon size">
          <Select value={p.sidebar} aria-label="Sidebar icon size" onChange={e => setPrefs({ sidebar: e.target.value as SidebarSize })}>
            <option value="s">Small</option>
            <option value="m">Medium</option>
            <option value="l">Large</option>
          </Select>
        </Row>
        <div className="g-set-row">
          <Switch label="Tint window background with wallpaper color" checked={p.tint} onChange={e => setPrefs({ tint: e.target.checked })} />
        </div>
        <div className="g-set-row">
          <Switch label="Show menu bar background" checked={p.menubarBg} onChange={e => setPrefs({ menubarBg: e.target.checked })} />
        </div>
      </Group>
      <h3 className="g-set-h">Desktop &amp; Dock</h3>
      <Group>
        <Row label="Size">
          <span className="g-set-slider">
            <Range min={DOCK_MIN} max={DOCK_MAX} step={1} value={p.dock} aria-label="Dock size" onChange={e => setPrefs({ dock: Number(e.target.value) })} />
            <span className="g-set-ticks" aria-hidden>
              <span>Small</span>
              <span>Large</span>
            </span>
          </span>
        </Row>
        <div className="g-set-row">
          <Switch label="Magnification" checked={p.magnify} onChange={e => setPrefs({ magnify: e.target.checked })} />
        </div>
        <Row label="Minimize windows using">
          <Select value={p.minimize} aria-label="Minimize windows using" onChange={e => setPrefs({ minimize: e.target.value as 'scale' | 'off' })}>
            <option value="scale">Scale Effect</option>
            <option value="off">No Effect</option>
          </Select>
        </Row>
        <div className="g-set-row">
          <Switch label="Animate opening applications" checked={p.bounce} onChange={e => setPrefs({ bounce: e.target.checked })} />
        </div>
      </Group>
      <div className="g-set-actions">
        <Button onClick={() => setPrefs(DEFAULT_PREFS)}>Restore Defaults</Button>
      </div>
    </div>
  )
}
