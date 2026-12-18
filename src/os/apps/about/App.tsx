import { useEffect, useRef, useState } from 'react'
import { getApp } from '@os/core/apps'
import { useEnv } from '@os/core/env'
import { site, type AboutPanel } from '@os/core/site'
import { Icon, useTheme } from '@os/core/themes'
import type { AppManifest, AppProps } from '@os/core/types'
import { wm } from '@os/core/wm'
import { appStyle } from '@os/core/styles'
import { Button, Group } from '@os/ui'
import css from './about.css?inline'

appStyle('about', css)

interface Stats {
  fps: number
  heap: number | null
  dom: number
  wins: number
}

/** A tiny activity monitor: FPS, JS heap, DOM size, open windows (sampled once a second). */
function useStats(): Stats {
  const [stats, setStats] = useState<Stats>({ fps: 0, heap: null, dom: 0, wins: 0 })
  const frames = useRef(0)
  useEffect(() => {
    let raf = 0
    const count = () => {
      frames.current++
      raf = requestAnimationFrame(count)
    }
    raf = requestAnimationFrame(count)
    const t = setInterval(() => {
      const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
      setStats({ fps: frames.current, heap: m ? m.usedJSHeapSize / 1048576 : null, dom: document.getElementsByTagName('*').length, wins: Object.keys(wm.get().wins).length })
      frames.current = 0
    }, 1000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(t)
    }
  }, [])
  return stats
}

/**
 * About: os's system panel (version, theme, activity), or the site's own
 * panel when SiteConfig.aboutPanel says who made the site. Opened with
 * { app } it describes that app instead.
 */
export default function About({ args }: AppProps) {
  const app = args?.app ? getApp(String(args.app)) : null
  const stats = useStats()
  return site.aboutPanel ? <SitePanel panel={site.aboutPanel} app={app ?? null} stats={stats} /> : <SystemPanel app={app ?? null} stats={stats} />
}

function SystemPanel({ app, stats }: { app: AppManifest | null; stats: Stats }) {
  const theme = useTheme()
  const perf = useEnv('perf')
  const form = useEnv('form')
  return (
    <div className="about-root" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', textAlign: 'center', overflow: 'auto' }}>
      <Icon name={app?.icon ?? 'computer'} size={64} />
      <div>
        <div style={{ fontSize: '1.4em', fontWeight: 700 }}>{app ? app.name : site.name}</div>
        <div className="os-hint">{app ? app.description : `Version 0.1 · ${theme.name} theme · ${form} layout`}</div>
      </div>
      <Group title="Activity" style={{ width: '100%', textAlign: 'left' }}>
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 16px', margin: 0 }}>
          <dt>Frame rate</dt>
          <dd style={{ margin: 0 }}>{stats.fps} fps</dd>
          <dt>JS memory</dt>
          <dd style={{ margin: 0 }}>{stats.heap === null ? 'not reported by this browser' : `${stats.heap.toFixed(1)} MB`}</dd>
          <dt>Page elements</dt>
          <dd style={{ margin: 0 }}>{stats.dom}</dd>
          <dt>Open windows</dt>
          <dd style={{ margin: 0 }}>{stats.wins}</dd>
          <dt>Mode</dt>
          <dd style={{ margin: 0 }}>{perf === 'lite' ? 'Performance (lite)' : 'Full'}</dd>
        </dl>
      </Group>
    </div>
  )
}

function SitePanel({ panel, app, stats }: { panel: AboutPanel; app: AppManifest | null; stats: Stats }) {
  if (app)
    return (
      <div className="about-site">
        <Icon name={app.icon} size={96} />
        <h1 className="about-name">{app.name}</h1>
        <p className="about-sub">{app.description}</p>
      </div>
    )
  const more = panel.moreInfo
  return (
    <div className="about-site">
      <Icon name="computer" size={112} />
      <h1 className="about-name">{panel.title}</h1>
      {panel.subtitle && <p className="about-sub">{panel.subtitle}</p>}
      <dl className="about-specs">
        {(panel.specs ?? []).map(([k, v]) => (
          <SpecRow key={k} label={k} value={v} />
        ))}
        <dt>Activity</dt>
        <dd>
          {stats.fps} fps · {stats.wins} {stats.wins === 1 ? 'window' : 'windows'}
          {stats.heap !== null && ` · ${stats.heap.toFixed(0)} MB`}
        </dd>
      </dl>
      {more && <Button onClick={() => window.open(more.href, '_blank', 'noopener')}>{more.label ?? 'More Info…'}</Button>}
      {panel.links && panel.links.length > 0 && (
        <p className="about-links">
          {panel.links.map(l => (
            <a key={l.href} className="os-link" href={l.href} target="_blank" rel="noopener">
              {l.label}
            </a>
          ))}
        </p>
      )}
      {panel.legal && <p className="about-legal">{panel.legal}</p>}
    </div>
  )
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  )
}
