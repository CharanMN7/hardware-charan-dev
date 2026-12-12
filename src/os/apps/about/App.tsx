import { useEffect, useRef, useState } from 'react'
import { getApp } from '@os/core/apps'
import { Icon } from '@os/core/themes'
import type { AppProps } from '@os/core/types'
import { wm } from '@os/core/wm'
import { Button } from '@os/ui'
import './about.css'

const LINKS = [
  { label: 'Instagram', href: 'https://instagram.com/hardware.charan.dev' },
  { label: 'YouTube', href: 'https://www.youtube.com/@hardware-charan-dev' },
  { label: 'GitHub', href: 'https://github.com/hardware-charan-dev' },
  { label: 'X', href: 'https://x.com/CharanMNX/' },
  { label: 'LinkedIn', href: 'https://linkedin.com/in/charan-manikanta' },
]

/** "About This Site", laid out like a computer's about panel, with a tiny activity monitor. */
export default function About({ args }: AppProps) {
  const app = args?.app ? getApp(String(args.app)) : null
  const [stats, setStats] = useState({ fps: 0, heap: null as number | null, wins: 0 })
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
      setStats({ fps: frames.current, heap: m ? m.usedJSHeapSize / 1048576 : null, wins: Object.keys(wm.get().wins).length })
      frames.current = 0
    }, 1000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(t)
    }
  }, [])

  if (app) {
    return (
      <div className="about-root">
        <Icon name={app.icon} size={96} />
        <h1 className="about-name">{app.name}</h1>
        <p className="about-sub">{app.description}</p>
      </div>
    )
  }

  return (
    <div className="about-root">
      <Icon name="computer" size={112} />
      <h1 className="about-name">Hardware with Charan</h1>
      <p className="about-sub">A public learning journal</p>
      <dl className="about-specs">
        <dt>Author</dt>
        <dd>Charan Manikanta Nalla</dd>
        <dt>Studying</dt>
        <dd>Circuits, PCBs, firmware</dd>
        <dt>Built with</dt>
        <dd>Astro, React, Inkform</dd>
        <dt>Runs on</dt>
        <dd>Cloudflare</dd>
        <dt>Activity</dt>
        <dd>
          {stats.fps} fps · {stats.wins} {stats.wins === 1 ? 'window' : 'windows'}
          {stats.heap !== null && ` · ${stats.heap.toFixed(0)} MB`}
        </dd>
      </dl>
      <Button onClick={() => window.open('https://charan.dev', '_blank', 'noopener')}>More Info…</Button>
      <p className="about-links">
        {LINKS.map(l => (
          <a key={l.href} className="os-link" href={l.href} target="_blank" rel="noopener">
            {l.label}
          </a>
        ))}
      </p>
      <p className="about-legal">Made by devsForFun studio. Not affiliated with any computer maker.</p>
    </div>
  )
}
