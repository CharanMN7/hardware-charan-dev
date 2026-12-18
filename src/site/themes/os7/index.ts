import { os7Hot, os7Icon, os7Shadow } from '@os/themes/os7/icon-kit'

/** hardware.charan.dev's own icons in OS 7: the Parts Cabinet, a brushed-metal cabinet of three drawers. */
const drawer = (y: number, tag: string) =>
  `<rect x="10.5" y="${y}" width="27" height="10" rx="1.2" fill="url(#o7setmt)" stroke="#5e6a76" stroke-width=".7"/>` +
  `<path d="M11 ${y + 0.6}h26v3.6c-9 1.2-17 1.2-26 0z" fill="url(#o7webgl)" opacity=".7"/>` +
  `<rect x="12.6" y="${y + 2.2}" width="4.6" height="3.2" rx=".4" fill="#fff" stroke="#8a949f" stroke-width=".4"/>` +
  `<rect x="19.5" y="${y + 3.8}" width="9" height="2.6" rx="1.3" fill="url(#o7vcap)" stroke="#0b0f13" stroke-width=".4"/>` +
  `<circle cx="34.4" cy="${y + 5}" r="1.3" fill="${tag}"/>`

os7Hot({ parts: '#9fb2c6' })

export default {
  icons: {
    parts: os7Icon(
      os7Shadow(24, 44.4, 18) +
        '<rect x="7.5" y="5.5" width="33" height="37.5" rx="2" fill="url(#o7setm2)" stroke="#4a5562" stroke-width=".8"/>' +
        '<path d="M8.6 6.8h30.8" stroke="#fff" stroke-opacity=".6" stroke-width=".7"/>' +
        drawer(8.5, '#e8574a') + drawer(20.5, '#7fe35b') + drawer(32.5, '#3c8ae4'),
    ),
  },
}
