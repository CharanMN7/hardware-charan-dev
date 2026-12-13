import type { ReactNode } from 'react'
import { useStore } from '@os/core/store'
import { Group, Range, Switch } from '@os/ui'
import { DOCK_MAX, DOCK_MIN, prefs as glassPrefs, setPrefs as setGlassPrefs } from '../glass/state'
import { GRIDS, prefs, setPrefs, type Grid } from './state'

const css = `
[data-theme=tron] .t-set { display: flex; flex-direction: column; gap: 16px; width: 100%; max-width: 620px; }
[data-theme=tron] .t-set .os-group { padding: 0; }
[data-theme=tron] .t-set-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 48px; padding: 8px 14px; }
[data-theme=tron] .t-set-row + .t-set-row { border-top: 1px solid var(--g-sep); }
[data-theme=tron] .t-set-label { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; font-size: 12.5px; }
[data-theme=tron] .t-set-label small { font: 400 12px/1.4 var(--os-font-mono); letter-spacing: 0; text-transform: none; color: var(--os-fg-muted); }
[data-theme=tron] .t-set-row > .os-switch { flex: 1; flex-direction: row-reverse; justify-content: space-between; gap: 16px; }
[data-theme=tron] .t-set-row > .os-switch > span:last-child { font-weight: 600; letter-spacing: .08em; text-transform: uppercase; font-size: 12.5px; }
[data-theme=tron] .t-swatches { display: flex; gap: 10px; }
[data-theme=tron] .t-swatches button { display: flex; align-items: center; gap: 7px; padding: 4px 10px 4px 7px; border: 1px solid rgb(var(--t-rgb) / .3); background: transparent; color: var(--os-fg); font: 600 12px var(--os-font); letter-spacing: .1em; text-transform: uppercase; cursor: default; }
[data-theme=tron] .t-swatches button i { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--c); box-shadow: 0 0 7px var(--c); }
[data-theme=tron] .t-swatches button[aria-checked=true] { border-color: var(--c); color: var(--c); box-shadow: 0 0 12px color-mix(in srgb, var(--c) 35%, transparent); }
[data-theme=tron] .t-swatches button:focus-visible { outline: 2px solid var(--c); outline-offset: 2px; }
[data-theme=tron] .t-set-slider { width: 220px; }
`

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="t-set-row">
      <span className="t-set-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <span>{children}</span>
    </div>
  )
}

/** Settings › Grid: the grid colour, the light trails, the Dock. */
export default function TronSettings() {
  const p = useStore(prefs, x => x)
  const dock = useStore(glassPrefs, x => x.dock)
  return (
    <div className="t-set">
      <style>{css}</style>
      <Group>
        <Row label="Grid colour" hint="Everything lit is drawn in it; trails race in a rival colour">
          <span className="t-swatches" role="radiogroup" aria-label="Grid colour">
            {(Object.keys(GRIDS) as Grid[]).map(g => (
              <button key={g} type="button" role="radio" aria-checked={p.grid === g} style={{ ['--c' as string]: GRIDS[g].acc }} onClick={() => setPrefs({ grid: g })}>
                <i aria-hidden />
                {GRIDS[g].name}
              </button>
            ))}
          </span>
        </Row>
        <div className="t-set-row">
          <Switch label="Light trails on the grid" checked={p.trails} onChange={e => setPrefs({ trails: e.target.checked })} />
        </div>
        <Row label="Dock size">
          <span className="t-set-slider">
            <Range min={DOCK_MIN} max={DOCK_MAX} step={1} value={dock} aria-label="Dock size" onChange={e => setGlassPrefs({ dock: Number(e.target.value) })} />
          </span>
        </Row>
      </Group>
    </div>
  )
}
