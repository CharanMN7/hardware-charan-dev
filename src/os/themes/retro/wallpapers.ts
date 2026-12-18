import type { Wallpaper } from '@os/core/types'

/**
 * Desktop patterns: our own 8x8 1-bit bitmaps (docs/research/retro.md 5.1), hex rows top to bottom,
 * MSB = leftmost pixel. Each becomes a tiny SVG tile drawn at one device-snapped pixel per dot
 * (--retro-wp-px: the shell sets round(dpr)/dpr on fractional screens; phones use 2x). Patterns
 * paint once and cost nothing, so lite mode keeps them.
 */
function tile(hex: string): string {
  let d = ''
  hex.split(' ').forEach((h, y) => {
    const bits = parseInt(h, 16)
    for (let x = 0; x < 8; x++) {
      if (!(bits & (0x80 >> x))) continue
      const s = x
      while (x < 8 && bits & (0x80 >> x)) x++
      d += `M${s} ${y}h${x - s}v1H${s}z`
    }
  })
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8' shape-rendering='crispEdges'><path d='${d}'/></svg>`
  return `#fff url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E')}") 0 0 / calc(8 * var(--retro-wp-px, 1px)) calc(8 * var(--retro-wp-px, 1px))`
}

const pattern = (id: string, name: string, hex: string): Wallpaper => {
  const css = hex === '00 00 00 00 00 00 00 00' ? '#fff' : tile(hex)
  return { id, name, css, lite: css }
}

export const wallpapers: Wallpaper[] = [
  pattern('gray50', 'Gray', 'AA 55 AA 55 AA 55 AA 55'),
  pattern('gray25', 'Light', '88 22 88 22 88 22 88 22'),
  pattern('gray75', 'Dark', '77 DD 77 DD 77 DD 77 DD'),
  pattern('diag', 'Diagonal', '11 22 44 88 11 22 44 88'),
  pattern('grid', 'Graph paper', 'FF 80 80 80 80 80 80 80'),
  pattern('tiles', 'Big checks', 'F0 F0 F0 F0 0F 0F 0F 0F'),
  pattern('brick', 'Brick', 'FF 80 80 80 FF 08 08 08'),
  pattern('chevron', 'Chevron', '81 42 24 18 81 42 24 18'),
  pattern('confetti', 'Confetti', '80 04 20 01 40 08 02 10'),
  pattern('white', 'Plain', '00 00 00 00 00 00 00 00'),
]
