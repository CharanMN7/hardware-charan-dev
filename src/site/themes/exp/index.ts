import { expIcon, expShadow } from '@os/themes/exp/icon-kit'
import css from './site.css?inline'

/**
 * hardware.charan.dev's own icons in exp: the Parts Cabinet, a steel cabinet of three labelled drawers; and
 * Projects (the shared name, redrawn for hardware builds), a green circuit board with a chip and gold pads.
 */
const drawer = (y: number, tag: string) =>
  `<rect x="10.5" y="${y}" width="26" height="9.5" rx=".8" fill="url(#eg-silver)" stroke="#4E6488" stroke-width=".8"/>` +
  `<path d="M11.4 ${y + 1}h24.2" stroke="#fff" stroke-width=".7" opacity=".8"/>` +
  `<rect x="12.6" y="${y + 2.4}" width="4.6" height="3.2" fill="#fff" stroke="#8C95A3" stroke-width=".5"/>` +
  `<rect x="20" y="${y + 3.6}" width="8" height="2.6" rx="1.3" fill="#3C4E6E" stroke="#26344F" stroke-width=".5"/>` +
  `<circle cx="33.4" cy="${y + 4.75}" r="1.2" fill="${tag}" stroke="#000" stroke-opacity=".35" stroke-width=".4"/>`

const pcb = (prefix: string, light: string, dark: string, edge: string) =>
  `<defs><linearGradient id="${prefix}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>` +
  `<rect x="5" y="9" width="38" height="30" rx="2.5" fill="url(#${prefix})" stroke="${edge}" stroke-width=".9"/>` +
  '<path d="M6.2 10.4h35.6" stroke="#d4f7df" stroke-width=".7" opacity=".7"/>' +
  [12.5, 35.5].flatMap((y) => [8.5, 39.5].map((x) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#eef2f5" stroke="${edge}" stroke-width=".6"/>`)).join('') +
  '<path d="M11 18h7M9 24h9M11 30h7M30 18h7M30 24h9M30 30h7" stroke="#d9ad3c" stroke-width="1.2"/>' +
  [[10.5, 18], [8.5, 24], [10.5, 30], [37.5, 18], [39.5, 24], [37.5, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#f4d374" stroke="#8a6512" stroke-width=".5"/>`).join('') +
  '<rect x="18" y="14.5" width="12" height="19" rx="1" fill="#2a2d33" stroke="#0b0c0e" stroke-width=".7"/>' +
  '<path d="M18.8 15.4h10.4" stroke="#7a808a" stroke-width=".6"/><circle cx="20.7" cy="17.4" r=".9" fill="#5b616b"/>'

export default {
  css,
  icons: {
    parts: expIcon(
      expShadow('<path d="M7.5 5h32v38.5h-32z"/>') +
        '<rect x="7.5" y="5" width="32" height="38.5" rx="1.6" fill="url(#eg-steel)" stroke="#2F4A73" stroke-width=".9"/>' +
        '<path d="M8.6 6.2h29.8" stroke="#F2F7FF" stroke-width=".8" opacity=".8"/>' +
        drawer(8.5, '#E8432A') + drawer(20.5, '#31A431') + drawer(32.5, '#2F6CD6'),
    ),
    projects: expIcon(expShadow('<rect x="5" y="9" width="38" height="30" rx="2.5"/>') + pcb('hw-projects-exp', '#45c470', '#1b7a3d', '#12572b')),
  },
}
