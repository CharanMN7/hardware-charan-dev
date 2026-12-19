import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useShortcutStyle, useThemeTick } from '@os/core/appkit'
import { useEnv } from '@os/core/env'
import { appStyle } from '@os/core/styles'
import { useTheme } from '@os/core/themes'
import { Progress, Range, ToolbarButton, ToolbarGroup } from '@os/ui'
import { MODELS } from './index'
import type { ViewerHandle } from './viewer'
import css from './model.css?inline'

appStyle('model3d', css)

export interface ModelViewProps {
  /** A model id (src/site/models/files/<id>.glb). */
  model: string
  /** What the model is, for screen readers ("ESP32-S3 camera board"). */
  label: string
  /** 'modifier' where the model sits in a scrolling page: the wheel scrolls, ⌘/Ctrl + wheel zooms. */
  wheel?: 'zoom' | 'modifier'
  /** False while the window is hidden: rendering stops. */
  active?: boolean
  /** Shows an expand/collapse button in the controls. */
  onExpand?(): void
  expanded?: boolean
  /** Shown when WebGL or the model can't load (the part's drawing, the project's photo). */
  fallback?: ReactNode
  className?: string
}

/** A line symbol in the @os/ui style, for the two the shared set doesn't have. */
const Glyph = ({ d }: { d: string }) => (
  <svg className="os-sym" viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)
const RESET = 'M4.6 8.2A5.6 5.6 0 1 1 5 13.1M4.4 3.9v4.4h4.4'

/**
 * A take-apart 3D model: drag to turn it, the slider (or Take Apart) to pull it
 * apart, click a part for its name, double-click to look closer. three.js loads
 * with the first model shown (@site/gl, shared with the cabinet); the viewer stays when
 * `model` changes, so moving between parts reloads only the GLB.
 */
export default function ModelView({ model, label, wheel = 'zoom', active = true, onExpand, expanded, fallback, className }: ModelViewProps) {
  const host = useRef<HTMLDivElement>(null)
  const viewer = useRef<ViewerHandle | null>(null)
  const [gen, setGen] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [progress, setProgress] = useState<number | null>(0)
  const [explode, setExplode] = useState(0)
  const [part, setPart] = useState<string | null>(null)
  const [hint, setHint] = useState(false)
  const hintTimer = useRef(0)
  const scheme = useEnv('scheme')
  const lite = useEnv('perf') === 'lite'
  const reduced = useEnv('motion') === 'reduced'
  const tron = useTheme().id === 'tron'
  const tick = useThemeTick()
  const mod = useShortcutStyle() === 'mac' ? '⌘' : 'Ctrl'

  useEffect(() => {
    let live = true
    import('@site/gl').then(
      ({ createViewer }) => {
        if (!live || !host.current) return
        try {
          viewer.current = createViewer({
            host: host.current,
            look: { dark: scheme === 'dark', tron },
            lite,
            reducedMotion: reduced,
            wheel,
            onProgress: (f) => live && setProgress(f),
            onPart: (name) => live && setPart(name),
            onExplode: (v) => live && setExplode(v),
            onWheelHint: () => {
              if (!live) return
              setHint(true)
              clearTimeout(hintTimer.current)
              hintTimer.current = window.setTimeout(() => setHint(false), 1400)
            },
          })
          setGen((g) => g + 1)
        } catch {
          setState('failed')
        }
      },
      () => live && setState('failed'),
    )
    return () => {
      live = false
      clearTimeout(hintTimer.current)
      viewer.current?.dispose()
      viewer.current = null
    }
    // The viewer is made once; later changes reach it through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const v = viewer.current
    if (!v) return
    const m = MODELS[model]
    if (!m) {
      setState('failed')
      return
    }
    let live = true
    setState('loading')
    setProgress(0)
    setPart(null)
    setExplode(0)
    m.studio()
      .then((st) => v.load(m.url, st))
      .then(
        () => live && setState('ready'),
        () => live && setState('failed'),
      )
    return () => {
      live = false
    }
  }, [model, gen])

  useEffect(() => viewer.current?.setWheel(wheel), [wheel, gen])
  useEffect(() => viewer.current?.setActive(active), [active, gen])
  useEffect(() => viewer.current?.setLook({ dark: scheme === 'dark', tron }), [scheme, tron, tick, gen])

  const apart = explode >= 0.5
  return (
    <div className={`model${className ? ` ${className}` : ''}`} data-state={state}>
      <div
        ref={host}
        className="model-stage"
        tabIndex={state === 'ready' ? 0 : -1}
        role="group"
        aria-label={`3D model of the ${label}. Drag or use the arrow keys to turn it, Space takes it apart.`}
        onKeyDown={(e) => {
          if (viewer.current?.key(e.nativeEvent)) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      />
      {state === 'loading' && (
        <div className="model-loading" aria-live="polite">
          <Progress value={progress ?? undefined} label="Loading the 3D model" />
          <span>Loading the 3D model…</span>
        </div>
      )}
      {state === 'failed' && <div className="model-failed">{fallback ?? <p className="os-hint">The 3D model couldn’t load here.</p>}</div>}
      {state === 'ready' && part && (
        <div className="model-tag" aria-live="polite">
          {part}
        </div>
      )}
      <div className="model-hint" data-on={hint || undefined} aria-hidden>
        {mod} + scroll to zoom
      </div>
      {state === 'ready' && (
        <div className="model-bar" role="toolbar" aria-label="Model">
          <ToolbarButton className="model-apart" aria-pressed={apart} onClick={() => viewer.current?.animateExplode(apart ? 0 : 1)}>
            {apart ? 'Put Back' : 'Take Apart'}
          </ToolbarButton>
          <Range
            className="model-range"
            min={0}
            max={1}
            step={0.001}
            value={explode}
            aria-label="How far apart"
            aria-valuetext={`${Math.round(explode * 100)}% apart`}
            onChange={(e) => {
              const v = Number(e.currentTarget.value)
              setExplode(v)
              viewer.current?.setExplode(v)
            }}
          />
          <ToolbarGroup label="View">
            <ToolbarButton aria-label="Reset the view" onClick={() => viewer.current?.resetView()}>
              <Glyph d={RESET} />
            </ToolbarButton>
            {onExpand && (
              <ToolbarButton sym={expanded ? 'collapse' : 'expand'} aria-label={expanded ? 'Make smaller' : 'Make bigger'} onClick={onExpand} />
            )}
          </ToolbarGroup>
        </div>
      )}
    </div>
  )
}

/** The flat symbol for "3D" (a cube), for toggles that switch to the model. */
export const CubeGlyph = () => <Glyph d="M10 2.8 16.3 6.4v7.2L10 17.2 3.7 13.6V6.4zM3.7 6.4 10 10l6.3-3.6M10 10v7.2" />
