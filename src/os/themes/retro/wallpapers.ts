import type { Wallpaper } from '@os/core/types'

/**
 * Desktop pictures and patterns (docs/research/retro.md 5.12), all our own artwork.
 *
 * The default picture is in the spirit of the Mac OS 8.5-9 desktop pictures: a deep blue-violet field
 * with soft, abstract light (two glows and a few blurred ribbons), drawn as a small SVG the browser
 * paints once per screen size. The patterns are tiny colour tiles, like the ones the Appearance
 * control panel offered, one pixel per CSS pixel. Patterns paint once and cost nothing, so lite mode
 * keeps them; the picture gives way to its flat colour in lite mode.
 */

const url = (svg: string) => `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23').replace(/\n\s*/g, '')}")`

const NIGHTFALL = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 1000' preserveAspectRatio='xMidYMid slice'>
  <defs>
    <linearGradient id='b' x2='0' y2='1'><stop offset='0' stop-color='#26237e'/><stop offset='.5' stop-color='#3a32a4'/><stop offset='1' stop-color='#17134f'/></linearGradient>
    <radialGradient id='g' cx='.28' cy='.24' r='.6'><stop offset='0' stop-color='#d4d0ff' stop-opacity='.5'/><stop offset='.4' stop-color='#9a90ff' stop-opacity='.18'/><stop offset='1' stop-color='#5a4fd6' stop-opacity='0'/></radialGradient>
    <radialGradient id='h' cx='.82' cy='.86' r='.55'><stop offset='0' stop-color='#7a5cff' stop-opacity='.42'/><stop offset='1' stop-color='#7a5cff' stop-opacity='0'/></radialGradient>
    <filter id='f' x='-20%' y='-40%' width='140%' height='180%'><feGaussianBlur stdDeviation='26'/></filter>
  </defs>
  <rect width='1600' height='1000' fill='url(#b)'/>
  <rect width='1600' height='1000' fill='url(#g)'/>
  <rect width='1600' height='1000' fill='url(#h)'/>
  <g fill='none' filter='url(#f)' stroke-linecap='round'>
    <path d='M-120 760C260 520 820 470 1720 640' stroke='#b6adff' stroke-opacity='.22' stroke-width='120'/>
    <path d='M-120 800C300 590 860 560 1720 700' stroke='#e2deff' stroke-opacity='.28' stroke-width='22'/>
    <path d='M-80 250C380 90 1040 140 1700 30' stroke='#8f84ff' stroke-opacity='.18' stroke-width='180'/>
    <path d='M420 1060C700 820 1080 760 1700 860' stroke='#c9c2ff' stroke-opacity='.16' stroke-width='60'/>
  </g>
</svg>`

/** A pattern tile from rows of palette letters (one character per pixel). */
function tile(rows: string[], pal: Record<string, string>): string {
  let paths = ''
  for (const [ch, fill] of Object.entries(pal)) {
    let d = ''
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; ) {
        if (row[x] !== ch) {
          x++
          continue
        }
        const s = x
        while (x < row.length && row[x] === ch) x++
        d += `M${s} ${y}h${x - s}v1H${s}z`
      }
    })
    if (d) paths += `<path fill='${fill}' d='${d}'/>`
  }
  return url(`<svg xmlns='http://www.w3.org/2000/svg' width='${rows[0].length}' height='${rows.length}' shape-rendering='crispEdges'>${paths}</svg>`)
}

const pattern = (id: string, name: string, rows: string[], pal: Record<string, string>): Wallpaper => {
  const base = pal.a
  return { id, name, css: `${base} ${tile(rows, pal)} 0 0 / ${rows[0].length}px ${rows.length}px`, lite: `${base} ${tile(rows, pal)} 0 0 / ${rows[0].length}px ${rows.length}px` }
}

export const wallpapers: Wallpaper[] = [
  { id: 'nightfall', name: 'Nightfall', css: `#2d2890 ${url(NIGHTFALL)} center / cover no-repeat`, lite: '#2d2890' },
  pattern('weave', 'Platinum Weave', ['abaa', 'aaab', 'acaa', 'aaac'].map(r => r), { a: '#cccccc', b: '#bbbbbb', c: '#dddddd' }),
  pattern('iris', 'Iris Dither', ['abab', 'baaa', 'abab', 'aaba'], { a: '#6666cc', b: '#5555bb' }),
  pattern('pinstripe', 'Teal Pinstripe', ['aaab', 'aaab'], { a: '#339999', b: '#2b8a8a' }),
  pattern('bricks', 'Clay Bricks', [
    'bbbbbbbbbbbbbbbb',
    'aaaaaaacaaaaaaab',
    'aaaaaaacaaaaaaab',
    'ccccccccccccccbb',
    'bbbbbbbbbbbbbbbb',
    'aaabaaaaaaacaaaa',
    'aaabaaaaaaacaaaa',
    'cccbcccccccccccc',
  ], { a: '#cc9966', b: '#e0b080', c: '#996633' }),
  pattern('confetti', 'Confetti', [
    'aaaaaaaaaaaa',
    'aabaaaaaaaaa',
    'aaaaaaaacaaa',
    'aaaaaaaaaaaa',
    'aaaaadaaaaaa',
    'aaaaaaaaaaab',
    'aaaaaaaaaaaa',
    'acaaaaaaaaaa',
    'aaaaaaaabaaa',
    'aaaaaaaaaaaa',
    'aaadaaaaaaaa',
    'aaaaaaaaaaaa',
  ], { a: '#9999cc', b: '#ffcc66', c: '#ccccff', d: '#66cccc' }),
  pattern('violet', 'Violet', ['a'], { a: '#6666cc' }),
  pattern('ocean', 'Ocean', ['a'], { a: '#336699' }),
  pattern('grey', 'Grey', ['a'], { a: '#999999' }),
]
