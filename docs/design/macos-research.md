# macOS look spec: macOS 27 "Golden Gate" (with Tahoe deltas)

Research for the hardware.charan.dev web desktop (React + CSS). Written 12 Dec 2026.
Goal: a pixel-faithful *look* with original artwork. No Apple logos, icons,
wallpapers, sounds or SF fonts are shipped.

**Conventions**

- 1 macOS point = 1 CSS px at 1x. All sizes are px unless marked.
- **[link]** = the linked source states the value. **(m)** = measured by a third
  party (linked). **(est.)** = estimated from screenshots, from concentric-corner
  geometry, or carried over from macOS 15 measurements. Check every (est.) value
  against Apple's macOS 27 Figma UI kit (free from Apple Design Resources,
  updated 17 Sep 2026, [Apple design news](https://developer.apple.com/design/whats-new))
  before calling it final.
- "27" = macOS 27 Golden Gate, "26" = macOS 26 Tahoe, "≤15" = Sequoia and older.

---

## 0. Target, and what changed since Tahoe

### 0.1 The latest macOS is 27 "Golden Gate"

- Announced at WWDC on 8 Jun 2026 and released **14 Sep 2026**. 27.2 shipped on
  26 Oct and 27.2.1 on 9 Nov 2026 ([MacRumors roundup](https://www.macrumors.com/roundup/macos-27/)).
- It keeps Liquid Glass and refines it rather than replacing it
  ([9to5Mac, 9 Jun](https://9to5mac.com/2026/06/09/macos-27-golden-gate-includes-these-changes-that-tahoe-critics-will-appreciate/);
  [AppleInsider](https://appleinsider.com/articles/26/06/09/dont-get-excited-for-big-liquid-glass-changes-in-macos-27-because-they-arent-there)).
  Reviewers say it "still looks more like Tahoe than like any previous version"
  ([mjtsai roundup, 18 Sep](https://mjtsai.com/blog/2026/09/18/golden-gate-liquid-glass/)).
  So most Tahoe measurements still apply. Section 0.2 lists the deltas.
- Surprise: the touch-screen **MacBook Pro with a PROLED XDR display** (announced 28 Oct 2026) runs
  27.2 with touch input, and a Dynamic Island replaces the notch (it holds Spotlight,
  Live Activities and Siri). Menu items and traffic lights grow under a finger
  ([MacRumors, 29 Oct](https://www.macrumors.com/2026/10/29/macos-adapts-controls-touch-macbook-pro/)).
  The HIG added macOS touch guidance on 28 Oct 2026 ([HIG what's new](https://developer.apple.com/design/whats-new)).
  This is hardware-specific. Treat it as an optional "touch" mode, not the baseline.

### 0.2 Visual changes, Tahoe (26) → Golden Gate (27)

| Area | 26 Tahoe | 27 Golden Gate | Source |
|---|---|---|---|
| Glass setting | Appearance > Liquid Glass: **Clear / Tinted** toggle, added in 26.1, default Clear | **Slider** with 3 notches (clearest / medium / most opaque) and any value in between; **default medium**; also offered during setup | [MacRumors 26.1](https://www.macrumors.com/2025/11/03/apple-releases-macos-tahoe-26-1/), [9to5Mac 22 Sep](https://9to5mac.com/2026/09/22/macos-27-gives-you-more-control-over-liquid-glass/) |
| Glass material | very clear, strong lensing | opacity raised so it "diffuses complex content more effectively"; "darkened edge and brighter specular highlights"; "more uniform refraction and improved contrast" | [MacRumors roundup](https://www.macrumors.com/roundup/macos-27/), [9to5Mac 9 Jun](https://9to5mac.com/2026/06/09/macos-27-golden-gate-includes-these-changes-that-tahoe-critics-will-appreciate/) |
| Window corners | varied by window type: 26 with a toolbar, smaller for title-bar-only windows | **one radius for all windows**, "not as dramatically rounded": 20 (est.; one source says 16, see 3.1) | [WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/), [MacRumors thread](https://forums.macrumors.com/threads/want-the-bigger-window-corner-radius-back-come-inside.2484898/), [corners README](https://github.com/hinrichb/corners) |
| Sidebars | floating glass pane inset inside the window; gray monochrome icons | **edge-to-edge**; icons in colour again; selected row label goes **bold** | [MacStories overview](https://www.macstories.net/news/macos-27-golden-gate-the-macstories-overview/), [mjtsai 9 Jun](https://mjtsai.com/blog/2026/06/09/golden-gate-sidebars-and-toolbars/), [mjtsai 18 Sep](https://mjtsai.com/blog/2026/09/18/golden-gate-liquid-glass/) |
| Toolbars | glass capsules float over content; soft (blurred) scroll edge | "uniform toolbars"; a **continuous bar appears under the controls** once content scrolls beneath; clear dividers again; progressive blur removed from System Settings | [MacStories review p2](https://www.macstories.net/stories/macos-27-the-macstories-review/2/), [mjtsai 9 Jun](https://mjtsai.com/blog/2026/06/09/golden-gate-sidebars-and-toolbars/) |
| Menus | SF Symbol icon on almost every item | icons only on key actions ("sparingly and with purpose") | [HIG Menus](https://developer.apple.com/design/human-interface-guidelines/menus), [9to5Mac 14 Sep](https://9to5mac.com/2026/09/14/macos-27-golden-gate-now-available-here-is-everything-new/) |
| Traffic lights | flat discs (flat since Yosemite) | Liquid Glass look with a slight rim, "more detail", Aqua-like; "playful bouncing effect" on click (beta 6, 17 Aug) | [9to5Mac beta 6](https://9to5mac.com/?p=1064902), [iThinkDiff](https://www.ithinkdiff.com/?p=344709), [9to5Mac 14 Sep](https://9to5mac.com/2026/09/14/macos-27-golden-gate-now-available-here-is-everything-new/) |
| Active window | weak distinction | stronger shadow; "more prominent active window distinction" | [MacRumors roundup](https://www.macrumors.com/roundup/macos-27/) |
| App icons | layered glass | more glass layers, darker edges, brighter highlights; still squircle | [MacStories review p2](https://www.macstories.net/stories/macos-27-the-macstories-review/2/) |
| Spotlight | Tahoe Spotlight: 4 filter modes (⌘1–⌘4), actions, clipboard | **"Search or Ask"** bar (⌘Space) with Siri AI; expands into a movable, resizable chat | [mactlc](https://mactlc.com/post/notable-user-interface-ch), [MacStories overview](https://www.macstories.net/news/macos-27-golden-gate-the-macstories-overview/) |
| Menu bar | fully transparent (new in 26) | same; battery **percentage drawn inside** the glyph; Siri button gone; Ethernet glyph when wired | [9to5Mac 18 Aug](https://9to5mac.com/2026/08/18/macos-27-golden-gate-makes-one-design-decision-that-i-would-change-for-macbooks/), [MacStories review p2](https://www.macstories.net/stories/macos-27-the-macstories-review/2/) |
| Dock | Liquid Glass shelf | adds a **light gray dot** for apps running in the background | [MacRumors 50 features](https://macrumors.com/2026/09/17/new-features-changes-macos-27/) |
| Volume/brightness HUD | Liquid Glass slider | 27.2: **segmented** bar under the matching menu bar icon, one larger glyph on the left | [MacRumors 27.2](https://www.macrumors.com/2026/09/21/macos-27-2-slider-design/) |
| Accessibility | Reduce Transparency, Increase Contrast | adds **Show Borders** (outlines panels that blend into glass) | [MacRumors 50 features](https://macrumors.com/2026/09/17/new-features-changes-macos-27/) |
| HDR | — | system UI uses HDR for depth; light-mode lighting effects show only on HDR displays | [MacRumors roundup](https://www.macrumors.com/roundup/macos-27/), [mjtsai 18 Sep](https://mjtsai.com/blog/2026/09/18/golden-gate-liquid-glass/) |
| Wallpaper | Tahoe abstract + landscapes | abstract "curved shapes that form a stylized 27" (brown-and-gold) + Golden Gate Sunset/Night photos | [9to5Mac wallpapers](https://9to5mac.com/2026/06/08/download-the-official-macos-27-golden-gate-wallpapers-here/), [Macworld](https://www.macworld.com/article/3193145/macos-27-beta-3-showcases-apples-new-dream-setting.html) |

**The three biggest visual changes from Tahoe:** (1) the Liquid Glass slider
(default medium, more frosted than Tahoe's Clear); (2) window geometry: one
smaller corner radius for every window, plus edge-to-edge sidebars with colour
icons; (3) "un-flattening": glassy traffic lights with a rim, a darker glass
edge, brighter specular highlights and stronger active-window shadows.

### 0.3 Where Charan's `newos` theme differs (don't copy these blindly)

`newos` (`/Volumes/t7pro/projects/os/docs/research/newos.md`) is shadcn-looking on
purpose. For a faithful macOS look, change:

| newos choice | macOS 27 reality | Do instead |
|---|---|---|
| 28 px menu bar, 60 % white glass + hairline | 24 px [HIG](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar), **fully transparent**, no hairline | 24 px, transparent, text colour picked from wallpaper luminance (2.1) |
| No refraction; blur(24–40px) saturate(150%) vibrancy | Liquid Glass: lensing at the edges, specular rim, adaptive shadow; blur depends on the glass slider | Recipes in 1.3; optional SVG lensing in Chromium (1.5) |
| Window radius 14 px, title bar 40 px | 20 px (est.) all windows; title-bar-only ≈ 32 px, toolbar 52 px (est.) | 3.1 / 3.3 |
| Flat Tailwind traffic lights, 12 px, 20 px pitch, 14 px inset | 14 px (est.), 22 px pitch, 20 px inset in toolbar windows; glassy with rim in 27 | 3.2 |
| Graphite default accent, grey menu highlight | default accent is **Multicolor** (blue); menu highlight is the accent fill with white text | 7.4 |
| Menus 10 px radius, 26 px rows, no icons | 12 px radius, 24 px rows (m); icons on key actions only | 2.3 |
| Geist 13/18 | SF Pro 13/16; on the web use Inter with dynamic tracking (or `system-ui` on Apple devices) | 6 |
| Dock plate radius 18, 48 px tiles, 60 % glass | clear-leaning glass shelf (most slider-affected element), 48 px tiles (est.) | 4 |
| Spotlight = 640 px cmdk palette, 14 px radius | capsule bar; 27 "Search or Ask" expands into chat | 5.11 |
| Edge-to-edge sidebar with 1 px border | matches 27 (good); Tahoe would have been floating | keep, but use glass and colour icons |
| Controls = shadcn (32×18 switch, 8 px radius buttons) | macOS sizes: 24 px medium buttons (m), capsule large/XL, ~38×22 switch (est.) | 5 |

newos choices that hold up: 13 px body text, `tabular-nums` clock, transform-only
Dock magnification with a cos² falloff, painting window shadows once, and gating
hover styles behind `(hover: hover)`.

---

## 1. Materials and Liquid Glass

### 1.1 The model (what to imitate)

- Two layers: an opaque **content layer** and a floating **glass layer** for
  controls and navigation (toolbars, sidebars, menus, popovers, Dock). "Don't
  use Liquid Glass in the content layer"
  ([HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials)).
- **Regular glass** blurs and adjusts luminosity for legibility. Use it for alerts, sidebars,
  popovers and menus. **Clear glass** is highly translucent. Use it only over rich media, with
  a **35 % black dimming layer** when the content behind is bright
  ([HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials)).
- Behaviours ([WWDC25 "Meet Liquid Glass"](https://developer.apple.com/videos/play/wwdc2025/219/)):
  - **Lensing**, not scattering, defines the shape. Edges bend the background.
  - **Specular highlights** run around the silhouette and respond to geometry.
  - **Adaptive shadow**: more opaque over text, lighter over plain light backgrounds.
  - **Small elements** (toolbar buttons) flip light/dark with the background.
    **Large elements** (menus, sidebars) adapt but don't flip.
  - **Tint** maps to a range of tones based on the brightness behind the glass ("stained glass").
    Reserve it for primary actions.
  - Glass **materializes** by ramping lensing up, not by fading. Larger glass gets
    deeper shadows, stronger lensing and softer scattering.
  - An inactive window's glass "visually recedes".
- Accessibility overrides: Reduce Transparency makes the glass frostier, Increase Contrast
  gives black/white elements with a contrasting border, Reduce Motion
  disables elastic effects ([WWDC25-219](https://developer.apple.com/videos/play/wwdc2025/219/)).
  27 adds **Show Borders**.

### 1.2 One knob: the glass level (mirrors the 27 slider)

Expose `--glass` (0 = clearest, 0.5 = default, 1 = most tinted) and derive
everything from it. Apple publishes no numbers. The ramps below are **ours (est.)**,
tuned so 0.5 ≈ 27's default "medium" and 0 ≈ Tahoe "Clear".

| token | formula | at 0 (clear) | 0.5 (default) | 1 (tinted) |
|---|---|---|---|---|
| `--glass-a` (regular fill alpha) | `0.36 + 0.52 * g` | .36 | .62 | .88 |
| `--glass-blur` | `10px + 22px * g` | 10 | 21 | 32 |
| `--glass-clear-a` (clear fill alpha) | `0.04 + 0.40 * g` | .04 | .24 | .44 |
| `--glass-clear-blur` | `2px + 14px * g` | 2 | 9 | 16 |
| `--lens-scale` (SVG displacement) | `28 * (1 - 0.7 * g)` | 28 | 18 | 8 |

```css
:root {
  --glass: 0.5;
  --glass-a: calc(0.36 + 0.52 * var(--glass));
  --glass-blur: calc(10px + 22px * var(--glass));
  --glass-clear-a: calc(0.04 + 0.40 * var(--glass));
  --glass-clear-blur: calc(2px + 14px * var(--glass));
}
/* Reduce Transparency: near-opaque, no lensing */
:root[data-reduce-transparency] { --glass: 1; --glass-a: .96; --glass-clear-a: .9; }
```

### 1.3 Recipes

Colour tokens (light / dark). All (est.), derived from the pre-Tahoe vibrancy
values in the
[unofficial macOS 26 token sheet](https://juanlara-aidev.github.io/macos-26-design/bundle/showcase.html)
("thin 57 % / regular 67 % / thick 85 %, `saturate(180%) blur(20px)`") and adjusted
for 27's darker edge.

| token | light | dark |
|---|---|---|
| `--glass-rgb` (regular tint) | `250 250 252` | `36 36 40` |
| `--glass-rim-hi` | `rgb(255 255 255 / .85)` | `rgb(255 255 255 / .32)` |
| `--glass-rim-lo` | `rgb(255 255 255 / .18)` | `rgb(255 255 255 / .05)` |
| `--glass-edge` (27 "darkened edge", inner) | `rgb(0 0 0 / .06)` | `rgb(0 0 0 / .35)` |
| `--glass-hairline` (outer) | `rgb(0 0 0 / .10)` | `rgb(0 0 0 / .60)` |
| `--glass-shadow` | `0 8px 28px -6px rgb(0 0 0 / .20), 0 2px 6px rgb(0 0 0 / .06)` | `0 10px 32px -6px rgb(0 0 0 / .55), 0 2px 6px rgb(0 0 0 / .30)` |

**Recipe A: regular glass** (menus, popovers, Control Center, notifications,
Spotlight, sidebars, alerts):

```css
.glass {
  position: relative;
  isolation: isolate;
  background: rgb(var(--glass-rgb) / var(--glass-a));
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.8);
          backdrop-filter: blur(var(--glass-blur)) saturate(1.8);
  box-shadow:
    inset 0 0 0 0.5px var(--glass-edge),   /* darkened inner edge (27) */
    0 0 0 0.5px var(--glass-hairline),     /* outer hairline */
    var(--glass-shadow);
}
/* specular rim: a 1px gradient ring, brightest top-left and bottom-right */
.glass::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit;
  padding: 1px; pointer-events: none;
  background: linear-gradient(var(--spec-angle, 135deg),
    var(--glass-rim-hi), var(--glass-rim-lo) 28%, transparent 50%,
    var(--glass-rim-lo) 72%, var(--glass-rim-hi));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
/* soft top sheen, 1/3 height */
.glass::after {
  content: ""; position: absolute; inset: 0 0 auto 0; height: 33%;
  border-radius: inherit; pointer-events: none;
  background: linear-gradient(rgb(255 255 255 / .10), transparent);
}
:root[data-scheme="dark"] .glass::after { background: linear-gradient(rgb(255 255 255 / .04), transparent); }
```

**Recipe B: clear glass** (Dock shelf, glass buttons over the wallpaper or media,
volume HUD, floating toolbar capsules over photos):

```css
.glass-clear {
  position: relative; isolation: isolate;
  background: linear-gradient(180deg,
    rgb(255 255 255 / calc(var(--glass-clear-a) + .06)),
    rgb(255 255 255 / var(--glass-clear-a)));
  -webkit-backdrop-filter: blur(var(--glass-clear-blur)) saturate(1.6) brightness(1.04);
          backdrop-filter: blur(var(--glass-clear-blur)) saturate(1.6) brightness(1.04);
  box-shadow:
    inset 0 0 0 0.5px rgb(255 255 255 / .38),
    0 0 0 0.5px rgb(0 0 0 / .08),
    0 6px 20px -4px rgb(0 0 0 / .16);
}
:root[data-scheme="dark"] .glass-clear {
  background: linear-gradient(180deg,
    rgb(255 255 255 / calc(var(--glass-clear-a) * .5 + .04)),
    rgb(255 255 255 / calc(var(--glass-clear-a) * .5)));
  backdrop-filter: blur(var(--glass-clear-blur)) saturate(1.5) brightness(.92);
}
.glass-clear::before { /* same specular ring as .glass::before */ }
/* HIG dimming layer when clear glass sits on bright content */
.glass-clear[data-dim]::after { content: ""; position: absolute; inset: 0;
  border-radius: inherit; background: rgb(0 0 0 / .35); z-index: -1; }
```

**Recipe C: window background** (content layer: opaque, never glass):

```css
.window {
  --wall-tint: color-mix(in oklab, var(--wallpaper-avg) 5%, transparent);
  background: var(--window-bg);              /* #ffffff / #1e1e1e (7.3) */
}
/* Appearance > "Tint window background with wallpaper color" (on by default, est.) */
:root[data-wallpaper-tint] .window .toolbar-bar,
:root[data-wallpaper-tint] .window .statusbar {
  background: linear-gradient(var(--wall-tint), var(--wall-tint)), var(--window-chrome);
}
```

**Sidebar glass (27, edge-to-edge):** Recipe A with `--glass-a` + .12 (sidebars
are "more opaque to preserve legibility",
[HIG Color](https://developer.apple.com/design/human-interface-guidelines/color)),
no outer hairline and no shadow. A 0.5–1 px separator on the inner edge uses
`--separator` (7.3).
Behind-window blending: make the window body transparent under the sidebar so
it samples the wallpaper and windows behind it. Caveat: `backdrop-filter`
samples only up to the nearest backdrop root, and any ancestor with
`opacity < 1`, `filter`, `mask`, `clip-path` or `will-change: opacity/filter`
creates one. While a window animates with opacity, its sidebar loses the
wallpaper. Animate `transform` only, or swap to a solid sidebar during the animation.

### 1.4 Specular highlight details

- The light comes from the top-left. Keep `--spec-angle: 135deg` on every surface so
  highlights agree (kube.io's demo uses −60°, [kube.io](https://kube.io/blog/liquid-glass-css-svg/)).
- Pointer-follow sheen (optional): on hover, set `--mx/--my` and add
  `radial-gradient(120px at var(--mx) var(--my), rgb(255 255 255 / .18), transparent)`
  to `::after`. That stands in for "illuminates from within as feedback" (WWDC25-219).
- HDR (27): on `@media (dynamic-range: high)`, raise `--glass-rim-hi` to
  `rgb(255 255 255 / 1)` and add a second ring at 0.5 px. CSS cannot exceed SDR white,
  so this is as far as we go.

### 1.5 Lensing / refraction (optional, Chromium only)

Use it only on a few small surfaces (Dock, traffic lights hover, switch knob while
dragging, slider knob, Control Center toggles).

- Technique ([kube.io](https://kube.io/blog/liquid-glass-css-svg/)): precompute a
  displacement map from a **convex squircle** profile `y = (1 − (1 − x)^4)^(1/4)`
  across the bezel. Assume refractive index **1.5** (air 1.0) and apply Snell's law. Encode the
  vectors as `R = 128 + 127·dx`, `G = 128 + 127·dy`, `B = 128`, normalised by
  `maxDisplacement`. Then:

```html
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="lens-dock" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage href="data:image/png;base64,…" x="0" y="0" width="680" height="64"
             preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="18"
                       xChannelSelector="R" yChannelSelector="G"/>
  </filter>
</svg>
```

```css
html[data-engine="chromium"] .dock-shelf {
  backdrop-filter: url(#lens-dock) blur(var(--glass-clear-blur)) saturate(1.6);
}
```

- Only Chromium honours `backdrop-filter: url(#…)`. Safari and Firefox keep Recipe B.
  `@supports` can't detect this reliably, so gate it on `navigator.userAgentData`
  brands. The filter region doesn't resize, so generate one map per shape size
  at build time (a Node script writes PNG data URLs). Bezel width 12–16 px (ours).
- Animate `scale` 0 → value to "materialize" glass (WWDC25-219). Skip lensing
  under Reduce Motion, Reduce Transparency and on low-power devices.
- Cheap fake for all browsers: a second `::before` ring 6–8 px wide, masked to the
  edges, with `backdrop-filter: blur(2px) saturate(2.2) brightness(1.12)`. It reads as
  a bright, slightly distorted lens edge without displacement.

### 1.6 Scroll edge effects

Two styles exist ([WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/)):
**soft** fades and blurs content under toolbars; **hard** uses "a more opaque
backing". In 27 the default reads as hard: a continuous bar appears under the
controls when content scrolls under them, and System Settings lost the progressive blur
([MacStories](https://www.macstories.net/stories/macos-27-the-macstories-review/2/),
[mjtsai](https://mjtsai.com/blog/2026/06/09/golden-gate-sidebars-and-toolbars/)).

```css
/* 27 hard edge: fades in over the first 12px of scroll */
.window { timeline-scope: --content; }
.content { scroll-timeline: --content block; }
.toolbar-bar {                      /* sits behind the toolbar capsules */
  position: absolute; inset: 0 0 auto 0; height: var(--toolbar-h);
  background: rgb(var(--window-bg-rgb) / .78);
  backdrop-filter: blur(20px) saturate(1.8);
  box-shadow: 0 0.5px 0 var(--separator);
  opacity: 0;
  animation: edge-in linear both; animation-timeline: --content; animation-range: 0 12px;
}
@keyframes edge-in { to { opacity: 1; } }
/* 26 soft edge: progressive blur strip */
.toolbar-soft { height: calc(var(--toolbar-h) + 16px);
  backdrop-filter: blur(8px);
  mask-image: linear-gradient(#000 45%, transparent); }
```

---

## 2. Menu bar and menus

### 2.1 Menu bar

| property | value | source |
|---|---|---|
| height | **24** (notched MacBooks: ≈ 37–38, est.) | [HIG Menu bar](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar) |
| background | **none**: "completely transparent" over the wallpaper (26 and 27). Option *System Settings > Menu Bar > Show menu bar background* draws a tinted bar using the wallpaper's main colour; Reduce Transparency makes it opaque | [Apple newsroom](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/), [MacRumors](https://www.macrumors.com/2025/06/23/macos-tahoe-beta-2-menu-bar-background/) |
| bottom hairline | none (est.) | |
| text colour | adapts to the wallpaper: white over dark, near-black over light (est.: `rgb(255 255 255 / .95)` + `text-shadow: 0 0 6px rgb(0 0 0 / .25)`; `rgb(0 0 0 / .85)`) | (est.) |
| type | 13 px; app name **bold** (Inter 700); other titles regular 400 | [HIG](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar) (bold app name), (est.) |
| title padding | 0 9 px; hit height 22 px, 1 px from the top | (est.) |
| leading mark | 16 px glyph in a 36 px slot (ours, original mark) | (est.) |
| open-title highlight | rounded rect, radius 6, 22 px tall; `rgb(255 255 255 / .22)` over dark, `rgb(0 0 0 / .10)` over light | (est.) |
| status items | 16 px glyphs, slot 28–32 px, ~4 px apart; same adaptive colour | (est.) |
| status order (right → left) | Clock · Control Center (two stacked toggles glyph) · Spotlight (hidden in 27 when Siri AI is on) · Wi-Fi/Ethernet · Battery · third-party | [borncity](https://borncity.com/news/macos-27-siri-ai-versteckt-die-klassische-spotlight-lupe/), (est.) |
| battery (27) | percentage drawn *inside* the battery glyph when enabled | [9to5Mac](https://9to5mac.com/2026/08/18/macos-27-golden-gate-makes-one-design-decision-that-i-would-change-for-macbooks/) |
| clock | default shows day + date when space allows + time: `Fri 12 Dec 10:41` (en-GB), `Fri Dec 12  10:41 AM` (en-US); `tabular-nums`; click opens Notification Center. Options (Control Center settings): show date (when space allows / always / never), show day of week, digital/analog, 24-hour, AM/PM, flash separators, seconds | (est.) |

Text colour: we ship the wallpapers, so store `menubar: "light" | "dark"` per
wallpaper (and per light/dark variant). For user images, sample the top 24 px
on a canvas and use white text when mean L\* < 60.

### 2.2 Menu bar behaviour

Menus open on press, and holding and releasing on an item selects it. Once one menu is open,
hovering other titles switches instantly with no animation. Clicking a title again closes the menu.
There is no hover state on closed titles.

### 2.3 Menus (menu bar, context, pop-up)

| property | 26 / 27 | ≤15 | source |
|---|---|---|---|
| corner radius | **12** | 6 | (m) [muri #76](https://github.com/MattJackson/muri/issues/76) |
| row height (13 px text) | **24** | 22 | (m) [muri #76](https://github.com/MattJackson/muri/issues/76); ≤15 (est.) |
| material | regular glass (Recipe A); large element, so it doesn't flip light/dark | [WWDC25-219](https://developer.apple.com/videos/play/wwdc2025/219/) |
| container padding | 5 px top/bottom, 5 px sides (est.) | |
| min width | 160–200 px; width = longest label + shortcut column (est.) | |
| label | 13 px regular, label colour; disabled = tertiary label | |
| text inset | 14 px from the menu edge without icons (constant used by muri); with a check/icon column, icon at 10 px, label at 32–34 px (est.) | |
| highlight | **accent fill** (`--accent`, 7.4), white label, glyphs and shortcuts; radius 8, inset 5 px from the menu edges (12 − 5 ≈ 7 → 8, est.) | (est.) |
| separator | 1 px line in `--separator` (7.3), margin 5 px 14 px (est.); some menus use a short gap instead | [HIG Menus](https://developer.apple.com/design/human-interface-guidelines/menus) |
| section header | 11 px semibold, secondary label, 20 px row (est.) | |
| shortcut | right-aligned, **secondary label**, 13 px; modifier glyphs in fixed order `⌃ ⌥ ⇧ ⌘` then the key, uppercase, no spaces (e.g. `⇧⌘N`); keys align on a common right edge with 14 px end padding (est.) | (est.) |
| submenu indicator | chevron after the label (`›`), 9 px tall, semibold, secondary; 12 px from the right edge. The submenu opens beside its parent with its first row aligned to the parent row and overlaps by 4 px (est.) | [HIG Menus](https://developer.apple.com/design/human-interface-guidelines/menus) |
| checkmark | `✓` in the leading 16 px column; mixed state `–` | [HIG Menus](https://developer.apple.com/design/human-interface-guidelines/menus) |
| icons | 26: 16 px SF Symbol column on most items. 27: **only key actions** (Share, Print, Search, folders, devices, documents), and either all items in a group or none | [HIG Menus](https://developer.apple.com/design/human-interface-guidelines/menus) |
| 27 context menus | optional "Ask Siri" field at the top when Siri AI is on | [MacStories overview](https://www.macstories.net/news/macos-27-golden-gate-the-macstories-overview/) |
| open | 26/27 menus pop from their origin: scale .96 → 1 + opacity over 150–180 ms with a smooth spring (9.1). Keyboard-opened: instant (est.) | (est.) |
| close | after choosing, the item blinks once (~80 ms off), then fades over 150–200 ms (est.) | (est.) |

---

## 3. Windows

### 3.1 Corner radius

| window | ≤15 | 26 Tahoe | 27 Golden Gate |
|---|---|---|---|
| title-bar only | 10 | ≈ 16 (est.; "smaller radius… wrapping compactly around the window controls" [WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/); 16 per the [token sheet](https://juanlara-aidev.github.io/macos-26-design/bundle/showcase.html)) | **20** (est.) |
| with toolbar | 10 | **26** ([Macworld](https://www.macworld.com/article/3296283/macos-tahoes-enormous-window-corner-radii-make-so-much-sense-now.html); default of `NSConvolutionOverride1`, [MacRumors thread](https://forums.macrumors.com/threads/want-the-bigger-window-corner-radius-back-come-inside.2484898/)) | **20** (est.) |
| with sidebar | 10 | 26 outer; the floating sidebar inside is ≈ 18 (est. = 26 − 8 inset) | **20** outer, sidebar square inside |
| sheets, alerts | 10 | 26 | **20** (the same override key covers windows, sheets and alerts, [corners README](https://github.com/hinrichb/corners)) |
| panels / utility | 10 | (est.) 16 | (est.) 16 |
| full screen | 0 | 0 | 0 |

The 27 value is disputed. "20 is used for Golden Gate" according to the
[MacRumors thread](https://forums.macrumors.com/threads/want-the-bigger-window-corner-radius-back-come-inside.2484898/)
OP and [WiseVoter](https://wisevoter.com/world/2026/11/27/apple-macos-27-window-corner-transition) (read via search summary only),
which adds that the radius transitions toward the display's corner radius near
screen edges. The [corners README](https://github.com/hinrichb/corners) says
16. **Use a `--r-window: 20px` token** and keep it configurable. Use plain
`border-radius` (Apple uses continuous corners; at 20 px the difference is
sub-pixel).

Resize zones: Tahoe's corner grab zone is 19 × 19, about 75 % of it *outside*
the rounded window
([9to5Mac / Heger](https://9to5mac.com/2026/01/13/macos-26-windows-are-hard-to-resize-because-they-arent-really-rounded/)).
Do better than Apple: 8 px edge zones straddling the border and a 20 × 20 corner
square centred on the arc's midpoint.

### 3.2 Traffic lights

| property | value | source |
|---|---|---|
| diameter | **14** (≤15: 12) | (est.) The Tahoe SDK widened the reserved area from 71 → 78 pt in Zed ([Zed commit](https://git.secluded.site/zed/commit/95ae388c0ce8ae4a0b8d149ace3ecba1ea417491), read via search summary; the page now 404s); 20 + 3 × 14 + 2 × 8 = 78 matches exactly |
| gap / pitch | 8 / 22 | (est.) |
| position, toolbar window | first disc 20 px from the left, vertically centred in the 52 px toolbar | (est.) |
| position, title-bar-only window | centred in a 32 px title bar, first disc 9 px from the left (concentric with a ~16 corner in 26) | (est.) |
| hit area | 22 × 22 per button (pitch-sized, no dead zones) | ours |
| 26 colours (flat) | close `#FF5F57` (rim `#E0443E`), minimize `#FEBC2E` (`#DEA123`), zoom `#28C840` (`#1AAB29`) | community-sampled (est.) |
| glyphs (on hover of the *group*) | close × `#4D0000`, minimize − `#995700`, zoom: two outward diagonal triangles (full screen) `#006500`; ⌥ turns zoom into + | (est.) |
| glyph geometry | 14 px viewBox, stroke 1.25 px, round caps, 3.5 px in from the disc edge (ours) | |
| inactive window | all three gray: light `#DCDCDC` (≈ `rgb(0 0 0 / .14)`), dark `#4B4B4D` (≈ `rgb(255 255 255 / .16)`); colours return while hovering the group | (est.); HIG: inactive and non-key main windows use gray |
| pressed | 26: darken 15 %. 27: squash to `scale(.88)` and spring back with a bounce | [9to5Mac 14 Sep](https://9to5mac.com/2026/09/14/macos-27-golden-gate-now-available-here-is-everything-new/) |
| zoom hover (Sequoia+) | after ~0.6 s, a menu: Move & Resize (halves, quarters), Fill & Arrange, Full Screen | [Apple: Tile windows](https://support.apple.com/guide/mac-help/mchlef287e5d) |

27 glassy discs (beta 6 onward: "slight border", "more detail", Aqua-like; our
own rendering, est.):

```css
.tl { --c: #FF5F57; width: 14px; height: 14px; border-radius: 50%;
  background:
    radial-gradient(62% 48% at 50% 24%, rgb(255 255 255 / .55), transparent 72%), /* top shine */
    radial-gradient(80% 60% at 50% 100%, rgb(255 255 255 / .22), transparent 70%), /* caustic */
    radial-gradient(circle at 50% 40%, color-mix(in oklab, var(--c) 88%, white), var(--c) 70%);
  box-shadow:
    inset 0 0 0 0.5px color-mix(in oklab, var(--c) 55%, black),   /* rim */
    0 0.5px 1px rgb(0 0 0 / .18);
  transition: scale .45s linear(0, .075, .241, .436, .62, .772, .887, .965, 1.013,
    1.037, 1.046, 1.044, 1.037, 1.028, 1.02, 1.012, 1.006, 1.002, 1); /* bouncy */
}
.tl:active { scale: .88; transition-duration: .08s; }
.tl.min { --c: #FEBC2E; } .tl.zoom { --c: #28C840; }
.window:not([data-active]) .tl:not(:hover) { --c: #DCDCDC; }
```

### 3.3 Title bar and toolbar

| layout | height | title | source |
|---|---|---|---|
| title bar only | 28 (≤15) → **32** (26/27, est.) | 13 px **bold**, centred, primary label; inactive = tertiary | (est.) |
| unified toolbar | **52** | 15 px **bold**, left-aligned after the lights or after the sidebar; optional subtitle 11 px secondary | (est., Big Sur layout) |
| compact toolbar | 38 | 13 px bold | (est.) |
| toolbar items (26/27) | glass capsules **36 px** tall (radius 18), 8 px from the top, so 26 = 18 + 8 is concentric with Tahoe's corner; 17 px glyphs; 44 px min width | (est.) |
| grouping | AppKit puts adjacent buttons on **one piece of glass**; segmented controls, pop-ups and search each get their own; spacers split groups; the `.prominent` style tints the glass with the accent | [WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/) |
| 27 changes | uniform toolbars with clear dividers inside groups; the hard scroll-edge bar from 1.6 | [mjtsai](https://mjtsai.com/blog/2026/06/09/golden-gate-sidebars-and-toolbars/) |
| search field (toolbar) | glass capsule 36 px tall, 180–240 px wide, magnifier 13 px at 12 px inset (est.) | (est.) |
| badges | count, text or dot on toolbar items | [WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/) |

With 27's 20 px corners, the 36 px capsules no longer sit concentric (commenters
noticed, [mjtsai](https://mjtsai.com/blog/2026/09/18/golden-gate-liquid-glass/)).
Copy that as-is: 20 px window, 36 px capsules.

### 3.4 Sidebar

| property | 26 Tahoe | 27 Golden Gate | source |
|---|---|---|---|
| shape | floating glass pane, inset **8** (est.) from the top, left and bottom; radius **18** (est.) | **edge-to-edge**, full height, square inner edge, 0.5–1 px separator | [WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/), [MacStories](https://www.macstories.net/news/macos-27-golden-gate-the-macstories-overview/) |
| material | regular glass, more opaque than small glass, tinted by what is beneath | same, edge-to-edge | [HIG Color](https://developer.apple.com/design/human-interface-guidelines/color), [mactlc](https://mactlc.com/post/notable-user-interface-ch) |
| width | 200–220 default, 150–320 range (est.) | same | (est.; the token sheet says 180–240) |
| traffic lights | sit on top of the sidebar | same | |
| sizes (Appearance > Sidebar icon size) | small: row 24 / text 11 / glyph 14; medium: 28 / 13 / 16; large: 32 / 15 / 20 (est.) | same | [HIG Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) (setting exists), values (est.) |
| icons | monochrome secondary-label gray | **accent colour**; fixed colours allowed for meaning (e.g. a yellow VIP star) | [HIG Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) |
| section header | 11 px bold, tertiary label, 20 px tall, 12 px top margin (est.) | same | |
| selection | rounded rect, radius 8, inset 10 px each side. Unemphasized: `rgb(0 0 0 / .08)` / `rgb(255 255 255 / .10)`. Emphasized (sidebar has focus): accent fill, white text and glyph (est.) | same + **bold label** | [mjtsai](https://mjtsai.com/blog/2026/09/18/golden-gate-liquid-glass/) |

### 3.5 Window shadows (est.)

27 makes the active/inactive difference stronger. A 0.5 px outer hairline gives
the window edge. In dark mode macOS also draws a light *inner* 0.5 px border.

| state | light | dark |
|---|---|---|
| active | `0 0 0 .5px rgb(0 0 0 / .16), 0 1px 3px rgb(0 0 0 / .10), 0 14px 32px -4px rgb(0 0 0 / .18), 0 32px 80px rgb(0 0 0 / .24)` | `inset 0 0 0 .5px rgb(255 255 255 / .16), 0 0 0 .5px rgb(0 0 0 / .7), 0 14px 32px -4px rgb(0 0 0 / .45), 0 32px 80px rgb(0 0 0 / .55)` |
| inactive | `0 0 0 .5px rgb(0 0 0 / .12), 0 8px 24px -6px rgb(0 0 0 / .14)` | `inset 0 0 0 .5px rgb(255 255 255 / .10), 0 0 0 .5px rgb(0 0 0 / .6), 0 8px 24px -6px rgb(0 0 0 / .40)` |
| sheet / alert | active shadow at 0.8 strength | same |

Inactive windows also gray the traffic lights, dim title and toolbar glyphs to the
tertiary label colour, and turn selections unemphasized (gray).

---

## 4. Dock

| property | value | source |
|---|---|---|
| tile size | **48** default (est.); range 16–128 | [Apple MDM Dock](https://developer.apple.com/documentation/devicemanagement/dock) (range, no default) |
| icon body in tile | 80.5 % of the tile (824/1024, 8.1) | (est.) |
| magnification | off by default; when on, `largesize` 16–128; we cap at 2× | [Apple MDM Dock](https://developer.apple.com/documentation/devicemanagement/dock) |
| shelf material | clear-leaning glass (Recipe B); the Dock is the most visibly slider-affected element: "from showing your desktop wallpaper in clear definition to… a more opaque and defined material" | [9to5Mac 22 Sep](https://9to5mac.com/2026/09/22/macos-27-gives-you-more-control-over-liquid-glass/) |
| shelf height | tile + 14 = **62** at 48 px tiles (est.) | |
| shelf radius | ≈ 0.42 × shelf height = **26** (est.) | |
| shelf padding | 7 px vertical, 8 px at the ends; 4 px between tiles (est.) | |
| bottom offset | 4 px from the screen edge (est.) | |
| running indicator | 4 px dot, 2 px below the icon, inside the shelf; light `rgb(0 0 0 / .55)`, dark `rgb(255 255 255 / .60)` (est.). 27: a **light gray dot** marks apps running in the background (right-click → Stop Running in Background) | [MacRumors 50 features](https://macrumors.com/2026/09/17/new-features-changes-macos-27/) |
| separators | 1 px × 0.7 tile height, light `rgb(0 0 0 / .14)`, dark `rgb(255 255 255 / .18)`, 6 px side margins; between apps, recent apps, and the stacks/Trash section (est.) | |
| right section | Downloads stack (fan/grid popover), minimized windows (unless "minimize into app icon"), Trash (empty/full) | |
| hover label | regular-glass pill above the icon: 13 px regular, padding 4 × 10 px, radius 999, 10 px above the icon top (moves with magnification); appears instantly, no animation (est.) | (est.) |
| press | icon `filter: brightness(.7)` while pressed (est.) | |
| launch bounce | `translateY(-0.45 × tile)`, ~600 ms per bounce (ease-out up, ease-in down), repeats until the first window opens (cap 3). "Animate opening applications" can turn it off (est.) | (est.) |
| attention bounce | −0.9 × tile, repeats every ~1 s until the app is activated (est.) | (est.) |

**Magnification curve** (cos² falloff, radius R = 2.5 tiles; neighbours are
pushed apart, the shelf widens; transform-only implementation as in newos 3.14):
`s(d) = 1 + (M − 1) · cos²(π·d / 2R)` for `d < R`, else 1. With M = 2:
d (tiles) 0 → 2.00, 0.5 → 1.91, 1 → 1.66, 1.5 → 1.35, 2 → 1.10, 2.5 → 1.00.
Follow the pointer 1:1. On leave, ease back over 200 ms.

---

## 5. Controls and system surfaces

Tahoe changes from AppKit ([WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/)):
sizes are **mini, small, medium, large, extra large** (XL is new). Mini to medium got
"slightly taller" and stay **rounded rectangles**. Large and XL are **capsules**.
The default button (Return key) takes the most prominent tint (accent).
Destructive buttons take a red tint at lower prominence. Tahoe also dropped the
built-in margins around controls, so controls now fill their frame
([Mozilla bug 1992898](https://bugzilla.mozilla.org/show_bug.cgi?id=1992898)).
27 kept dialog controls flat in Apple's Figma kit
([Anderegg](https://anderegg.ca/2026/08/18/golden-gate-beta-6-more-unflattening-please)).

### 5.1 Push buttons

| size | height | shape / radius | text | source |
|---|---|---|---|---|
| mini | 16 | rounded rect, 5 | 10 px | (est.) |
| small | 20 | rounded rect, 6 | 11 px | (est.) |
| **medium** (regular) | **24** | rounded rect, **7** (est.) | 13 px | (m) 24 pt on 26.7.1, [Loka #1325](https://github.com/SimplySmirkySoftware/Loka/issues/1325) |
| large | 30 | **capsule** | 13 px | (est.) |
| extra large | 36 | **capsule** | 15 px medium | (est.) |

| variant | light | dark |
|---|---|---|
| bordered (normal) | fill `rgb(0 0 0 / .06)`, no border, `0 .5px 1px rgb(0 0 0 / .08)`; label primary | fill `rgb(255 255 255 / .12)`; label primary |
| default / prominent | fill `--accent`, label white, weight 500 | same |
| destructive | fill `color-mix(--red 18%, transparent)`, label `--red` | same idea |
| pressed | fill +6 % darker (`rgb(0 0 0 / .12)`); prominent: `brightness(.88)` | `rgb(255 255 255 / .20)` |
| disabled | label tertiary, fill at 50 % | |
| glass bezel | Recipe A or B as the backing (toolbar style) | |
| padding | 0 12 px (medium), min width 64 px (est.) | |

### 5.2 Other controls

| control | spec (all est. unless noted) |
|---|---|
| **pop-up button** | Same heights as push buttons. Content area: bordered rounded rect with a small up/down chevron pair at the right (8 px glyph, 6 px from the edge). Toolbar: glass capsule with a down chevron. Menu opens with the current item over the button |
| **pull-down** | as pop-up with a single down chevron |
| **checkbox** | 14 × 14 box, radius 4. Off: white fill (dark `rgb(255 255 255 / .10)`), `inset 0 0 0 .5px rgb(0 0 0 / .25)`, `0 .5px 1px rgb(0 0 0 / .10)`. On: `--accent` fill, white ✓ stroke 1.75 px. Mixed: white bar. Label 13 px with a 6 px gap |
| **radio** | 14 × 14 circle; off as checkbox; on: `--accent` fill with a white 6 px dot |
| **switch** | regular track **38 × 22**, knob 20 white with `0 1px 2px rgb(0 0 0 / .25)`; small 32 × 18; mini 26 × 15. Off track `rgb(0 0 0 / .09)` / `rgb(255 255 255 / .14)`. On: `--accent`. While dragging, the knob turns into clear glass and grows ~1.3× (HIG: content-layer sliders/toggles "take on a Liquid Glass appearance… when activated", [HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials)) |
| **slider** | track 4 px, radius 2, unfilled `rgb(0 0 0 / .10)` / `rgb(255 255 255 / .16)`. Filled part `--accent` (tint prominence `secondary`/`primary`; `none` leaves it unfilled; fill can start from a neutral value, [WWDC25-310](https://developer.apple.com/videos/play/wwdc2025/310/)). Knob: white **horizontal capsule 20 × 14** with a 0.5 px ring and a soft shadow; turns into a clear glass lens (~28 × 20) while dragging. Tick marks 2 × 6 px, tertiary label |
| **segmented** | height = control size (24 medium). Content: track `rgb(0 0 0 / .06)` / `rgb(255 255 255 / .10)`, radius 7, inset 2 px; selected segment = white (dark `rgb(255 255 255 / .22)`) rounded rect radius 5 with `0 1px 2px rgb(0 0 0 / .14)`; text 13 px, selected weight 500. Toolbar: its own glass capsule, selected segment gets a lighter capsule. Dividers 1 × 12 px between unselected segments |
| **text field** | height 24 (medium; ≤15 was 22), radius 6 (token sheet: field 5), padding 0 7 px. Fill white / `rgb(255 255 255 / .06)`, `inset 0 0 0 .5px rgb(0 0 0 / .22)` / `rgb(255 255 255 / .14)`. Placeholder = placeholder colour (7.3). **Focus ring**: 3.5 px `--focus` (accent at 50 %) outside, following the radius (`outline: 3.5px solid var(--focus); outline-offset: 0`) |
| **search field** | capsule, height 24 (content) / 36 (toolbar glass); magnifier 13 px at 8 px inset; text starts at 26 px; clear button = 14 px filled circle-×, tertiary label |
| **stepper** | 13 × 22 rounded rect (radius 5) with up/down chevrons split by a hairline; usually right of a text field with a 4 px gap |
| **progress bar** | determinate: 6 px track, radius 3, track `rgb(0 0 0 / .08)`, fill `--accent`. Indeterminate: a 30 %-wide accent segment sweeping left→right over 1.2 s, linear |
| **spinner** | 12 spokes, each 2 × 25 % of the diameter, round caps, label colour; opacity steps 1 → .15 around the dial; rotates in 12 discrete steps (`steps(12)`), 1 s per revolution. Sizes 16 / 32 |
| **disclosure** | `chevron.right` 9 px secondary, rotates 90° over 150 ms when open |
| **color well** | 44 × 24 capsule with a swatch (Tahoe kit "updated elements") |
| **help button** | 22 px circle, `?` 13 px, bordered-button fill |
| **scroll bar** | overlay: 7 px thumb (11 px on hover), radius full, `rgb(0 0 0 / .45)` / `rgb(255 255 255 / .45)`, 2 px from the edge; appears while scrolling, fades out after ~1 s ("Show scroll bars" setting, 7.5) |
| **tooltip** | delay ~1 s, then appears instantly. 11 px text, padding 3 × 7 px, radius 6, fill `#F7F7F7` / `#2A2A2C` (near-opaque), `0 0 0 .5px rgb(0 0 0 / .18)`, `0 2px 8px rgb(0 0 0 / .14)`; sits 18–20 px below the pointer |

### 5.3 Focus and selection

- Keyboard focus ring: accent at ~50 % alpha, 3–4 px, follows the control's
  shape (≤15 measured `keyboardFocusIndicatorColor` = `rgb(0 103 244 / .498)` light,
  `rgb(26 169 255 / .498)` dark, [gist](https://gist.github.com/andrejilderda/8677c565cddc969e6aae7df48622d47c)).
- Focused lists use the accent selection with white text. Unfocused lists use gray
  unemphasized selection ([HIG Focus and selection](https://developer.apple.com/design/human-interface-guidelines/focus-and-selection)).
- Table rows: 24 px (est.; 26 got taller), alternating rows optional (7.3).

### 5.4 Alerts

- Width ≈ 260 (est.), padding 20, regular-glass or window background, radius =
  window radius (20 in 27).
- Centred app icon 64 px, title 13 px **bold** centred, message 11 px regular
  centred, 6 px between them.
- Buttons: **large capsule** buttons (30 px). Two short labels go side by side,
  each `flex: 1` with an 8 px gap. Long labels stack full-width with the default (accent) button on
  top. Optional suppression checkbox under the message. Destructive actions take the red tint
  (WWDC25-310). Button-placement guidance for sheets was updated 24 Mar 2026
  ([HIG what's new](https://developer.apple.com/design/whats-new)).

### 5.5 Sheets

Attached to the parent window and centred under the toolbar. Corner radius = window
radius, inset from the window edges (est. 8–12 px). Enter: translateY(−8px) +
scale(.98) → 1 with opacity, ~250 ms smooth spring. The parent gets no scrim.

### 5.6 Notifications (banners)

| property | value (est.) |
|---|---|
| position | top-right, 10 px below the menu bar, 12 px from the right edge |
| size | 344 wide, min height 64, padding 12 |
| material | regular glass (Recipe A), radius 22 |
| layout | 32 px app icon left; title 13 px semibold; body 13 px regular (≤ 4 lines); time 11 px secondary, top-right |
| hover | close button: 18 px glass circle with ×, overlapping the top-left corner by 6 px; action chevron/"Options" at the right |
| enter / exit | slide in from the right +24 px with opacity, 300 ms snappy spring; exit to the right 200 ms; auto-dismiss 5 s (banners) |
| stack | in Notification Center, groups show 2 peeking cards (scale .96, .92; 8 px offsets) |

### 5.7 Notification Center / widgets

Opens from the clock. Right-side column 360 wide (est.), widgets in a 2-column
grid of 170 px squares (small) with 12 gaps (est.). Widget radius 22 (est.).
Widget styles follow *Icon & widget style* (7.5). Golden Gate adds an
"Extra-Large Portrait" desktop widget size
([MacRumors 50 features](https://macrumors.com/2026/09/17/new-features-changes-macos-27/)).

### 5.8 Control Center

| property | value (est. unless noted) |
|---|---|
| panel | under its menu bar icon, right edge 8 px from the screen; ~320 wide; padding 12; regular glass; radius 24 |
| grid | 4 columns, 64 px cells, 10 px gaps; module sizes 1×1, 2×1, 1×2, 2×2, 4×1, 4×2 (Tahoe: resizable controls, "Edit Controls", several pages, any control can go in the menu bar; [9to5Mac](https://9to5mac.com/2025/09/11/macos-tahoe-has-big-control-center-upgrades-heres-everything-new/)) |
| 1×1 toggle | 48 px **circle**; off `rgb(255 255 255 / .14)` (dark) / `rgb(0 0 0 / .07)` (light) glass; on = `--accent` fill + white glyph; label under it at 11 px |
| 2×1 tile | rounded rect, radius 18: 32 px icon circle + title 13 px semibold + status 11 px secondary (Wi-Fi, Bluetooth, Focus) |
| slider module (4×1) | 30 px tall capsule track, glyph inside the left end, white fill for the level (Display, Sound) |
| 2×2 | Now Playing: artwork 48, title/artist, transport buttons |
| footer | "Edit Controls" text button, 12 px |
| 27 | unchanged except the keyboard volume/brightness HUD (0.2) |

### 5.9 Volume / brightness HUD (27.2)

Appears under the matching menu bar icon, not in the screen centre. Segmented bar of 16
blocks (est.), one larger glyph on the left, glass capsule ~220 × 36 (est.)
([MacRumors](https://www.macrumors.com/2026/09/21/macos-27-2-slider-design/)).

### 5.10 Apps view (Launchpad replacement)

Launchpad was removed in 26 and is still gone in 27
([mac.install.guide](https://mac.install.guide/mac-setup/launchpad)). "Apps"
(Dock icon / F4) is a Spotlight mode: a full-screen blurred backdrop
(`rgb(0 0 0 / .25)` + `blur(40px)`, est.), a search field at the top, category
filters, and a grid of 64–80 px icons with 12 px labels, 7 columns max. It can
also show as a grid like Launchpad, but without folders or custom placement.

### 5.11 Spotlight → "Search or Ask"

| | 26 Tahoe | 27 Golden Gate |
|---|---|---|
| entry | capsule glass bar, ~680 × 52, top at ~22 % of the screen height (est.) | same entry bar, labelled "Search or Ask"; default answers from Siri AI (ChatGPT optional) |
| filters | Apps ⌘1, Files ⌘2, Actions ⌘3, Clipboard ⌘4 ([mactlc](https://mactlc.com/post/notable-user-interface-ch)) | same |
| results | a separate regular-glass panel below the bar, radius 24, 44 px rows, 32 px icons (est.) | for questions it **expands into a chat** that can be moved and resized ([MacStories](https://www.macstories.net/news/macos-27-golden-gate-the-macstories-overview/)) |
| input type | 22 px regular, placeholder secondary (est.) | same |
| open | 0 ms (keyboard-triggered) | same |

---

## 6. Typography

### 6.1 macOS text styles ([HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography))

| style | weight | size / line | emphasized | Inter (web) | Inter tracking (em) |
|---|---|---|---|---|---|
| Large Title | Regular | 26 / 32 | Bold | 26/32, 400 | −0.020 |
| Title 1 | Regular | 22 / 26 | Bold | 22/26, 400 | −0.018 |
| Title 2 | Regular | 17 / 22 | Bold | 17/22, 400 | −0.013 |
| Title 3 | Regular | 15 / 20 | Semibold | 15/20, 400 | −0.009 |
| Headline | **Bold** | 13 / 16 | Heavy | 13/16, 700 | −0.003 |
| **Body** | Regular | **13 / 16** | Semibold | 13/16, 400 | −0.003 |
| Callout | Regular | 12 / 15 | Semibold | 12/15, 400 | 0 |
| Subheadline | Regular | 11 / 14 | Semibold | 11/14, 400 | +0.005 |
| Footnote | Regular | 10 / 13 | Semibold | 10/13, 400 | +0.010 |
| Caption 1 | Regular | 10 / 13 | Medium | 10/13, 400 | +0.010 |
| Caption 2 | Medium | 10 / 13 | Semibold | 10/13, 500 | +0.010 |

UI roles: menus, buttons and fields 13 regular. Window titles 13 bold (title bar) or
15 bold (toolbar). Sidebar 11/13/15 by size setting. Tooltips 11. Menu bar 13
(app name bold). Alert title 13 bold, message 11.

### 6.2 Tracking

- SF Pro uses size-specific tracking (HIG table, 1/1000 em): 10 pt +12, 11 +6, 12 0,
  **13 −6**, 15 −16, 17 −26, 20 −23, 22 −12, 26 +8
  ([HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography); our fetch of the page
  showed this table under its tvOS heading, and the rows match the published SF Pro values).
- **Don't copy SF's numbers onto Inter.** Use Inter's own dynamic-metrics formula
  `tracking(em) = −0.0223 + 0.185 · e^(−0.1745 · size)`
  ([Inter dynmetrics](https://d.rsms.me/inter-website/v3/dynmetrics/)). The table above
  shows the results. SF Display turns positive above 22 pt. Inter stays negative, which
  looks right because Inter is wider.

### 6.3 Font stack and features

```css
:root {
  --font-ui: "InterVariable", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  font-family: var(--font-ui);
  font-size: 13px; line-height: 16px;
  font-optical-sizing: auto;          /* Inter 4 opsz: text → display */
  font-feature-settings: "calt" 1, "liga" 1;   /* fix for Chrome (Inter docs) */
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
}
.clock, td.num, .size { font-variant-numeric: tabular-nums; }      /* "tnum" */
.kbd-shortcut { font-feature-settings: "case" 1; }                  /* centres − + ( ) on caps */
```

- Inter covers `⌘ ⌥ ⌃ ⇧ ⎋ ⏎ ⌫` (verified in the newos critic pass), so shortcut
  glyphs need no extra font.
- Leave the stylistic sets off. SF has a double-storey `a`, so no `cv11`, and a plain `l`, so no `cv05`.
  Inter's defaults are the closest match ([Inter](https://rsms.me/inter/)).
- Inter's x-height is a little taller than SF Text's. If text looks big next to
  Apple screenshots, try `font-size-adjust: ex-height 0.52` (est., test visually)
  rather than dropping to 12.5 px.
- Option: on Apple devices `system-ui` *is* SF, used locally and not shipped. A
  `data-font="system"` setting can put `system-ui` first for maximum fidelity on
  Macs. Keep Inter as the default so screenshots match across platforms.
- Weights: regular 400, medium 500, semibold 600, bold 700, heavy 800.

---

## 7. Color

### 7.1 System colors (light / dark)

Values from the 2025 HIG table, which covers iOS, iPadOS, **macOS**, tvOS and visionOS
([HIG Color](https://developer.apple.com/design/human-interface-guidelines/color),
"updated system color values" 9 Jun 2025). macOS ≤15 values are in brackets
([gist, Monterey dump](https://gist.github.com/andrejilderda/8677c565cddc969e6aae7df48622d47c)).

| name | light | dark | increased contrast L / D | ≤15 light / dark |
|---|---|---|---|---|
| red | `#FF383C` | `#FF4245` | `#E9152D` / `#FF6165` | [`#FF3B30` / `#FF453A`] |
| orange | `#FF8D28` | `#FF9230` | `#C55300` / `#FFA056` | [`#FF9500` / `#FF9F0A`] |
| yellow | `#FFCC00` | `#FFD600` | `#A16A00` / `#FEDF43` | [`#FFCC00` / `#FFD60A`] |
| green | `#34C759` | `#30D158` | `#008932` / `#4AD968` | [`#28CD41` / `#32D74B`] |
| mint | `#00C8B3` | `#00DAC3` | `#008575` / `#54DFCB` | |
| teal | `#00C3D0` | `#00D2E0` | `#008198` / `#3BDDEC` | |
| cyan | `#00C0E8` | `#3CD3FE` | `#007EAE` / `#6DD9FF` | |
| **blue** | `#0088FF` | `#0091FF` | `#1E6EF4` / `#5CB8FF` | [`#007AFF` / `#0A84FF`] |
| indigo | `#6155F5` | `#6D7CFF` | `#564ADE` / `#A7AAFF` | |
| purple | `#CB30E0` | `#DB34F2` | `#B02FC2` / `#EA8DFF` | [`#AF52DE` / `#BF5AF2`] |
| pink | `#FF2D55` | `#FF375F` | `#E7124D` / `#FF8AC4` | [`#FF2D55` / `#FF375F`] |
| brown | `#AC7F5E` | `#B78A66` | `#956D51` / `#DBA679` | |
| gray | `#8E8E93` | `#8E8E93` (≤15 macOS `#98989D`) | `#6C6C70` / `#AEAEB2` | |

Grays (iOS table, use for neutral fills): gray2 `#AEAEB2`/`#636366`, gray3
`#C7C7CC`/`#48484A`, gray4 `#D1D1D6`/`#3A3A3C`, gray5 `#E5E5EA`/`#2C2C2E`,
gray6 `#F2F2F7`/`#1C1C1E` ([HIG Color](https://developer.apple.com/design/human-interface-guidelines/color)).

### 7.2 Label, fill, separator (vibrant-on-glass versions: same alphas)

| token | light | dark | source |
|---|---|---|---|
| `--label` (primary) | `rgb(0 0 0 / .85)` | `rgb(255 255 255 / .85)` | gist (≤15, unchanged est.) |
| `--label-2` (secondary) | `rgb(0 0 0 / .50)` | `rgb(255 255 255 / .55)` | gist |
| `--label-3` (tertiary) | `rgb(0 0 0 / .26)` | `rgb(255 255 255 / .25)` | gist |
| `--label-4` (quaternary) | `rgb(0 0 0 / .10)` | `rgb(255 255 255 / .10)` | gist |
| `--label-5` (quinary) | `rgb(0 0 0 / .05)` | `rgb(255 255 255 / .05)` | token sheet (est.) |
| `--fill-1 … --fill-4` | `rgb(0 0 0 / .10 / .08 / .05 / .03)` | `rgb(255 255 255 / .10 / .08 / .05 / .03)` | token sheet (est.) |
| `--separator` | `rgb(0 0 0 / .10)` | `rgb(255 255 255 / .10)` | gist |
| `--placeholder` | `rgb(0 0 0 / .25)` | `rgb(255 255 255 / .25)` | gist |
| `--link` | `#0068DA` | `#419CFF` | gist (≤15) |

### 7.3 Backgrounds and selection

| token | light | dark | source |
|---|---|---|---|
| `--window-bg` (content, `controlBackground`/`textBackground`) | `#FFFFFF` | `#1E1E1E` | gist (≤15) |
| `--window-chrome` (`windowBackgroundColor`) | `#ECECEC` (≤15); 26/27 read lighter, use `#F2F2F2` (est.) | `#323232` (≤15); use `#2A2A2C` (est.) | gist / (est.) |
| `--under-page` | `rgb(150 150 150 / .9)` | `#282828` | gist |
| alternating rows | `#FFFFFF`, `#F4F5F5` | `#1E1E1E`, `rgb(255 255 255 / .047)` | gist |
| grid lines | `#E6E6E6` | `#1A1A1A` | gist |
| `--sel` (selected content, emphasized) | accent-derived: blue `#0063E1` (≤15); with the 2025 blue use `#0A7AFF` (est.) | `#0058D0` (≤15) → `#0A6FE8` (est.) | gist / (est.) |
| `--sel-dim` (unemphasized) | `#DCDCDC` | `#464646` | gist |
| `--text-sel` (selected text bg) | `#B3D7FF` (blue) | `#3F638B` | gist |
| find highlight | `#FFFF00` | `#FFFF00` | gist |

### 7.4 Accent color ("Color" in Appearance)

Options: **Multicolor** (default: apps use their own accent, system UI uses blue),
Blue, Purple, Pink, Red, Orange, Yellow, Green, Graphite. If the user picks a colour, it overrides app
accents everywhere except fixed-colour sidebar icons
([HIG Color](https://developer.apple.com/design/human-interface-guidelines/color)).
Pre-Tahoe `controlAccentColor` values, community-sampled (est. for 27; check in the Figma kit):

| accent | light | dark |
|---|---|---|
| Blue | `#007AFF` (2025 systemBlue `#0088FF`) | `#0A84FF` (`#0091FF`) |
| Purple | `#953D96` | `#A550A7` |
| Pink | `#F74F9E` | `#F74F9E` |
| Red | `#E0383E` | `#FF5257` |
| Orange | `#F7821B` | `#F7821B` |
| Yellow | `#FFC600` | `#FFC600` |
| Green | `#62BA46` | `#62BA46` |
| Graphite | `#989898` | `#8C8C8C` |

**What takes the accent:** default/prominent buttons, checkbox/radio/switch "on",
slider fill, progress fill, segmented toolbar selection, focus rings (50 %),
emphasized list/table/sidebar selection, menu highlight, sidebar icons (27),
prominent toolbar glass (`.prominent`), Control Center "on" toggles, links (≤15 kept
a fixed link blue), text insertion caret, and tinted icons/folders when *Icon &
widget style = Tinted*.

Derived tokens (ours):

```css
:root {
  --accent: #0088FF;
  --accent-fg: #fff;                                        /* yellow: use #000 at .85 */
  --focus: color-mix(in srgb, var(--accent) 50%, transparent);
  --sel: color-mix(in oklab, var(--accent) 92%, black);     /* emphasized selection */
  --text-sel: color-mix(in oklab, var(--accent) 30%, white);         /* light */
}
:root[data-scheme="dark"] { --text-sel: color-mix(in oklab, var(--accent) 45%, black); }
:root[data-highlight="accent"] { /* default: text highlight follows accent */ }
```

**Highlight color** (Text highlight colour): "Accent Color" (default) or any of the
eight colours, or Other (a colour picker). It only changes `--text-sel`.

### 7.5 System Settings > Appearance (27), to mirror in our Settings app

From Apple's macOS 27 guide ([support: Appearance, 27](https://support.apple.com/guide/mac-help/mchlp1225/27/mac/27)),
diffed against 26 ([26 version](https://support.apple.com/en-gb/guide/mac-help/change-appearance-settings-mchlp1225/26/mac)):

| # | setting | values | 26 → 27 |
|---|---|---|---|
| 1 | **Appearance** | Auto, Light, Dark (Auto follows the Night Shift schedule or sunrise/sunset, switches after ≥1 min idle) | same |
| 2 | **Liquid Glass** | slider from clear to the heaviest tint, 3 notches, default middle; live preview (a Dogcow easter egg if you scroll the preview pane far enough) | 26: Clear / Tinted (26.1+) |
| 3 | **Color** (accent; labelled "Theme" in places) | Multicolor, Blue, Purple, Pink, Red, Orange, Yellow, Green, Graphite | same |
| 4 | **Text highlight color** | Accent Color, 8 colours, Other… | same |
| 5 | **Icon & widget style** | Default · Dark (Always / Auto) · Clear (Light / Dark / Auto) · Tinted | same |
| 6 | **Folder color** (shown for Default/Dark/Clear) | colour swatches (est.: Automatic + the accent list) | same |
| 7 | **Icon, widget & folder color** (shown for Tinted) | colour swatches + custom | same |
| 8 | **Sidebar icon size** | Small, Medium, Large (also changes sidebar text size) | same |
| 9 | **Tint window background with wallpaper color** | on/off ("subtly tint… toolbars or status bars") | same |
| 10 | **Show scroll bars** | Automatically based on mouse or trackpad · When scrolling · Always | same |
| 11 | **Click in the scroll bar to** | Jump to the next page · Jump to the spot that's clicked (⌥-click flips it) | same |

Related panes worth mirroring:
- *Menu Bar*: Show menu bar background; auto-hide; menu bar controls ([MacRumors](https://www.macrumors.com/2025/06/23/macos-tahoe-beta-2-menu-bar-background/)).
- *Accessibility > Display*: Reduce transparency, Increase contrast, **Show Borders** (27), Reduce motion.
- *Desktop & Dock*: size, magnification, position, Genie/Scale minimize, minimize into app icon, auto-hide, animate opening apps, show indicators, show suggested/recent apps, click wallpaper to reveal desktop, tiled windows have margins (est. list).
- *Control Center > Clock Options* (2.1).
- *Wallpaper*: dynamic/light/dark variants, show on all Spaces, screen saver pairing (27 wallpapers animate on unlock).

---

## 8. Icons

### 8.1 App icon grid

- Canvas 1024 × 1024, square, unmasked layers; the **system applies the rounded-rect
  mask**. A background layer plus ≥1 foreground layers. Specular highlights,
  refraction and translucency are applied by the system per layer. Don't bake in
  highlights, shadows, bevels or blurs
  ([HIG App icons](https://developer.apple.com/design/human-interface-guidelines/app-icons)).
- Shape: the Mac squircle, still in 27 ("squircle jail": everything lives inside the tile,
  [MacStories](https://www.macstories.net/stories/macos-27-the-macstories-review/2/)).
  From the ≤26 production template: **icon body 824 × 824 centred** (80.5 % of the canvas),
  continuous corner radius ≈ **185 px = 22.5 % of the body** (est.).
- CSS: `border-radius: 22.5%` on the body (close enough below 128 px). For large
  renders, use an SVG superellipse mask (`|x|^5 + |y|^5 = 1` approximates Apple's continuous
  corner) or `corner-shape: superellipse(…)` in Chromium, tuned visually.
- Layering (ours, to mimic Liquid Glass icons):
  1. background: solid or 2-stop vertical gradient (top lighter by ~8 % L);
  2. foreground glyph layers: flat shapes, slightly translucent (90–100 %);
  3. **specular rim**: `inset 0 1px 0 rgb(255 255 255 / .55)`, and a 1 px ring
     with a 135° white gradient (Recipe A ring) at 40 %;
  4. 27 "darker edges": `inset 0 0 0 1px rgb(0 0 0 / .10)` on the body;
  5. drop shadow (Dock/desktop only): `drop-shadow(0 1px 1.5px rgb(0 0 0 / .22)) drop-shadow(0 4px 10px rgb(0 0 0 / .14))` (est.).

### 8.2 Icon & widget styles

| style | how to render (ours, est.) |
|---|---|
| Default | full colour as designed |
| Dark | background → `#1C1C1E → #2C2C2E` gradient; foreground keeps its hue, +10 % lightness; rim at 20 % |
| Clear (light) | background → Recipe B glass on the squircle (wallpaper shows through); foreground → `rgb(255 255 255 / .82)` with a top-to-bottom gradient .95 → .70 and `mix-blend-mode: plus-lighter`; ring at 60 % |
| Clear (dark) | glass at dark tint `rgb(30 30 32 / .30)`; foreground `rgb(255 255 255 / .70)` |
| Tinted (dark) | background near-black glass `rgb(20 20 22 / .85)`; foreground in the chosen tint as a luminance gradient (tint at 100 % top → 75 % bottom) |
| Tinted (light) | background light glass; foreground in the tint (27 HIG lists tinted light and tinted dark) |

To do this cheaply, ship each of our icons as **layered SVG** (`bg`, `fg` groups) and
recolour with CSS variables per mode. Never post-process a flat PNG.

### 8.3 Line icons (SF Symbols–style, our own)

- Grid: draw on a 24 px grid with 2 px padding, but use **SF-like weights**. The
  stroke tracks the text weight: at 13 px regular, aim for a stroke of ~1.4–1.5 px at a
  16–17 px glyph (est.). Round caps and joins, 2 px radius on corners, optical
  centring on the baseline.
- Sizes: 13 (inline with body), 16 (menus, sidebar small/medium), 17–18 (toolbar),
  20 (sidebar large), 24 (Control Center).
- Weights: regular for UI; semibold for selected sidebar items (27 bolds them) and for
  chevrons.
- Rendering modes to support: monochrome (currentColor), hierarchical (secondary
  parts at 50 % opacity), multicolor (sidebar fixed colours).
- Sidebar glyphs take `--accent` in 27; menu glyphs use the label colour; disabled ones the
  tertiary label.

---

## 9. Motion

### 9.1 Springs (Apple's model → CSS)

Apple springs take **duration + bounce**: `stiffness = (2π / d)²`,
`damping = 4π(1 − bounce) / d`, mass 1
([WWDC23 "Animate with springs"](https://developer.apple.com/videos/play/wwdc2023/10158/)).
Approximations generated with that model (CSS duration = settle time to 0.1 %):

| preset | params | CSS duration | `linear()` easing |
|---|---|---|---|
| smooth | d 0.5, bounce 0 | 730 ms (use 500 ms; tail is invisible) | `linear(0, .057, .18, .32, .455, .572, .671, .75, .812, .86, .896, .924, .944, .959, .971, .979, .985, .989, .992, .994, .996, .997, .998, .999, 1)` |
| snappy | d 0.5, bounce .15 (0.6 % overshoot) | 600 ms | `linear(0, .054, .176, .322, .467, .597, .707, .794, .862, .912, .947, .971, .987, .997, 1.002, 1.005, 1.006, 1.006, 1.005, 1.005, 1.004, 1.003, 1.002, 1.001, 1)` |
| bouncy | d 0.5, bounce .3 (4.6 % overshoot) | 800 ms | `linear(0, .075, .241, .436, .62, .772, .887, .965, 1.013, 1.037, 1.046, 1.044, 1.037, 1.028, 1.02, 1.012, 1.006, 1.002, 1, .999, .998, .998, .998, .999, 1)` |
| glass (ours) | d 0.35, bounce .2 (1.5 %) | 470 ms | `linear(0, .052, .17, .316, .463, .598, .712, .804, .875, .927, .963, .988, 1.002, 1.011, 1.014, 1.015, 1.014, 1.012, 1.01, 1.008, 1.006, 1.004, 1.003, 1.002, 1)` |

The bounce values for SwiftUI's `.snappy`/`.bouncy` presets (0.15 / 0.3) are
commonly cited but weren't confirmed in the transcript (est.). Use WAAPI for
interruptible springs: re-target from the current computed transform.

### 9.2 Timings

| interaction | macOS behaviour | our spec |
|---|---|---|
| window open | quick zoom-in from ~0.9 + fade (est.) | scale .92 → 1 + opacity, 250 ms smooth |
| window close | shrink + fade | → scale .94, opacity 0, 180 ms ease-in |
| minimize | **Genie** (default) or Scale (Desktop & Dock setting); ~0.5 s; ⇧ slows it | Scale: FLIP to the Dock icon, 350 ms smooth. Genie: optional WebGL/clip-path mesh warp (expensive; lite mode uses Scale) |
| restore from Dock | reverse | 300 ms smooth |
| zoom / tile | animated resize, ~0.3 s | FLIP 300 ms smooth |
| full screen | slides into its own Space | 450 ms smooth + space slide |
| menus | pop from origin; keyboard = instant | 2.3 |
| popovers | scale .95 → 1 from the arrow point + opacity | 200 ms glass spring; close 150 ms |
| sheets | 5.5 | 250 ms smooth in, 180 ms out |
| tooltips | ~1 s delay, instant appear, fade out 100 ms | same |
| Dock magnification | 1:1 tracking | release 200 ms ease-out |
| Dock bounce | 4 | ~600 ms per bounce |
| notifications | slide from right | 300 ms snappy in, 200 ms out |
| traffic light press (27) | "playful bouncing" | `scale(.88)` 80 ms, release with bouncy (3.2) |
| switch / slider knob | glass lift on grab | knob scale 1 → 1.3 over 200 ms glass spring, lensing scale up |
| hover (buttons, rows) | instant colour change | 0–80 ms |
| press (buttons) | darken, no scale on macOS | darken 0 ms; no `scale(.97)` (newos's press scale is not Mac-like) |
| glass appear | "materialize": lensing ramps up, not a plain fade | opacity 0 → 1 *and* `--lens-scale` 0 → value over 200 ms |
| Mission Control / Spaces | smoother in 27 | 400 ms smooth |
| Reduce Motion | cross-fades, no elastic effects | opacity-only 150 ms; bounce → 0 |

---

## 10. Wallpaper

What Apple did (describe only, do not copy):

- **26 Tahoe**: abstract default wallpaper with flowing, translucent, glass-like bands
  in cool blues, in light and dark variants (est.), plus landscape photography.
- **27 Golden Gate**: the abstract default is "curved shapes that form a stylized 27"
  in light and dark versions, shared across iOS/iPadOS/macOS 27
  ([9to5Mac](https://9to5mac.com/2026/06/08/download-the-official-macos-27-golden-gate-wallpapers-here/)),
  in a "brown-and-gold color scheme"
  ([Macworld](https://www.macworld.com/article/3193145/macos-27-beta-3-showcases-apples-new-dream-setting.html)).
  The photographic Golden Gate Sunset and Night (+ Day and Evening from beta 6) animate on unlock and
  double as screen savers ([MacRumors](https://macrumors.com/2026/07/06/macos-golden-gate-wallpaper),
  [MacRumors beta 6](https://www.macrumors.com/2026/08/17/macos-golden-gate-wallpapers-beta-6/)).

Our original wallpaper, "Strait": warm, wide ribbons of colour that cross
diagonally like fog lifting over water at dusk. Glassy edges, no numerals, no
bridge. Light = "Strait Day", dark = "Strait Night", Auto cross-fades.

| layer | Day | Night |
|---|---|---|
| base | `linear-gradient(160deg, #F6EBDD, #EAD2BD 55%, #D9C2B4)` | `linear-gradient(160deg, #15101A, #1E1520 55%, #120E16)` |
| ribbon 1 (wide, back) | `#E7A86A` → `#D47E4E` | `#6E3424` → `#A9562F` |
| ribbon 2 (mid) | `#9DB8D6` → `#C9D6E6` (fog blue) | `#263A63` → `#3B4F7E` |
| ribbon 3 (front, thin) | `#F3C98F` → `#FFF1DD` | `#C77A3E` → `#F0B27A` |
| highlight edge | 2–3 px `rgb(255 255 255 / .55)` along ribbon 3, blurred 1 px | `rgb(255 220 180 / .35)` |
| grain | `feTurbulence` 0.9 base frequency, 3 % opacity | 4 % |

```html
<svg viewBox="0 0 2560 1600" preserveAspectRatio="xMidYMid slice" class="wallpaper">
  <defs>
    <linearGradient id="r1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--r1a)"/><stop offset="1" stop-color="var(--r1b)"/></linearGradient>
    <linearGradient id="r2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="var(--r2a)"/><stop offset="1" stop-color="var(--r2b)"/></linearGradient>
    <linearGradient id="r3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--r3a)"/><stop offset="1" stop-color="var(--r3b)"/></linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="60"/></filter>
    <filter id="edge"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .03 0"/></filter>
  </defs>
  <rect width="2560" height="1600" fill="var(--base)"/>
  <path d="M-200 1350 C 500 900, 1100 1300, 1700 700 S 2700 250, 2900 450"
        stroke="url(#r1)" stroke-width="520" fill="none" filter="url(#soft)"/>
  <path d="M-200 500 C 600 800, 1300 300, 2000 650 S 2700 1150, 2900 1000"
        stroke="url(#r2)" stroke-width="360" fill="none" filter="url(#soft)" opacity=".85"/>
  <path d="M-100 1100 C 700 700, 1400 1050, 2100 520 S 2600 300, 2800 330"
        stroke="url(#r3)" stroke-width="140" fill="none" filter="url(#edge)"/>
  <path d="M-100 1035 C 700 635, 1400 985, 2100 455 S 2600 235, 2800 265"
        stroke="var(--hl)" stroke-width="3" fill="none" filter="url(#edge)"/>
  <rect width="2560" height="1600" filter="url(#grain)"/>
</svg>
```

- **Don't render this live.** Large blurs are expensive and repaint on resize. Bake
  Day and Night to AVIF at build time (2560 and 3840 wide, ~100–200 KB each), keep the
  SVG as the source, and cross-fade the two images for Auto (600 ms).
- Dynamic idea: 4 time-of-day stops (dawn/day/dusk/night) interpolate the CSS
  variables at build time, then pick the image by the local hour.
- Store per wallpaper: `avg` colour (for "tint window background") and
  `menubar: light|dark` (2.1).

---

## 11. Uncertain, verify in the macOS 27 Figma kit

1. 27 window radius: 20 (two sources) vs 16 (one).
2. Traffic-light diameter (14 derived from Zed's 78 pt) and the 27 glass rendering details.
3. Control heights for mini/small/large/XL (only medium = 24 is measured).
4. Menu padding, highlight radius and separator insets (only radius 12 and row 24 are measured).
5. Dock shelf radius, padding and default tile size.
6. Tahoe/27 window chrome greys and the selection blue derived from the 2025 accent.
7. Accent hexes for Purple … Graphite under 27 (pre-Tahoe samples used).
8. Notification, Control Center and Spotlight dimensions (all est.).
9. Whether menu-bar text colour switches per wallpaper region or per whole bar.

---

## 12. Sources

Every value is cited inline where it is used. The primary sources were Apple's HIG pages
(Materials, Color, Typography, Menus, Sidebars, App icons, Menu bar, What's new),
WWDC25 sessions 219 and 310, WWDC23 session 10158, Apple Support's macOS 27
Appearance guide, and the Apple newsroom. The best third-party measurements were
[muri #76](https://github.com/MattJackson/muri/issues/76) (menus),
[Loka #1325](https://github.com/SimplySmirkySoftware/Loka/issues/1325) (button),
the [NSColor gist](https://gist.github.com/andrejilderda/8677c565cddc969e6aae7df48622d47c)
(colours, macOS 12) and [kube.io](https://kube.io/blog/liquid-glass-css-svg/) (refraction).
The [unofficial macOS 26 token sheet](https://juanlara-aidev.github.io/macos-26-design/bundle/showcase.html)
was used only as a cross-check.
