import { useState } from 'react'
import { updateSettings, useSetting } from '@os/core/settings'
import { useStore } from '@os/core/store'
import { Button, Group, Progress, Select, TabPanel, Tabs } from '@os/ui'
import { DEFAULT_PREFS, HIGHLIGHTS, prefs, setPrefs, VARIATIONS, type Highlight, type Variation } from './state'
import { wallpapers } from './wallpapers'

/**
 * retro's section in Control Panels (ThemeModule.SettingsPanel, loaded lazily): Mac OS 9's
 * Appearance control panel, our way: the variation (accent ramp) and the highlight colour on one
 * tab, the desktop picture or pattern on the other. Built from @os/ui primitives; every change
 * applies at once. Mac OS 9 had no dark mode, so there is no scheme here.
 */

const css = `
.rx-set { display: grid; gap: 12px; }
.rx-set-row { display: grid; grid-template-columns: 150px 1fr; align-items: center; gap: 10px; min-height: 26px; }
.rx-set-row > span:first-child { text-align: right; }
.rx-set-ramp { display: inline-flex; gap: 0; margin-left: 10px; vertical-align: middle; border: 1px solid #000; }
.rx-set-ramp > i { display: block; width: 12px; height: 12px; }
.rx-set-sample { display: grid; gap: 8px; padding-left: 160px; }
.rx-set-sample .os-progress { max-width: 220px; }
.rx-set-hl { padding: 0 2px; }
.rx-set-walls { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 10px; }
.rx-set-wall { appearance: none; display: grid; gap: 4px; justify-items: center; padding: 4px 2px; margin: 0; border: 0; background: none; font: inherit; color: inherit; }
.rx-set-wall > i { display: block; width: 72px; height: 48px; border: 1px solid #000; box-shadow: -1px -1px 0 #888, 1px 1px 0 #fff; }
.rx-set-wall > span { font: var(--rx-font-small, 8px/12px sans-serif); letter-spacing: -1px; padding: 0 2px; }
.rx-set-wall[aria-checked="true"] > span { background: #000; color: #fff; }
.rx-set-wall[aria-checked="true"] > i { outline: 2px solid var(--rx-a2, #66c); outline-offset: 2px; }
.rx-set-wall:focus { outline: none; }
.rx-set-wall:focus-visible > span { outline: 2px solid var(--rx-a2, #66c); }
.rx-set-actions { display: flex; justify-content: flex-end; }
`

function Ramp({ v }: { v: Variation }) {
  return (
    <span className="rx-set-ramp" aria-hidden>
      {VARIATIONS[v].ramp.map(c => (
        <i key={c} style={{ background: c }} />
      ))}
    </span>
  )
}

function Appearance() {
  const p = useStore(prefs, x => x)
  return (
    <div className="rx-set">
      <Group title="Colors">
        <div className="rx-set-row">
          <span>Variation:</span>
          <span>
            <Select value={p.variation} aria-label="Variation" onChange={e => setPrefs({ variation: e.target.value as Variation })}>
              {(Object.keys(VARIATIONS) as Variation[]).map(v => (
                <option key={v} value={v}>
                  {VARIATIONS[v].name}
                </option>
              ))}
            </Select>
            <Ramp v={p.variation} />
          </span>
        </div>
        <div className="rx-set-row">
          <span>Highlight Color:</span>
          <span>
            <Select value={p.highlight} aria-label="Highlight color" onChange={e => setPrefs({ highlight: e.target.value as Highlight })}>
              <option value="variation">Same as Variation</option>
              {Object.keys(HIGHLIGHTS)
                .filter(h => h !== 'variation')
                .map(h => (
                  <option key={h} value={h}>
                    {h in VARIATIONS ? VARIATIONS[h as Variation].name : h === 'grey' ? 'Grey' : 'Yellow'}
                  </option>
                ))}
            </Select>
          </span>
        </div>
        <div className="rx-set-sample" aria-hidden>
          <span>
            <span className="rx-set-hl" style={{ background: 'var(--rx-hl)' }}>
              Highlighted text
            </span>
          </span>
          <Progress value={0.6} />
          <Progress />
        </div>
      </Group>
      <div className="rx-set-actions">
        <Button onClick={() => setPrefs({ variation: DEFAULT_PREFS.variation, highlight: DEFAULT_PREFS.highlight })}>Revert</Button>
      </div>
    </div>
  )
}

function Desktop() {
  const chosen = useSetting('wallpaper').retro ?? wallpapers[0].id
  return (
    <div className="rx-set">
      <Group title="Desktop Picture and Patterns">
        <div className="rx-set-walls" role="radiogroup" aria-label="Desktop">
          {wallpapers.map(w => (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={chosen === w.id}
              className="rx-set-wall"
              onClick={() => updateSettings(s => ({ wallpaper: { ...s.wallpaper, retro: w.id } }))}
            >
              <i style={{ background: w.css ?? w.lite }} />
              <span>{w.name}</span>
            </button>
          ))}
        </div>
      </Group>
    </div>
  )
}

export default function RetroSettings() {
  const [tab, setTab] = useState<'appearance' | 'desktop'>('appearance')
  return (
    <div>
      <style>{css}</style>
      <Tabs<'appearance' | 'desktop'>
        label="Appearance"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'appearance', label: 'Appearance' },
          { id: 'desktop', label: 'Desktop' },
        ]}
      />
      <TabPanel>{tab === 'appearance' ? <Appearance /> : <Desktop />}</TabPanel>
    </div>
  )
}
