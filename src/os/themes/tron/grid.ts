import { GRIDS, prefs } from './state'

/**
 * The Tron wallpaper: a perspective grid floor under a dark sky, a lit
 * horizon, and light trails racing along the grid lines, turning at
 * intersections (one in a rival colour). The static scene is painted once
 * per size and colour into an offscreen canvas; each frame only adds the
 * trails, at ~30 fps, and nothing runs when `animate` is false.
 */
const GS = 0.2 // grid spacing in floor units

interface Trail {
  X: number
  Z: number
  dir: [number, number]
  v: number
  pts: { X: number; Z: number }[]
  rival: boolean
  L: number
}

export function paintGrid(canvas: HTMLCanvasElement, { animate }: { animate: boolean }): () => void {
  const st = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  let w = 0
  let h = 0
  let dpr = 1
  let hy = 0
  let cx = 0
  let f = 1
  let trails: Trail[] = []
  let raf = 0
  let last = 0

  const xMax = (Z: number) => ((w / 2) * Z) / f
  const proj = (X: number, Z: number): [number, number] => [cx + (f * X) / Z, hy + f / Z]
  const colour = () => GRIDS[prefs.get().grid]

  function layout() {
    w = canvas.clientWidth || window.innerWidth
    h = canvas.clientHeight || window.innerHeight
    dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    st.width = canvas.width
    st.height = canvas.height
    hy = Math.round(h * 0.6)
    cx = w / 2
    f = Math.max(160, h - hy)
  }

  function paintStatic() {
    const x = st.getContext('2d')!
    x.setTransform(dpr, 0, 0, dpr, 0, 0)
    const rgb = colour().rgb
    const A = (a: number) => `rgb(${rgb} / ${a})`
    x.fillStyle = '#000'
    x.fillRect(0, 0, w, h)
    let g = x.createLinearGradient(0, 0, 0, hy)
    g.addColorStop(0, '#000')
    g.addColorStop(1, A(0.09))
    x.fillStyle = g
    x.fillRect(0, 0, w, hy)
    // A faint wall grid in the sky.
    g = x.createLinearGradient(0, 0, 0, hy)
    g.addColorStop(0, A(0))
    g.addColorStop(1, A(0.07))
    x.strokeStyle = g
    x.lineWidth = 1
    x.beginPath()
    const sp = 56
    for (let X = cx % sp; X < w; X += sp) {
      x.moveTo(Math.round(X) + 0.5, 0)
      x.lineTo(Math.round(X) + 0.5, hy)
    }
    for (let Y = hy - sp; Y > 0; Y -= sp) {
      x.moveTo(0, Math.round(Y) + 0.5)
      x.lineTo(w, Math.round(Y) + 0.5)
    }
    x.stroke()
    g = x.createLinearGradient(0, hy, 0, h)
    g.addColorStop(0, A(0.1))
    g.addColorStop(0.4, 'rgb(0 0 0 / .4)')
    g.addColorStop(1, 'rgb(0 0 0 / 0)')
    x.fillStyle = g
    x.fillRect(0, hy, w, h - hy)
    // Horizon glow.
    x.save()
    x.translate(cx, hy)
    x.scale(1, 0.2)
    g = x.createRadialGradient(0, 0, 0, 0, 0, w * 0.6)
    g.addColorStop(0, A(0.34))
    g.addColorStop(1, A(0))
    x.fillStyle = g
    x.fillRect(-w, -h * 4, w * 2, h * 8)
    x.restore()
    // The floor: lines running to the vanishing point, and rungs closing in on the horizon.
    g = x.createLinearGradient(0, hy, 0, h)
    g.addColorStop(0, A(0))
    g.addColorStop(0.18, A(0.14))
    g.addColorStop(1, A(0.5))
    x.strokeStyle = g
    x.lineWidth = 1
    x.beginPath()
    const zf = 40
    const K = Math.ceil(xMax(zf) / GS)
    for (let k = -K; k <= K; k++) {
      const [x1, y1] = proj(k * GS, zf)
      const [x2, y2] = proj(k * GS, 0.5)
      x.moveTo(x1, y1)
      x.lineTo(x2, y2)
    }
    let prev = 1e9
    for (let j = -3; j < 400; j++) {
      const Z = 1 + j * GS
      if (Z < 0.3) continue
      const y = hy + f / Z
      if (y <= h + 2) {
        if (prev - y < 2.2) break
        x.moveTo(0, y)
        x.lineTo(w, y)
      }
      prev = y
    }
    x.stroke()
    g = x.createLinearGradient(0, 0, w, 0)
    g.addColorStop(0, A(0))
    g.addColorStop(0.5, A(0.95))
    g.addColorStop(1, A(0))
    x.strokeStyle = g
    x.lineWidth = 1.5
    x.shadowColor = A(0.9)
    x.shadowBlur = 14
    x.beginPath()
    x.moveTo(0, hy + 0.5)
    x.lineTo(w, hy + 0.5)
    x.stroke()
    x.shadowBlur = 0
    g = x.createRadialGradient(cx, h * 0.55, Math.min(w, h) * 0.3, cx, h * 0.55, Math.max(w, h) * 0.85)
    g.addColorStop(0, 'rgb(0 0 0 / 0)')
    g.addColorStop(1, 'rgb(0 0 0 / .6)')
    x.fillStyle = g
    x.fillRect(0, 0, w, h)
  }

  function newTrail(rival: boolean): Trail {
    const Z = 1 + Math.floor(2 + Math.random() * 22) * GS
    const X = Math.round(((Math.random() * 2 - 1) * xMax(Z) * 0.7) / GS) * GS
    const ax = Math.random() < 0.6
    return {
      X,
      Z,
      dir: ax ? [Math.random() < 0.5 ? -1 : 1, 0] : [0, Math.random() < 0.5 ? -1 : 1],
      v: 0.5 + Math.random() * 0.45,
      pts: [{ X, Z }],
      rival,
      L: 1.3 + Math.random() * 1.3,
    }
  }

  function turn(t: Trail) {
    const [dx] = t.dir
    const xm = xMax(t.Z)
    let must = false
    let nd: [number, number] | null = null
    if (dx) {
      if (Math.abs(t.X) > xm * 0.82) must = true
      if (must || Math.random() < 0.3) nd = [0, t.Z < 1.7 ? 1 : t.Z > 5.8 ? -1 : Math.random() < 0.5 ? -1 : 1]
    } else {
      if (t.Z < 1.25 || t.Z > 6.6) must = true
      if (must || Math.random() < 0.3) nd = [Math.abs(t.X) > xm * 0.45 ? -Math.sign(t.X) || 1 : Math.random() < 0.5 ? -1 : 1, 0]
    }
    if (nd) {
      t.dir = nd
      t.pts.push({ X: t.X, Z: t.Z })
    }
  }

  function step(t: Trail, dt: number) {
    const d = t.v * dt
    const [dx, dz] = t.dir
    if (dx) {
      const nx = t.X + dx * d
      const gx = dx > 0 ? (Math.floor(t.X / GS + 1e-6) + 1) * GS : (Math.ceil(t.X / GS - 1e-6) - 1) * GS
      if (dx > 0 ? nx >= gx : nx <= gx) {
        t.X = gx
        turn(t)
      } else t.X = nx
    } else {
      const j = (t.Z - 1) / GS
      const nz = t.Z + dz * d
      const gz = 1 + (dz > 0 ? Math.floor(j + 1e-6) + 1 : Math.ceil(j - 1e-6) - 1) * GS
      if (dz > 0 ? nz >= gz : nz <= gz) {
        t.Z = gz
        turn(t)
      } else t.Z = nz
    }
    let tot = 0
    const pts = t.pts.concat([{ X: t.X, Z: t.Z }])
    for (let i = 0; i < pts.length - 1; i++) tot += Math.abs(pts[i + 1].X - pts[i].X) + Math.abs(pts[i + 1].Z - pts[i].Z)
    while (tot > t.L && t.pts.length) {
      const a = t.pts[0]
      const b = t.pts[1] || { X: t.X, Z: t.Z }
      const l = Math.abs(b.X - a.X) + Math.abs(b.Z - a.Z)
      if (tot - l >= t.L && t.pts.length > 1) {
        t.pts.shift()
        tot -= l
      } else {
        const r = l ? (tot - t.L) / l : 0
        a.X += (b.X - a.X) * r
        a.Z += (b.Z - a.Z) * r
        break
      }
    }
  }

  function drawTrail(t: Trail) {
    const c = colour()
    const rgb = t.rival ? c.rival : c.rgb
    const ps = t.pts.concat([{ X: t.X, Z: t.Z }]).map(p => proj(p.X, Math.max(0.6, p.Z)))
    if (ps.length < 2) return
    const hd = ps[ps.length - 1]
    const tl = ps[0]
    const g = ctx.createLinearGradient(tl[0], tl[1], hd[0], hd[1])
    g.addColorStop(0, `rgb(${rgb} / 0)`)
    g.addColorStop(1, `rgb(${rgb} / .95)`)
    const lw = Math.max(1, 2.4 / Math.sqrt(t.Z))
    ctx.beginPath()
    ps.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
    ctx.lineJoin = 'miter'
    ctx.strokeStyle = g
    ctx.globalAlpha = 0.25
    ctx.lineWidth = lw * 4
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.lineWidth = lw
    ctx.stroke()
    const r = 8 * lw
    const hg = ctx.createRadialGradient(hd[0], hd[1], 0, hd[0], hd[1], r)
    hg.addColorStop(0, 'rgb(255 255 255 / .95)')
    hg.addColorStop(0.3, `rgb(${rgb} / .7)`)
    hg.addColorStop(1, `rgb(${rgb} / 0)`)
    ctx.fillStyle = hg
    ctx.beginPath()
    ctx.arc(hd[0], hd[1], r, 0, 7)
    ctx.fill()
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(st, 0, 0)
    if (!prefs.get().trails) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'lighter'
    trails.forEach(drawTrail)
    ctx.globalCompositeOperation = 'source-over'
  }

  function loop(now: number) {
    raf = 0
    if (now - last >= 32) {
      const dt = Math.min(0.1, (now - (last || now)) / 1000)
      last = now
      trails.forEach(t => step(t, dt))
      draw()
    }
    raf = requestAnimationFrame(loop)
  }

  function start() {
    cancelAnimationFrame(raf)
    raf = 0
    if (animate && prefs.get().trails) {
      last = 0
      raf = requestAnimationFrame(loop)
    }
  }

  function reset() {
    layout()
    paintStatic()
    trails = [newTrail(false), newTrail(false), newTrail(false), newTrail(true)]
    // Let them run a moment, so a still frame already shows trails mid-race.
    for (let i = 0; i < 60; i++) trails.forEach(t => step(t, 0.05))
    draw()
  }

  reset()
  start()
  const ro = new ResizeObserver(() => {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) reset()
  })
  ro.observe(canvas)
  let was = prefs.get()
  const unsub = prefs.subscribe(() => {
    const p = prefs.get()
    if (p.grid !== was.grid) paintStatic()
    was = p
    draw()
    start()
  })
  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    unsub()
  }
}
