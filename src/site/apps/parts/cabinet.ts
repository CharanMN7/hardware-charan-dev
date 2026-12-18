/**
 * The 3D parts cabinet: an anodised aluminium frame of clear acrylic drawers,
 * one per part, each with its drawing inside and a Dymo-style label tape.
 * Clicking a drawer slides it out; filtering frosts the drawers that don't
 * match. Lit by a studio environment (RoomEnvironment through PMREM) with
 * physically based materials and neutral tone mapping, and rendered only
 * while something moves.
 *
 * Plain three.js on a canvas the cabinet owns inside `host`; the React app
 * talks to it through the returned handle. Throws when WebGL is missing.
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Kind, KindId, Part } from '@/data/parts'
import { drawPart } from './drawings'
import { holoCanvas } from './holo'

export interface CabinetLook {
  dark: boolean
  /** The Tron theme: black metal, lit edges, holograms in the drawers, outlined tags. */
  tron?: boolean
  /** CSS colour for the handles of drawers that are open or match a search. */
  accent: string
}

export interface CabinetOptions {
  host: HTMLElement
  /** Parts in cabinet order. */
  parts: Part[]
  kinds: Record<KindId, Kind>
  look: CabinetLook
  /** Fewer pixels and no glass refraction (perf lite). */
  lite?: boolean
  reducedMotion?: boolean
  onPick(id: string | null): void
}

export interface CabinetHandle {
  select(id: string | null): void
  filter(match: ((p: Part) => boolean) | null): void
  setLook(look: CabinetLook): void
  /** Stop rendering while the window is hidden. */
  setActive(on: boolean): void
  /** Arrow keys move between drawers, Enter opens one. Returns true when handled. */
  key(e: KeyboardEvent): boolean
  blur(): void
  wave(): void
  dispose(): void
}

/* Cabinet units: a drawer slot is 1 × 0.8, with rails between and a frame around. */
const CW = 1
const CH = 0.8
const G = 0.07
const F = 0.16
const D = 1.05
const OPEN = 0.62
const TEX = 420 // texture pixels per unit

type Slot = { it: Part | null; col: number; row: number; span: number }

interface Drawer {
  g: THREE.Group
  it: Part | null
  front: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  tape: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  card: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  handle: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  cast: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  cur: number
  tgt: number
  dim: number
  dimT: number
  hot: number
  hotT: number
  bump: number
  /** Tron: the front's lit outline. */
  edge: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null
  cx: number
  cy: number
  w: number
  sl: Slot
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function rrect(x: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, r: number) {
  x.beginPath()
  if (x.roundRect) x.roundRect(X, Y, W, H, r)
  else x.rect(X, Y, W, H)
}

/** Lay parts out row by row; a wide part never splits across rows (a spare fills the gap). */
function pack(parts: Part[], n: number) {
  const out: Slot[] = []
  const q = parts.slice()
  let row = 0
  let col = 0
  const adv = (s: number) => {
    col += s
    if (col >= n) {
      col = 0
      row++
    }
  }
  while (q.length) {
    let idx = 0
    if (q[0].wide && n - col < 2) {
      idx = q.findIndex(it => !it.wide)
      if (idx < 0) {
        out.push({ it: null, col, row, span: 1 })
        adv(1)
        continue
      }
    }
    const it = q.splice(idx, 1)[0]
    const span = it.wide ? 2 : 1
    out.push({ it, col, row, span })
    adv(span)
  }
  if (col > 0) {
    while (col < n) out.push({ it: null, col: col++, row, span: 1 })
    row++
  }
  return { slots: out, rows: row }
}

const size = (n: number, rows: number) => ({ w: n * CW + (n - 1) * G + 2 * F, h: rows * CH + (rows - 1) * G + 2 * F })

export function createCabinet(o: CabinetOptions): CabinetHandle {
  const { host, parts, kinds } = o
  const rm = !!o.reducedMotion
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.setClearColor(0x000000, 0)
  const cvs = renderer.domElement
  cvs.className = 'parts-gl'
  cvs.setAttribute('aria-hidden', 'true')
  host.prepend(cvs)

  const tip = document.createElement('div')
  tip.className = 'parts-tip'
  tip.setAttribute('aria-hidden', 'true')
  host.append(tip)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 400)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const env = pmrem.fromScene(room, 0.04).texture
  room.traverse(obj => {
    const m = obj as THREE.Mesh
    m.geometry?.dispose()
    const mat = m.material as THREE.Material | undefined
    mat?.dispose()
  })
  scene.environment = env
  scene.environmentIntensity = 1.1
  const key = new THREE.DirectionalLight(0xffffff, 1.5)
  key.position.set(-4, 8, 12)
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xffffff, 0.35)
  rim.position.set(8, 2, 6)
  scene.add(rim)

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const tex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = aniso
    return t
  }

  /* Shared materials: their colours follow the look (silver or space grey). */
  const metal = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.3 })
  const rail = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.4 })
  const back = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.9 })
  const tray = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.62, metalness: 0 })
  const shared = new Set<THREE.Material>([metal, rail, back, tray])
  const accent = new THREE.Color()
  const glassTint = new THREE.Color(0xffffff)
  const milk = new THREE.Color(0xf5f7f9)
  const handleBase = new THREE.Color()

  let tron = !!o.look.tron
  let accentCss = ''
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85, toneMapped: false })
  shared.add(edgeMat)

  function applyLook(l: CabinetLook) {
    tron = !!l.tron
    accentCss = l.accent.trim() || '#0a84ff'
    try {
      accent.setStyle(accentCss)
    } catch {
      accent.set(0x0a84ff)
    }
    if (tron) {
      // Black anodised metal; the light is in the edges and the holograms.
      metal.color.set(0x0c171b)
      rail.color.set(0x081115)
      back.color.set(0x000000)
      tray.color.set(0x050b0e)
      handleBase.copy(accent).multiplyScalar(0.35)
      edgeMat.color.copy(accent)
      // No white clear-coat sheen and a dim room: the light comes from the edges and holograms.
      metal.clearcoat = 0
      metal.roughness = 0.45
      scene.environmentIntensity = 0.28
      key.intensity = 0.5
    } else {
      metal.clearcoat = 0.35
      metal.roughness = 0.3
      scene.environmentIntensity = 1.1
      key.intensity = 1.5
      // Graphite anodised aluminium: white drawers read against it in either scheme.
      metal.color.set(l.dark ? 0x4d5157 : 0x80868e)
      rail.color.set(l.dark ? 0x3d4146 : 0x6c7279)
      back.color.set(0x2b2e33)
      tray.color.set(0xf2f4f6)
      handleBase.set(l.dark ? 0x8d939a : 0x9ba1a9)
    }
  }
  applyLook(o.look)

  /* Geometry caches (keyed by size) and per-build disposables. */
  const geos = new Map<string, THREE.BufferGeometry>()
  const geo = (k: string, make: () => THREE.BufferGeometry) => {
    let g = geos.get(k)
    if (!g) geos.set(k, (g = make()))
    return g
  }
  const box = (w: number, h: number, d: number) => geo(`b${w.toFixed(3)}|${h.toFixed(3)}|${d}`, () => new THREE.BoxGeometry(w, h, d))
  const rbox = (w: number, h: number, d: number, r: number) =>
    geo(`r${w.toFixed(3)}|${h.toFixed(3)}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r))
  const plane = (w: number, h: number) => geo(`p${w.toFixed(3)}|${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h))
  let owned: { geo: THREE.BufferGeometry[]; mat: THREE.Material[]; tex: THREE.Texture[] } = { geo: [], mat: [], tex: [] }

  /** Tron's tag: the label in the grid colour, mono, in a lit outline on black. */
  function tronTag(text: string, lw: number, lh: number) {
    const W = Math.round(lw * TEX)
    const H = Math.round(lh * TEX)
    const c = canvas(W, H)
    const x = c.getContext('2d')!
    x.fillStyle = 'rgba(0,4,6,.92)'
    x.fillRect(0, 0, W, H)
    x.strokeStyle = accentCss
    x.lineWidth = Math.max(2, H * 0.06)
    x.shadowColor = accentCss
    x.shadowBlur = H * 0.25
    x.strokeRect(x.lineWidth, x.lineWidth, W - 2 * x.lineWidth, H - 2 * x.lineWidth)
    const fam = '"Share Tech Mono", ui-monospace, monospace'
    let s = Math.round(H * 0.56)
    x.font = `400 ${s}px ${fam}`
    const w = x.measureText(text).width
    const max = W - H * 0.5
    if (w > max) {
      s = Math.floor((s * max) / w)
      x.font = `400 ${s}px ${fam}`
    }
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillStyle = accentCss
    x.shadowBlur = H * 0.18
    x.fillText(text, W / 2, H * 0.54)
    return tex(c)
  }

  function tapeTexture(text: string, bg: string, ink: string, lw: number, lh: number) {
    if (tron) return tronTag(text, lw, lh)
    const W = Math.round(lw * TEX)
    const H = Math.round(lh * TEX)
    const c = canvas(W, H)
    const x = c.getContext('2d')!
    rrect(x, 0, 0, W, H, H * 0.14)
    x.fillStyle = bg
    x.fill()
    const g = x.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, 'rgba(255,255,255,.22)')
    g.addColorStop(0.42, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(0,0,0,.18)')
    x.fillStyle = g
    x.fill()
    const fam = '"Barlow Condensed","Arial Narrow",sans-serif'
    let s = Math.round(H * 0.62)
    x.font = `800 ${s}px ${fam}`
    const w = x.measureText(text).width + s * 0.06 * text.length
    const max = W - H * 0.45
    if (w > max) {
      s = Math.floor((s * max) / w)
      x.font = `800 ${s}px ${fam}`
    }
    if ('letterSpacing' in x) (x as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(s * 0.06)}px`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    // Embossed letters: a dark lip under the light face, like punched tape.
    x.fillStyle = 'rgba(0,0,0,.34)'
    x.fillText(text, W / 2, H * 0.56)
    x.fillStyle = ink
    x.fillText(text, W / 2, H * 0.52)
    return tex(c)
  }

  /** The inside of a drawer: frosted plastic with the part's drawing standing in it. Opaque, so the clear front refracts it. */
  function cardTexture(it: Part | null, w: number, h: number) {
    const W = Math.round(w * TEX)
    const H = Math.round(h * TEX)
    const c = canvas(W, H)
    const x = c.getContext('2d')!
    if (tron) {
      // A dark bay with a lit floor grid, the part standing in it as a hologram.
      const bg = x.createRadialGradient(W / 2, H * 0.85, H * 0.05, W / 2, H * 0.7, Math.max(W, H) * 0.8)
      bg.addColorStop(0, '#08262c')
      bg.addColorStop(1, '#000306')
      x.fillStyle = bg
      x.fillRect(0, 0, W, H)
      x.save()
      x.globalAlpha = 0.28
      x.strokeStyle = accentCss
      x.lineWidth = 1
      x.beginPath()
      const hy = H * 0.62
      for (let k = -12; k <= 12; k++) {
        x.moveTo(W / 2 + k * W * 0.02, hy)
        x.lineTo(W / 2 + k * W * 0.16, H)
      }
      for (let j = 1; j < 7; j++) {
        const y = hy + (H - hy) * (1 - 1 / (1 + j * 0.45))
        x.moveTo(0, y)
        x.lineTo(W, y)
      }
      x.stroke()
      x.restore()
      if (it) {
        const ih = 0.55 * TEX
        const bw = it.wide ? 896 : 448
        const k = ih / 256
        const mask = holoCanvas(it, k, false)
        const lit = canvas(mask.width, mask.height)
        const lx = lit.getContext('2d')!
        lx.drawImage(mask, 0, 0)
        lx.globalCompositeOperation = 'source-in'
        lx.fillStyle = accentCss
        lx.fillRect(0, 0, lit.width, lit.height)
        const dw = bw * k
        x.shadowColor = accentCss
        x.shadowBlur = 10
        x.drawImage(lit, (W - dw) / 2, H / 2 + 0.085 * TEX - ih / 2, dw, ih)
        x.shadowBlur = 0
      }
      return tex(c)
    }
    const g = x.createRadialGradient(W / 2, H * 0.38, H * 0.06, W / 2, H * 0.5, Math.max(W, H) * 0.75)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.6, '#f3f5f7')
    g.addColorStop(1, '#d9dfe5')
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
    // A soft floor line where the tray bottom meets the back.
    const f = x.createLinearGradient(0, H * 0.78, 0, H)
    f.addColorStop(0, 'rgba(120,132,145,0)')
    f.addColorStop(1, 'rgba(120,132,145,.28)')
    x.fillStyle = f
    x.fillRect(0, H * 0.78, W, H * 0.22)
    if (it) {
      const ih = 0.55 * TEX
      const bw = it.wide ? 896 : 448
      const k = ih / 256
      const art = drawPart(it, k, false)
      const dw = bw * k
      // Centred a little below the middle, clear of the label tape.
      x.drawImage(art, (W - dw) / 2, H / 2 + 0.085 * TEX - ih / 2, dw, ih)
    }
    return tex(c)
  }

  const softCache = new Map<string, THREE.Texture>()
  function softRect(w: number, h: number) {
    const k = w.toFixed(3)
    let t = softCache.get(k)
    if (t) return t
    const s = 80
    const p = 0.3
    const cw = Math.ceil((w + 2 * p) * s)
    const ch = Math.ceil((h + 2 * p) * s)
    const c = canvas(cw, ch)
    const x = c.getContext('2d')!
    x.shadowColor = 'rgba(0,0,0,1)'
    x.shadowBlur = s * 0.16
    x.shadowOffsetX = cw
    x.fillStyle = '#000'
    x.fillRect(p * s - cw, p * s, w * s, h * s)
    t = tex(c)
    softCache.set(k, t)
    return t
  }

  function shadowMesh(W: number, H: number) {
    const s = 40
    const pad = 1
    const cw = Math.ceil((W + 2 * pad) * s)
    const ch = Math.ceil((H + 2 * pad) * s)
    const c = canvas(cw, ch)
    const x = c.getContext('2d')!
    x.shadowColor = 'rgba(0,0,0,.5)'
    x.shadowBlur = s * 0.42
    x.shadowOffsetX = cw
    x.fillStyle = '#000'
    x.fillRect(pad * s - cw, pad * s, W * s, H * s)
    const t = tex(c)
    const g = new THREE.PlaneGeometry(W + 2 * pad, H + 2 * pad)
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })
    owned.geo.push(g)
    owned.mat.push(m)
    owned.tex.push(t)
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(0.08, -0.16, -D / 2 - 0.26)
    mesh.renderOrder = -1
    return mesh
  }

  /** The outer frame: one extruded, bevelled piece with a hole for the drawers. */
  function frameGeometry(W: number, H: number) {
    const r = 0.07
    const s = new THREE.Shape()
    s.moveTo(-W / 2 + r, -H / 2)
    s.lineTo(W / 2 - r, -H / 2)
    s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r)
    s.lineTo(W / 2, H / 2 - r)
    s.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2)
    s.lineTo(-W / 2 + r, H / 2)
    s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r)
    s.lineTo(-W / 2, -H / 2 + r)
    s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2)
    const iw = W / 2 - F
    const ih = H / 2 - F
    const hole = new THREE.Path()
    hole.moveTo(-iw, -ih)
    hole.lineTo(-iw, ih)
    hole.lineTo(iw, ih)
    hole.lineTo(iw, -ih)
    hole.lineTo(-iw, -ih)
    s.holes.push(hole)
    const bevel = 0.014
    const g = new THREE.ExtrudeGeometry(s, { depth: D - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 })
    g.translate(0, 0, -D / 2 + bevel)
    return g
  }

  let group: THREE.Group | null = null
  let drawers: Drawer[] = []
  let cols = 0
  let dims = { w: 1, h: 1 }
  let hover: Drawer | null = null
  let kb: Drawer | null = null
  let openD: Drawer | null = null
  let selected: string | null = null
  let match: ((p: Part) => boolean) | null = null
  let margin = 0.45
  let wave = 0
  let raf = 0
  let active = true
  let disposed = false
  const par = { x: 0, y: 0 }
  const parT = { x: 0, y: 0 }

  function clear() {
    if (!group) return
    scene.remove(group)
    for (const g of owned.geo) g.dispose()
    for (const m of owned.mat) if (!shared.has(m)) m.dispose()
    for (const t of owned.tex) t.dispose()
    owned = { geo: [], mat: [], tex: [] }
    group = null
  }

  function build(n: number) {
    clear()
    cols = n
    group = new THREE.Group()
    scene.add(group)
    drawers = []
    hover = null
    kb = null
    const { slots, rows } = pack(parts, n)
    const { w: W, h: H } = size(n, rows)
    dims = { w: W, h: H }
    const add = <M extends THREE.Material>(g: THREE.BufferGeometry, m: M, x: number, y: number, z: number, p?: THREE.Object3D) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.position.set(x, y, z)
      ;(p ?? group!).add(mesh)
      return mesh
    }
    group.add(shadowMesh(W, H))
    add(box(W - 0.02, H - 0.02, 0.04), back, 0, 0, -D / 2 + 0.03)
    const fg = frameGeometry(W, H)
    owned.geo.push(fg)
    add(fg, metal, 0, 0, 0)
    if (tron) {
      const eg = new THREE.EdgesGeometry(fg, 40)
      owned.geo.push(eg)
      group.add(new THREE.LineSegments(eg, edgeMat))
    }
    for (let r = 1; r < rows; r++) add(box(W - 2 * F, G, D - 0.06), rail, 0, H / 2 - F - r * CH - (r - 1) * G - G / 2, -0.03)

    slots.forEach((sl, i) => {
      const w = sl.span * CW + (sl.span - 1) * G
      const x0 = -W / 2 + F + sl.col * (CW + G)
      const cx = x0 + w / 2
      const cy = H / 2 - F - sl.row * (CH + G) - CH / 2
      const it = sl.it
      if (sl.col > 0) add(box(G, CH, D - 0.06), rail, x0 - G / 2, cy, -0.03)

      const g = new THREE.Group()
      g.position.set(cx, cy, 0)
      group!.add(g)

      // The tray: frosted plastic sides and floor, open at the front.
      const t = 0.022
      add(box(w - 0.03, t, D - 0.12), tray, 0, -CH / 2 + 0.02, -0.02, g)
      add(box(t, CH - 0.05, D - 0.12), tray, -w / 2 + 0.026, 0, -0.02, g)
      add(box(t, CH - 0.05, D - 0.12), tray, w / 2 - 0.026, 0, -0.02, g)

      // What you see through the front: the inside, with the part standing in it.
      const cw = w - 0.07
      const ch = CH - 0.07
      const ct = cardTexture(it, cw, ch)
      const cm = new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })
      owned.tex.push(ct)
      owned.mat.push(cm)
      const card = add(plane(cw, ch), cm, 0, 0, D / 2 - 0.09, g)

      // Clear acrylic front: refracts and reflects; frosts when filtered out.
      const fm = new THREE.MeshPhysicalMaterial({
        color: glassTint.clone(),
        metalness: 0,
        roughness: 0,
        ior: 1.49,
        thickness: 0.03,
        specularIntensity: 1,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        ...(o.lite ? { transparent: true, opacity: 0.16 } : { transmission: 1 }),
      })
      owned.mat.push(fm)
      const front = add(rbox(w - 0.016, CH - 0.016, 0.03, 0.014), fm, 0, 0, D / 2 - 0.015, g)
      let edge: Drawer['edge'] = null
      if (tron) {
        const em = new THREE.LineBasicMaterial({ color: accent.clone(), transparent: true, opacity: 0.35, toneMapped: false })
        owned.mat.push(em)
        edge = new THREE.LineSegments(geo(`e${w.toFixed(3)}`, () => new THREE.EdgesGeometry(new THREE.BoxGeometry(w - 0.016, CH - 0.016, 0.03))), em)
        edge.position.set(0, 0, D / 2 - 0.015)
        g.add(edge)
      }

      const hm = new THREE.MeshPhysicalMaterial({ color: handleBase.clone(), metalness: 0.9, roughness: 0.25, clearcoat: 1 })
      owned.mat.push(hm)
      const handle = add(rbox(Math.min(w * 0.34, 0.56), 0.055, 0.06, 0.024), hm, 0, -CH / 2 + 0.07, D / 2 + 0.028, g)

      const lw = w - 0.08
      const lh = 0.2
      const lab = it ? [it.tag, kinds[it.cat].c, kinds[it.cat].t] : ['SPARE', '#d9dde2', '#59636c']
      const tt = tapeTexture(lab[0], lab[1], lab[2], lw, lh)
      // Satin vinyl: a little sheen, never enough glare to wash out the letters.
      const tm = new THREE.MeshPhysicalMaterial({ map: tt, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.45, specularIntensity: 0.5, alphaTest: 0.02, transparent: true })
      owned.tex.push(tt)
      owned.mat.push(tm)
      const tape = add(plane(lw, lh), tm, 0, CH / 2 - 0.035 - lh / 2, D / 2 + 0.002, g)
      tape.rotation.z = (((i * 37) % 9) - 4) * 0.0045
      tape.renderOrder = 6

      const sm = new THREE.MeshBasicMaterial({ map: softRect(w, CH), transparent: true, depthWrite: false, opacity: 0, toneMapped: false })
      owned.mat.push(sm)
      const cast = add(plane(w + 0.6, CH + 0.6), sm, cx, cy, D / 2 + 0.006)
      cast.renderOrder = 5
      cast.visible = false

      const d: Drawer = { g, it, front, tape, card, handle, cast, cur: 0, tgt: 0, dim: 0, dimT: 0, hot: 0, hotT: 0, bump: 0, cx, cy, w, sl, edge }
      for (const m of [front, tape, card]) m.userData.d = d
      drawers.push(d)
    })
    openD = selected ? (drawers.find(d => d.it?.id === selected) ?? null) : null
    if (openD) openD.cur = OPEN
    refresh()
    fit()
  }

  const picks = () => drawers.flatMap(d => [d.front, d.tape, d.card])

  /** Drawers narrower than this (CSS px) stop reading: the cabinet scrolls instead of shrinking. */
  const MIN_DRAWER = 72
  /** Canvas height when the cabinet scrolls (0 = it fits the stage). */
  let tall = 0

  /**
   * Columns for this stage: the count that makes drawers biggest when the
   * whole cabinet fits; on small or narrow stages (tablets, phones, a
   * squeezed window), the most columns that keep drawers readable, with the
   * stage scrolling down the rest.
   */
  function layout(w: number, h: number) {
    margin = w < 480 ? 0.3 : 0.42
    let best = 6
    let bestK = 0
    for (let n = 3; n <= 14; n++) {
      const s = size(n, pack(parts, n).rows)
      const k = Math.min(w / (s.w + 2 * margin), h / (s.h + 2 * margin))
      if (k > bestK * 1.02) {
        bestK = k
        best = n
      }
    }
    if (bestK * CW >= MIN_DRAWER) return { n: best, tall: 0 }
    let n = 3
    for (let c = 14; c >= 3; c--) {
      const s = size(c, pack(parts, c).rows)
      if ((w / (s.w + 2 * margin)) * CW >= MIN_DRAWER) {
        n = c
        break
      }
    }
    const s = size(n, pack(parts, n).rows)
    const height = Math.ceil((w / (s.w + 2 * margin)) * (s.h + 2 * margin))
    return { n, tall: height > h ? height : 0 }
  }

  function camDist(c: THREE.PerspectiveCamera) {
    const t = Math.tan(THREE.MathUtils.degToRad(c.fov / 2))
    return Math.max((dims.h / 2 + margin) / t, (dims.w / 2 + margin) / (t * c.aspect))
  }

  function pose(px: number, py: number) {
    // A little above centre, so the frame's top and an open drawer's tray show depth.
    camera.position.set(px, py + 0.75, camDist(camera) + D / 2)
    camera.lookAt(0, -0.05, 0)
  }

  function fit() {
    const w = host.clientWidth
    const h = tall || host.clientHeight
    if (!w || !h) return
    host.classList.toggle('scroll', tall > 0)
    cvs.style.height = tall ? `${tall}px` : ''
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lite ? 1 : 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    kick()
  }

  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    const l = layout(w, h)
    tall = l.tall
    if (l.n !== cols) build(l.n)
    else fit()
  }

  function refresh() {
    const on = !!match
    for (const d of drawers) {
      const m = !!d.it && (!match || match(d.it))
      d.dimT = on && !m ? 1 : 0
      d.hotT = d === openD || (on && m) || d === kb ? 1 : 0
      d.tgt = d === openD ? OPEN : on && m ? 0.15 : d === hover || d === kb ? 0.09 : 0
    }
    kick()
  }

  function toScreen(d: Drawer, dy = 0) {
    pose(par.x * 0.35, par.y * 0.22)
    camera.updateMatrixWorld()
    const v = new THREE.Vector3(d.cx, d.cy + dy, D / 2 + d.cur).project(camera)
    return { x: ((v.x + 1) / 2) * host.clientWidth, y: ((1 - v.y) / 2) * (tall || host.clientHeight) }
  }

  function kick() {
    if (!raf && active && !disposed) raf = requestAnimationFrame(tick)
  }

  function tick(now: number) {
    raf = 0
    if (!active || disposed) return
    const k = rm ? 1 : 0.17
    let moving = false
    if (wave) {
      const t = (now - wave) / 1000
      for (const d of drawers) {
        const s = t - (d.sl.col * 0.05 + d.sl.row * 0.08)
        d.bump = s > 0 && s < 0.5 ? Math.sin((s / 0.5) * Math.PI) * 0.13 : 0
      }
      if (t > 2.6) {
        wave = 0
        for (const d of drawers) d.bump = 0
      }
      moving = true
    }
    for (const d of drawers) {
      const dz = d.tgt - d.cur
      const dd = d.dimT - d.dim
      const dh = d.hotT - d.hot
      if (Math.abs(dz) > 0.0004 || Math.abs(dd) > 0.002 || Math.abs(dh) > 0.002) {
        moving = true
        d.cur += dz * k
        d.dim += dd * k
        d.hot += dh * k
      } else {
        d.cur = d.tgt
        d.dim = d.dimT
        d.hot = d.hotT
      }
      const z = d.cur + d.bump
      d.g.position.z = z
      const fm = d.front.material
      fm.color.copy(glassTint).lerp(milk, d.dim)
      fm.roughness = 0.45 * d.dim
      if (o.lite) fm.opacity = 0.16 + 0.66 * d.dim
      else fm.transmission = 1 - 0.75 * d.dim
      // Faded, not gone: the cut-off (alphaTest) sits well below the dimmest tape.
      d.tape.material.opacity = 1 - 0.5 * d.dim
      d.handle.material.color.copy(handleBase).lerp(accent, d.hot)
      if (d.edge) d.edge.material.opacity = (0.35 + 0.65 * d.hot) * (1 - 0.6 * d.dim)
      const s = Math.min(1, Math.max(0, z / OPEN))
      d.cast.visible = s > 0.01
      d.cast.material.opacity = 0.4 * s
      d.cast.position.set(d.cx + 0.07 * s, d.cy - 0.11 * s, D / 2 + 0.006)
    }
    par.x += (parT.x - par.x) * k
    par.y += (parT.y - par.y) * k
    if (Math.abs(parT.x - par.x) > 0.001 || Math.abs(parT.y - par.y) > 0.001) moving = true
    pose(par.x * 0.35, par.y * 0.22)
    renderer.render(scene, camera)
    if (moving) kick()
  }

  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  function pick(e: PointerEvent): Drawer | null {
    const r = cvs.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const h = ray.intersectObjects(picks(), false)[0]
    return h ? (h.object.userData.d as Drawer) : null
  }

  function showTip(d: Drawer, x: number, y: number) {
    if (!d.it) return
    tip.textContent = d.it.name
    tip.classList.add('on')
    const W = host.clientWidth
    x = Math.max(4, Math.min(x, W - tip.offsetWidth - 4))
    tip.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`
  }
  const hideTip = () => tip.classList.remove('on')

  let down: { x: number; y: number } | null = null
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    const r = cvs.getBoundingClientRect()
    if (!rm) {
      parT.x = ((e.clientX - r.left) / r.width) * 2 - 1
      parT.y = -(((e.clientY - r.top) / r.height) * 2 - 1)
    }
    const d = pick(e)
    const h = d?.it ? d : null
    if (h !== hover) {
      hover = h
      host.classList.toggle('hot', !!h)
      refresh()
    }
    if (h && h !== openD) showTip(h, e.clientX - r.left + 14, e.clientY - r.top + 20)
    else hideTip()
    kick()
  }
  const onLeave = () => {
    hover = null
    parT.x = parT.y = 0
    hideTip()
    host.classList.remove('hot')
    refresh()
  }
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY }
  }
  const onUp = (e: PointerEvent) => {
    if (!down) return
    const dx = e.clientX - down.x
    const dy = e.clientY - down.y
    down = null
    if (dx * dx + dy * dy > 100) return
    const d = pick(e)
    hideTip()
    if (d?.it) o.onPick(d.it.id === selected ? null : d.it.id)
    else if (selected) o.onPick(null)
  }
  cvs.addEventListener('pointermove', onMove)
  cvs.addEventListener('pointerleave', onLeave)
  cvs.addEventListener('pointerdown', onDown)
  cvs.addEventListener('pointerup', onUp)

  const ro = new ResizeObserver(() => resize())
  ro.observe(host)

  const lost = (e: Event) => e.preventDefault()
  cvs.addEventListener('webglcontextlost', lost)

  {
    const l = layout(host.clientWidth || 900, host.clientHeight || 520)
    tall = l.tall
    build(l.n)
  }

  return {
    select(id) {
      selected = id
      openD = id ? (drawers.find(d => d.it?.id === id) ?? null) : null
      refresh()
      // A scrolling cabinet brings the opened drawer into view.
      if (openD && tall) {
        const y = toScreen(openD).y
        if (y < host.scrollTop + 40 || y > host.scrollTop + host.clientHeight - 40)
          host.scrollTo({ top: Math.max(0, y - host.clientHeight / 2), behavior: rm ? 'auto' : 'smooth' })
      }
    },
    filter(m) {
      match = m
      refresh()
    },
    setLook(l) {
      const was = { tron, accentCss }
      applyLook(l)
      // Tron's textures are drawn in the grid colour: switching in or out of it, or recolouring it, rebuilds.
      if (was.tron !== tron || (tron && was.accentCss !== accentCss)) {
        build(cols)
        return
      }
      for (const d of drawers) d.handle.material.color.copy(handleBase).lerp(accent, d.hot)
      kick()
    },
    setActive(on) {
      active = on
      if (on) {
        resize()
        kick()
      }
    },
    key(e) {
      const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
      const live = drawers.filter(d => d.it)
      if (dirs[e.key]) {
        const cur = kb ?? openD
        if (!cur) kb = live[0]
        else {
          const [dx, dy] = dirs[e.key]
          let best: Drawer | null = null
          let bs = 1e9
          for (const d of live) {
            const vx = d.cx - cur.cx
            const vy = d.cy - cur.cy
            if (vx * dx + vy * dy <= 0.01) continue
            const sc = Math.hypot(vx, vy) + Math.abs(dx ? vy : vx) * 2
            if (sc < bs) {
              bs = sc
              best = d
            }
          }
          if (best) kb = best
        }
        refresh()
        if (kb) {
          const p = toScreen(kb, CH / 2)
          showTip(kb, p.x - 30, p.y - 34)
        }
        return true
      }
      if ((e.key === 'Enter' || e.key === ' ') && kb?.it) {
        o.onPick(kb.it.id === selected ? null : kb.it.id)
        return true
      }
      return false
    },
    blur() {
      hideTip()
      if (kb) {
        kb = null
        refresh()
      }
    },
    wave() {
      if (!rm) {
        wave = performance.now()
        kick()
      }
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      cvs.removeEventListener('pointermove', onMove)
      cvs.removeEventListener('pointerleave', onLeave)
      cvs.removeEventListener('pointerdown', onDown)
      cvs.removeEventListener('pointerup', onUp)
      cvs.removeEventListener('webglcontextlost', lost)
      clear()
      for (const g of geos.values()) g.dispose()
      for (const m of shared) m.dispose()
      for (const t of softCache.values()) t.dispose()
      env.dispose()
      pmrem.dispose()
      renderer.dispose()
      cvs.remove()
      tip.remove()
    },
  }
}
