# Icons: the shared vocabulary and each theme's kit

Every theme draws the same set of icon names, `BaseIconName` in
`src/os/core/types.ts`. That covers the 25 system names (computer, folder,
document, trash, settings, notes, terminal, web, gallery, app and the rest)
and the six names shared by every site's apps: **blog, resources, courses,
link, checklist, projects**. A theme's `icons` map is keyed by
`BaseIconName`, so a theme that misses a name fails typecheck. retro is the
exception: its drawings live in icons.txt, and a missing drawing falls back
to `app`.

An app only one site has gets a **site icon name**. The site declares the
name with declaration merging in `src/site/icons.ts`:

```ts
declare module '@os/core/types' { interface SiteIcons { parts: true } }
```

It then draws the icon once per theme in that theme's
`src/site/themes/<theme>/index.ts`, using the theme's kit below:

```ts
export default { icons: { parts: <IconComponent> } }
```

A theme without the drawing shows its `app` icon.

Each theme has a kit in `src/os/themes/<theme>/icon-kit.tsx`. The theme builds
its own icons with it, so what a site gets is exactly what the theme uses.
Import it as `@os/themes/<theme>/icon-kit`. (os7 already had a `kit.ts` for
its lazy shell parts, so every theme's icon API is called `icon-kit`.)

Site theme files in this doc are `.ts` and build SVG elements with React's
`createElement` where they need them (only Glass art does).

---

## retro: colour pixel art in the Mac OS 9 manner

```ts
retroIcon({ x32: string, x16?: string }): IconComponent
PALETTE: Record<string, string>          // one character per colour
```

- **Notation:** the same as `icons.txt`, one character per pixel and one line per row, from
  `PALETTE` (the Mac 8-bit system palette):
  - `.` transparent, `~` a soft shadow (black at 30%)
  - `k` black, `K` #222, `=` #444, then the grey ramp `0` #555, `9` #666, `8` #777, `7` #888,
    `6` #999, `5` #AAA, `4` #BBB, `3` #CCC, `2` #DDD, `1` #EEE, `w` white
  - lavender (folders): `L` #CCF, `l` #99F, `m` #66C, `M` #339, `N` #006
  - blues `q` #CFF, `b` #9CF, `c` #39F, `B` #06C, `D` #039; teals `t` #6CC, `T` #399, `u` #066
  - greens `h` #CFC, `g` #6C6, `G` #393, `H` #060; yellows `y` #FFC, `Y` #FF6, `j` #FC3, `J` #C90
  - `o` #FC9 (skin), `O` #F93, `e` #C60; browns `x` #C96, `X` #963, `z` #630
  - reds `p` #FCC, `r` #F66, `R` #C00, `s` #900; purples `v` #C9F, `V` #96C, `i` #639
- **Sizes:** draw both a 32 × 32 and a hand-drawn 16 × 16 (menus, lists, the Control Strip, the
  Application menu). Sizes snap to whole multiples of the grid, so pixels never smear.
- **Manner:**
  - a 1-px black outline round each part;
  - light from the top left: a lighter line on the inner top/left edge, a darker one on the inner
    bottom/right edge (the theme's `tools/draw-icons.py` does this with `shape(mask, face, hi, lo)`);
  - a `~` shadow one pixel right and down on objects that stand up (pages, boxes, cabinets);
  - few colours per object, white paper with a dog-ear for documents, lavender for folders.
- **States:** the kit draws a silhouette path on top (`.retro-o`); the theme fills it to darken a
  selected icon (50% black) or to dot an open one. Nothing to do in the drawing.

```ts
import { retroIcon } from '@os/themes/retro/icon-kit'
export default { icons: { parts: retroIcon({ x32: `
................................
..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..
..kwwwwwwwwwwwwwwwwwwwwwwwwwwk..
…32 rows…`, x16: `…16 rows…` }) } }
```

Also exported: `Bitmap`, `bitmapIcon(name)` and `registerBitmaps(src)`
(icons.txt-format text). `#` and `+` still mean black and white, so an old 1-bit drawing renders
(without its grey patterns); redraw it in colour.

## exp: 48-grid SVG in the 2001 manner

```ts
expIcon(art: string): IconComponent
expShadow(shape: string): string        // the two-step drop shadow (class "s")
ART: Record<string, string>              // the theme's drawings, to compose with
```

- **Grid:** 48 × 48. The icon is used at 16, 20, 24, 32, 48 and 60 px.
- **Light and outline:** light from the upper left. Outlines are about .9 wide, in a darker
  shade of the object's hue.
- **Shadow:** a two-step drop shadow down and right, drawn with `expShadow(shape)`. It is hidden
  at 20 px and below, where outlines stay about 1 device px.
- **Gradients:** rich gradients from `<ExpDefs/>`, for example `url(#eg-paper)`,
  `#eg-silver`, `#eg-steel`, `#eg-screen`, `#eg-yel-front`, `#eg-wood`,
  `#eg-red-disc`, `#eg-green-disc`, `#eg-teal`, `#eg-orange`. The full list is DEFS in
  `themes/exp/art.ts`. Plain hex fills are fine for details.
- **No filters.**

```ts
import { expIcon, expShadow } from '@os/themes/exp/icon-kit'
export default { icons: { parts: expIcon(
  expShadow('<path d="M7.5 5h32v38.5h-32z"/>') +
  '<rect x="7.5" y="5" width="32" height="38.5" rx="1.6" fill="url(#eg-steel)" stroke="#2F4A73" stroke-width=".9"/>' /* … */
) } }
```

## os7: 48-grid SVG in the 2009 glass-desktop manner

```ts
os7Icon(art: string): IconComponent
os7Shadow(cx, cy, rx, ry = 2.4): string  // soft ground shadow (class "s")
os7Hot(colours: Record<string, string>)  // taskbar colour hot-track per icon name
ART: Record<string, string>
```

- **Drawing:** a 3D object seen from a low bird's-eye view, with light from the upper left.
- **Gradients:** three or more stops, from `url(#o7…)` in `<Os7Defs/>` (DEFS and VOCAB_DEFS in
  `themes/os7/art.ts`):
  - metal: `#o7setmt`, `#o7setm2`, `#o7vmetal`
  - paper: `#o7docpp`
  - gloss: `#o7webgl`
  - card box: `#o7vboxt`, `#o7vboxl`, `#o7vboxr`
  - book: `#o7vbook`
  - gold: `#o7vgold`

  A site may add its own `<linearGradient>` inside its art, with ids prefixed by the site
  and icon name.
- **Outline:** about .7–.9 wide, in a darker shade of the fill.
- **Shadow:** a soft ground shadow drawn with `os7Shadow`. It is dropped at 24 px and below.
- **Hot-track colour:** call `os7Hot({ name: '#…' })` in the site file for the taskbar's
  colour hot-track. The default is `#8ecbff`.

```ts
import { os7Hot, os7Icon, os7Shadow } from '@os/themes/os7/icon-kit'
os7Hot({ parts: '#9fb2c6' })
export default { icons: { parts: os7Icon(os7Shadow(24, 44.4, 18) + '<rect … fill="url(#o7setm2)" …/>') } }
```

## newos: lucide-manner glyph on a tile

```ts
newosIcon({ glyph, light, dark?, ink?, bare? }): IconComponent
newosObject({ art: (id) => ReactNode, small: string, objClass? }): IconComponent
Glyph, grad(id, a, b, c?), shadow(d), HAIR, paperTile(id, body)
```

- **Glyph:** a 24 grid, stroke 2, round caps and joins, original drawings. At 20 px and below
  every icon is just its glyph in currentColor.
- **Paper tile** (white in light, zinc in dark): the glyph takes `light` in the light scheme and
  `dark` in the dark one. Use a 600/400-ish pair.
- **Ink tile** (`ink: true`, zinc-800 in both schemes): the glyph takes `light`. Use a 400.
- **Object icons** (folders, pages, the bin): flat zinc fills, `HAIR` edges and a 1.5-px
  `shadow`.

```ts
import { newosIcon } from '@os/themes/newos/icon-kit'
export default { icons: { parts: newosIcon({ glyph: 'M4.5 3h15A1.5 1.5 0 0 1 21 4.5v15…', light: '#475569', dark: '#94a3b8' }) } }
```

## glass: squircle tile with layered art, plus a line glyph

```ts
glassIcon({ b1, b2, hue, art: (id) => ReactNode, small: GlyphSpec }): IconComponent
glassObject({ art: (id) => ReactNode, small: GlyphSpec }): IconComponent
appIcon({ from, to, glyph, hue?, small? }): IconComponent   // quick form: a white line glyph on a tile
Glyph, tile, P, S, M, Pk, Sk, Mk, v, stop, W, W55
```

- **Tile:** body 52/64, radius 12, a two-stop gradient (`b1` top, `b2` bottom), the specular rim
  and the darker edge come from the kit. Keep the art inside 14..50.
- **Paint the art with the colour hooks** so the Icon & widget styles (Dark, Clear, Tinted)
  recolour it:
  - `P`, `S`, `M` fill a primary, secondary or multicolour shape;
  - `Pk`, `Sk`, `Mk` stroke one.

  `hue` is the glyph colour in the Dark style.
- **Small glyph** (`small`, below 20 px): a 16 grid with `{ d, f? }`. `d` is stroked at 1.4 and
  `f` is filled.

```ts
import { createElement as h } from 'react'
import { glassIcon, M, P, S, W } from '@os/themes/glass/icon-kit'
export default { icons: { parts: glassIcon({
  b1: '#8d97a8', b2: '#4a5262', hue: '#a8b3c6',
  small: { d: 'M3 1.8h10…' },
  art: () => h('g', null, h('rect', { x: 14, y: 12.5, width: 36, height: 39, rx: 4, style: S('rgb(255 255 255 / .22)') }) /* … */),
}) } }
```

## tron: lit line drawing in the chamfered frame

```ts
tronIcon(d: string): IconComponent
```

- **Drawing:** one line drawing on a 64 grid (path data, subpaths joined by spaces), stroked
  in currentColor, which is the grid colour; theme.css adds the glow.
- **Manner:**
  - straight runs and 45° bevels, few curves;
  - keep 6 px clear of the edge;
  - no fills.
- **Frame:** from 28 px the drawing sits in the chamfered frame. Smaller, it is the bare
  drawing at a heavier stroke.

```ts
import { tronIcon } from '@os/themes/tron/icon-kit'
export default { icons: { parts: tronIcon('M8 8h48v48H8z M8 24h48 M8 40h48 M32 8v48 …') } }
```

---

## Adding a theme

A new theme draws every `BaseIconName` (its icons map is keyed by it). It
ships an `icon-kit` with the same promise: the theme's own icons go through
it. Each site then draws its own icon names for the theme in
`src/site/themes/<theme>/index.ts`. Until a site does, those icons show the
theme's `app` icon.
