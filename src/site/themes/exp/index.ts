import { expIcon, expShadow } from '@os/themes/exp/icon-kit'
import css from './site.css?inline'

/** hardware.charan.dev's own icons in exp: the Parts Cabinet, a steel cabinet of three labelled drawers. */
const drawer = (y: number, tag: string) =>
  `<rect x="10.5" y="${y}" width="26" height="9.5" rx=".8" fill="url(#eg-silver)" stroke="#4E6488" stroke-width=".8"/>` +
  `<path d="M11.4 ${y + 1}h24.2" stroke="#fff" stroke-width=".7" opacity=".8"/>` +
  `<rect x="12.6" y="${y + 2.4}" width="4.6" height="3.2" fill="#fff" stroke="#8C95A3" stroke-width=".5"/>` +
  `<rect x="20" y="${y + 3.6}" width="8" height="2.6" rx="1.3" fill="#3C4E6E" stroke="#26344F" stroke-width=".5"/>` +
  `<circle cx="33.4" cy="${y + 4.75}" r="1.2" fill="${tag}" stroke="#000" stroke-opacity=".35" stroke-width=".4"/>`

export default {
  css,
  icons: {
    parts: expIcon(
      expShadow('<path d="M7.5 5h32v38.5h-32z"/>') +
        '<rect x="7.5" y="5" width="32" height="38.5" rx="1.6" fill="url(#eg-steel)" stroke="#2F4A73" stroke-width=".9"/>' +
        '<path d="M8.6 6.2h29.8" stroke="#F2F7FF" stroke-width=".8" opacity=".8"/>' +
        drawer(8.5, '#E8432A') + drawer(20.5, '#31A431') + drawer(32.5, '#2F6CD6'),
    ),
  },
}
