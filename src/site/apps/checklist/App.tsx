import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useAddress, useThemeTick, useWindowTitle } from '@os/core/appkit'
import { appStyle } from '@os/core/styles'
import type { AppProps } from '@os/core/types'
import { openApp } from '@os/core/wm'
import { ideaSlug, ideas, type Idea } from '@/data/checklist'
import { box, hash, linkOut, loadHand, rng, stroke, tick } from './hand'
import { paintPaper } from './paper'
import css from './checklist.css?inline'

appStyle('checklist', css)

/** Room around the sheet for its shadow. */
const MARGIN = 26

/**
 * Checklist: the projects Charan wants to build, on a sheet torn off a small
 * notepad. Finished ones are ticked and struck through; the pen-drawn arrow
 * after each opens its page in Projects. Read-only: the list is
 * src/data/checklist.ts. On the desktop the sheet is the window (manifest
 * `bare`); on phones, tablets and in full screen it lies on a plain desk.
 */
export default function Checklist({ winId }: AppProps) {
  const [ready, setReady] = useState(false)
  useWindowTitle(winId, 'Checklist')

  useEffect(() => {
    let live = true
    void loadHand().then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [])

  // The address bar follows the window, like the site's other apps.
  useAddress('/checklist')

  return (
    <div className="chk-root">
      <div className="chk-sheet" style={{ '--chk-margin': `${MARGIN}px` } as CSSProperties}>
        <Paper />
        <div className="chk-scroll" tabIndex={0} role="region" aria-label="Project ideas">
          <div className="chk-page" data-ready={ready || undefined}>
            <h1 className="chk-title">
              <Ink text="Project ideas" seed={7} />
              <Underline />
            </h1>
            {ideas.length ? (
              <ul className="chk-list">
                {ideas.map((idea, i) => (
                  <Item key={idea.text} idea={idea} seed={hash(idea.text) + i} ready={ready} />
                ))}
              </ul>
            ) : (
              <p className="chk-none">
                <Ink text="nothing yet, still thinking" seed={3} />
              </p>
            )}
          </div>
        </div>
        <span className="chk-fold" aria-hidden />
      </div>
    </div>
  )
}

/** The sheet itself, repainted when its size or the theme changes. */
function Paper() {
  const ref = useRef<HTMLCanvasElement>(null)
  const theme = useThemeTick()
  useLayoutEffect(() => {
    const c = ref.current
    const sheet = c?.parentElement
    if (!c || !sheet) return
    let last = ''
    const paint = () => {
      const w = sheet.offsetWidth
      const h = sheet.offsetHeight
      if (!w || !h) return
      const css = getComputedStyle(sheet)
      const v = (n: string) => css.getPropertyValue(n).trim()
      const look = { paper: v('--chk-paper'), fibre: v('--chk-fibre'), shade: v('--chk-shade'), shadow: v('--chk-shadow'), glow: v('--chk-glow') || undefined }
      const key = JSON.stringify([w, h, window.devicePixelRatio, look])
      if (key === last) return
      last = key
      paintPaper(c, w, h, MARGIN, look)
    }
    paint()
    const ro = new ResizeObserver(paint)
    ro.observe(sheet)
    return () => ro.disconnect()
  }, [theme])
  return <canvas ref={ref} className="chk-paper" aria-hidden />
}

/**
 * Text, word by word: each sits a little off the line, at its own slant and pressure.
 * `tail` follows the last word and wraps with it, never alone.
 */
function Ink({ text, seed, tail }: { text: string; seed: number; tail?: ReactNode }) {
  const words = useMemo(() => {
    const r = rng(seed)
    return text.split(/\s+/).map(w => ({
      w,
      style: {
        transform: `translateY(${((r() - 0.5) * 2.6).toFixed(1)}px) rotate(${((r() - 0.5) * 3.4).toFixed(1)}deg) scale(${(0.96 + r() * 0.1).toFixed(2)})`,
        opacity: (0.84 + r() * 0.16).toFixed(2),
      } as CSSProperties,
    }))
  }, [text, seed])
  return words.map((x, i) => {
    const word = (
      <span className="chk-word" style={x.style}>
        {x.w}
      </span>
    )
    return (
      <Fragment key={i}>
        {i > 0 && ' '}
        {tail && i === words.length - 1 ? (
          <span className="chk-tail">
            {word}
            {tail}
          </span>
        ) : (
          word
        )}
      </Fragment>
    )
  })
}

function Underline() {
  const d = useMemo(() => {
    const r = rng(41)
    return `${stroke(0, 4, 150, 2.5, r, 2)} ${stroke(146, 3.4, 22, 8.5, r, 2)}`
  }, [])
  return (
    <svg className="chk-underline" width="156" height="12" viewBox="-2 -1 156 12" aria-hidden>
      <path d={d} />
    </svg>
  )
}

function Item({ idea, seed, ready }: { idea: Idea; seed: number; ready: boolean }) {
  const li = useRef<HTMLLIElement>(null)
  const [strike, setStrike] = useState('')
  const art = useMemo(() => {
    const r = rng(seed)
    return { box: box(r), tick: tick(r), shift: (r() * 5 - 1.5).toFixed(1), tilt: ((r() - 0.5) * 8).toFixed(1), link: linkOut(rng(seed ^ 0x2c7)), linkTilt: ((r() - 0.5) * 10).toFixed(1) }
  }, [seed])
  // The sheet is a bare window that a mouse drags by any part (a native listener on the
  // window): not by this button, or the drag would take its click.
  const linkRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = linkRef.current
    if (!el) return
    const stop = (e: PointerEvent) => e.stopPropagation()
    el.addEventListener('pointerdown', stop)
    return () => el.removeEventListener('pointerdown', stop)
  }, [])

  // One pen stroke per written line. Offsets ignore the words' own slant, so the stroke crosses the middle of the line.
  useLayoutEffect(() => {
    const el = li.current
    if (!idea.done || !ready || !el) return
    const draw = () => {
      const r = rng(seed ^ 0x5bd1)
      const lines = new Map<number, { x0: number; x1: number; y: number }>()
      for (const w of el.querySelectorAll<HTMLElement>('.chk-word')) {
        const x0 = w.offsetLeft
        const x1 = x0 + w.offsetWidth
        const cur = lines.get(w.offsetTop)
        if (cur) cur.x1 = Math.max(cur.x1, x1)
        else lines.set(w.offsetTop, { x0, x1, y: w.offsetTop + w.offsetHeight * 0.56 })
      }
      let d = ''
      for (const { x0, x1, y } of lines.values()) {
        const tilt = (r() - 0.6) * 3.4
        d += stroke(x0 - 3 - r() * 4, y - tilt / 2, x1 + 2 + r() * 6, y + tilt / 2, r)
        // Some get a second go, back the other way.
        if (r() < 0.35) d += stroke(x1 + 1, y + 2.4 + tilt / 2, x0 + (x1 - x0) * r() * 0.3, y + 2 - tilt / 2, r)
      }
      setStrike(d)
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    return () => ro.disconnect()
  }, [idea.done, ready, seed])

  const link = (
    <button
      ref={linkRef}
      type="button"
      className="chk-open"
      aria-label={`Open the ${idea.text} project page`}
      onClick={() => openApp('projects', { slug: ideaSlug(idea) })}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden style={{ rotate: `${art.linkTilt}deg` }}>
        <path d={art.link} />
      </svg>
    </button>
  )
  const text = <Ink text={idea.text} seed={seed} tail={link} />
  return (
    <li ref={li} className="chk-item" data-done={idea.done || undefined}>
      <svg className="chk-box" width="20" height="20" viewBox="0 0 20 20" aria-hidden style={{ rotate: `${art.tilt}deg` }}>
        <path d={art.box} />
        {idea.done && <path className="chk-tick" d={art.tick} />}
      </svg>
      <span className="chk-text" style={{ marginLeft: `${art.shift}px` }}>
        {idea.done ? (
          <>
            <span className="os-vh">Done: </span>
            <del>{text}</del>
          </>
        ) : (
          text
        )}
      </span>
      {strike && (
        <svg className="chk-strike" aria-hidden>
          <path d={strike} />
        </svg>
      )}
    </li>
  )
}
