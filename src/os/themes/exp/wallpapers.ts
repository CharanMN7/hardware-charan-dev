import type { Wallpaper } from '@os/core/types'

/**
 * Wallpapers. "Meadow" is our own procedural landscape (docs/research/exp.md §5.2):
 * crest right of centre, a darker shoulder front-left, long stratus streaks, a
 * cool sky, light from the upper left. A ~2 KB SVG the browser rasterises once;
 * no photo, no filters. "Dusk" is the same hill at sunset; "Blue" the plain
 * desktop colour. Every wallpaper has a flat `lite` colour.
 */
type Stops = [offset: number, colour: string][]
const stops = (s: Stops) => s.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')

function landscape(sky: Stops, cloud: string, band: [string, string], hill: Stops, front: [string, string], sun: string): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 1000' preserveAspectRatio='xMidYMid slice'><defs>` +
    `<linearGradient id='s' x1='0' y1='0' x2='0' y2='1'>${stops(sky)}</linearGradient>` +
    `<radialGradient id='c'><stop offset='0' stop-color='${cloud}' stop-opacity='.9'/><stop offset='.6' stop-color='${cloud}' stop-opacity='.42'/><stop offset='1' stop-color='${cloud}' stop-opacity='0'/></radialGradient>` +
    `<linearGradient id='b' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${band[0]}'/><stop offset='1' stop-color='${band[1]}'/></linearGradient>` +
    `<linearGradient id='h' x1='0' y1='0' x2='0' y2='1'>${stops(hill)}</linearGradient>` +
    `<linearGradient id='f' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${front[0]}'/><stop offset='1' stop-color='${front[1]}'/></linearGradient>` +
    `<radialGradient id='l' cx='.22' cy='.05' r='.8'><stop offset='0' stop-color='${sun}' stop-opacity='.5'/><stop offset='1' stop-color='${sun}' stop-opacity='0'/></radialGradient></defs>` +
    `<rect width='1600' height='1000' fill='url(#s)'/><g fill='url(#c)'>` +
    [[1180, 210, 300, 34], [1360, 262, 200, 24], [420, 150, 240, 22], [780, 330, 360, 30], [1460, 430, 240, 20], [240, 420, 200, 18], [560, 470, 260, 14]]
      .map(([cx, cy, rx, ry]) => `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}'/>`)
      .join('') +
    `</g><path d='M0 700C200 668 380 676 560 690S900 700 1040 676 1360 640 1600 660V1000H0Z' fill='url(#b)' opacity='.55'/>` +
    `<path d='M0 770C260 720 560 690 820 640S1300 590 1600 690V1000H0Z' fill='url(#h)'/>` +
    `<path d='M0 770C260 720 560 690 820 640S1300 590 1600 690V1000H0Z' fill='url(#l)'/>` +
    `<path d='M0 830C220 800 430 815 640 870S960 960 1060 1000H0Z' fill='url(#f)'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / cover no-repeat`
}

const meadow = landscape(
  [[0, '#0B4DB5'], [0.42, '#2F7BDB'], [0.66, '#86B9EE'], [0.76, '#CFE5FA']],
  '#fff',
  ['#6FB7D9', '#4E9A4A'],
  [[0, '#93D35C'], [0.35, '#5AAE33'], [1, '#25661A']],
  ['#5FB23A', '#1B5414'],
  '#EAF9C6',
)
const dusk = landscape(
  [[0, '#1A2A6C'], [0.38, '#5B4C8E'], [0.62, '#C9767A'], [0.74, '#F2A65A']],
  '#FFD9B8',
  ['#8B6FA0', '#3E5A3C'],
  [[0, '#7FA24A'], [0.35, '#4C7A2C'], [1, '#1C3A16']],
  ['#46772A', '#12300E'],
  '#FFC98A',
)

export const wallpapers: Wallpaper[] = [
  { id: 'meadow', name: 'Meadow', css: `${meadow}, #004E98`, lite: '#004E98' },
  { id: 'dusk', name: 'Dusk', css: `${dusk}, #1A2A6C`, lite: '#3A3A78' },
  { id: 'blue', name: 'Blue', css: '#004E98', lite: '#004E98' },
]
