import { os7Hot, os7Icon, os7Shadow } from '@os/themes/os7/icon-kit'

/**
 * hardware.charan.dev's own icons in OS 7: the Parts Cabinet, a brushed-metal cabinet of three drawers; and
 * Projects (the shared name, redrawn for hardware builds), a glossy green circuit board with a chip.
 */
const drawer = (y: number, tag: string) =>
  `<rect x="10.5" y="${y}" width="27" height="10" rx="1.2" fill="url(#o7setmt)" stroke="#5e6a76" stroke-width=".7"/>` +
  `<path d="M11 ${y + 0.6}h26v3.6c-9 1.2-17 1.2-26 0z" fill="url(#o7webgl)" opacity=".7"/>` +
  `<rect x="12.6" y="${y + 2.2}" width="4.6" height="3.2" rx=".4" fill="#fff" stroke="#8a949f" stroke-width=".4"/>` +
  `<rect x="19.5" y="${y + 3.8}" width="9" height="2.6" rx="1.3" fill="url(#o7vcap)" stroke="#0b0f13" stroke-width=".4"/>` +
  `<circle cx="34.4" cy="${y + 5}" r="1.3" fill="${tag}"/>`

os7Hot({ parts: '#9fb2c6', projects: '#47c777' })

export default {
  icons: {
    parts: os7Icon(
      os7Shadow(24, 44.4, 18) +
        '<rect x="7.5" y="5.5" width="33" height="37.5" rx="2" fill="url(#o7setm2)" stroke="#4a5562" stroke-width=".8"/>' +
        '<path d="M8.6 6.8h30.8" stroke="#fff" stroke-opacity=".6" stroke-width=".7"/>' +
        drawer(8.5, '#e8574a') + drawer(20.5, '#7fe35b') + drawer(32.5, '#3c8ae4'),
    ),
    projects: os7Icon(
      os7Shadow(24, 42.6, 19) +
        '<defs><linearGradient id="hw-projects-o7pcb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fdc96"/><stop offset=".45" stop-color="#2f9e59"/><stop offset="1" stop-color="#1a6b3a"/></linearGradient>' +
        '<linearGradient id="hw-projects-o7chip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#555b65"/><stop offset=".5" stop-color="#2a2e34"/><stop offset="1" stop-color="#121418"/></linearGradient></defs>' +
        '<rect x="5" y="9" width="38" height="30" rx="3" fill="url(#hw-projects-o7pcb)" stroke="#145a30" stroke-width=".8"/>' +
        '<path d="M6 10.5h36v6c-12 2-24 2-36 0z" fill="#fff" opacity=".16"/>' +
        [12.5, 35.5].map((y) => [8.5, 39.5].map((x) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#e8edf1" stroke="#145a30" stroke-width=".5"/>`).join('')).join('') +
        '<path d="M11 18h7M9 24h9M11 30h7M30 18h7M30 24h9M30 30h7" stroke="#e0b445" stroke-width="1.2"/>' +
        [[10.5, 18], [8.5, 24], [10.5, 30], [37.5, 18], [39.5, 24], [37.5, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#f7d77c" stroke="#8a6512" stroke-width=".45"/>`).join('') +
        '<rect x="18" y="14.5" width="12" height="19" rx="1.2" fill="url(#hw-projects-o7chip)" stroke="#0b0c0e" stroke-width=".6"/>' +
        '<path d="M18.9 15.4h10.2" stroke="#9aa1ab" stroke-width=".5"/><circle cx="20.7" cy="17.4" r=".9" fill="#6a717c"/>',
    ),
  },
}
