import { rng } from './hand'

/**
 * Paints a sheet torn off a spiral notepad: the ripped strip of wire holes
 * along the top, paper grain and fibres, the crease from being folded into a
 * pocket, and its shadow. The ruled lines and the writing are DOM on top, so
 * they scroll; this is only the paper. Painted once per size and theme.
 */

export interface PaperLook {
  paper: string
  /** The raw fibres along the tear. */
  fibre: string
  shade: string
  shadow: string
  /** Tron: a lit outline instead of shadows and grain. */
  glow?: string
}

/** The folded corner, bottom right (checklist.css draws the flap). */
const FOLD = 24

function sheet(w: number, h: number, r: () => number): { outline: Path2D; tear: Path2D } {
  const outline = new Path2D()
  const tear = new Path2D()
  const both = (x: number, y: number, first = false) => {
    if (first) {
      outline.moveTo(x, y)
      tear.moveTo(x, y)
    } else {
      outline.lineTo(x, y)
      tear.lineTo(x, y)
    }
  }
  const n = Math.round(w / 17.5)
  const pitch = w / n
  const rad = 3.5
  const cy = 10.5
  both(0, 3 + r() * 3, true)
  let x = 0
  for (let i = 0; i < n; i++) {
    const cx = pitch * (i + 0.5)
    // The paper between two holes: mostly a ragged tab, now and then ripped right off.
    const lost = r() < 0.16
    const right = cx - rad * (0.35 + r() * 0.55)
    const top = lost ? cy - 1 + r() * 4 : r() * 3.2
    const steps = 4 + Math.floor(r() * 3)
    for (let s = 0; s <= steps; s++) both(x + ((right - x) * s) / steps, top + (r() - 0.5) * (lost ? 3 : 1.8) + (s === 0 || s === steps ? 1.2 : 0))
    // Down one side of the hole, round it, and up the other.
    const a0 = Math.PI * (1.18 + r() * 0.2)
    const a1 = Math.PI * (-0.18 - r() * 0.2)
    for (let s = 0; s <= 10; s++) {
      const a = a0 + ((a1 - a0) * s) / 10
      both(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
    }
    x = cx + rad * (0.35 + r() * 0.55)
  }
  for (let s = 0; s <= 3; s++) both(x + ((w - x) * s) / 3, 1.5 + r() * 2.6)
  // The other three sides were cut by a machine: straight, with one corner folded over.
  outline.lineTo(w, h - FOLD)
  outline.lineTo(w - FOLD, h)
  outline.lineTo(2.5, h)
  outline.quadraticCurveTo(0, h, 0, h - 2.5)
  outline.closePath()
  return { outline, tear }
}

let grain: HTMLCanvasElement | null = null
/** Fine noise, tiled over the sheet. */
function grainTile(): HTMLCanvasElement {
  if (grain) return grain
  const c = document.createElement('canvas')
  c.width = c.height = 192
  const g = c.getContext('2d')!
  const img = g.createImageData(192, 192)
  const r = rng(77)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r()
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0.5 ? 255 : 70
    img.data[i + 3] = Math.abs(v - 0.5) * 34
  }
  g.putImageData(img, 0, 0)
  return (grain = c)
}

/** `margin` is the room around the sheet for its shadow. */
export function paintPaper(canvas: HTMLCanvasElement, width: number, height: number, margin: number, look: PaperLook) {
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  canvas.width = Math.round((width + margin * 2) * dpr)
  canvas.height = Math.round((height + margin * 2) * dpr)
  const g = canvas.getContext('2d')
  if (!g) return
  g.setTransform(dpr, 0, 0, dpr, margin * dpr, margin * dpr)
  const r = rng(2026)
  const { outline, tear } = sheet(width, height, r)

  // Shadow offsets and blur ignore the transform, so scale them here.
  const shadow = (y: number, blur: number, color: string) => {
    g.shadowColor = color
    g.shadowOffsetY = y * dpr
    g.shadowBlur = blur * dpr
    g.fillStyle = look.paper
    g.fill(outline)
  }
  g.save()
  if (look.glow) {
    g.fillStyle = look.paper
    g.fill(outline)
    g.strokeStyle = look.glow
    g.lineWidth = 1.2
    g.shadowColor = look.glow
    g.shadowBlur = 10 * dpr
    g.stroke(outline)
    g.restore()
    return
  }
  g.globalAlpha = 1
  shadow(1, 2, look.shadow)
  shadow(8, 18, look.shadow)
  g.restore()

  g.save()
  g.clip(outline)
  g.fillStyle = look.paper
  g.fillRect(0, 0, width, height)

  // Uneven tone: the sheet has been handled.
  for (let i = 0; i < 9; i++) {
    const x = r() * width
    const y = r() * height
    const rad = 60 + r() * 150
    const m = g.createRadialGradient(x, y, 0, x, y, rad)
    m.addColorStop(0, look.shade)
    m.addColorStop(1, 'transparent')
    g.globalAlpha = 0.1 + r() * 0.16
    g.fillStyle = m
    g.fillRect(0, 0, width, height)
  }
  // Fibres.
  g.lineWidth = 0.5
  g.strokeStyle = look.shade
  for (let i = 0; i < (width * height) / 900; i++) {
    const x = r() * width
    const y = r() * height
    const a = r() * Math.PI
    const l = 3 + r() * 7
    g.globalAlpha = 0.1 + r() * 0.25
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * 3, x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  g.globalAlpha = 1
  g.save()
  g.scale(1 / dpr, 1 / dpr)
  g.fillStyle = g.createPattern(grainTile(), 'repeat')!
  g.fillRect(0, 0, width * dpr, height * dpr)
  g.restore()

  // Folded once, across the middle: one side catches the light, the other falls away.
  const cy = height * 0.515
  const above = g.createLinearGradient(0, cy - 46, 0, cy)
  above.addColorStop(0, 'transparent')
  above.addColorStop(1, look.shade)
  g.globalAlpha = 0.26
  g.fillStyle = above
  g.fillRect(0, cy - 46, width, 46)
  const below = g.createLinearGradient(0, cy, 0, cy + 34)
  below.addColorStop(0, 'rgb(255 255 255 / .8)')
  below.addColorStop(1, 'rgb(255 255 255 / 0)')
  g.fillStyle = below
  g.fillRect(0, cy, width, 34)
  g.globalAlpha = 0.7
  g.strokeStyle = look.shade
  g.lineWidth = 0.8
  g.beginPath()
  g.moveTo(0, cy)
  for (let x = 0; x <= width; x += 14) g.lineTo(x, cy + (r() - 0.5) * 0.9)
  g.stroke()

  // Light from the top left.
  const light = g.createLinearGradient(0, 0, width, height)
  light.addColorStop(0, 'rgb(255 255 255 / .35)')
  light.addColorStop(0.45, 'rgb(255 255 255 / 0)')
  light.addColorStop(1, look.shade)
  g.globalAlpha = 0.42
  g.fillStyle = light
  g.fillRect(0, 0, width, height)

  // The tear: raw white fibres with a thin shadow under them.
  g.globalAlpha = 0.5
  g.strokeStyle = look.shade
  g.lineWidth = 4
  g.stroke(tear)
  g.globalAlpha = 1
  g.strokeStyle = look.fibre
  g.lineWidth = 2
  g.stroke(tear)
  g.restore()
}
