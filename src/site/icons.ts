/**
 * hardware.charan.dev's own icon names, beyond the engine's shared vocabulary
 * (BaseIconName in src/os/core/types.ts). Each is drawn per theme in
 * src/site/themes/<theme>/index.ts with that theme's icon kit; a theme without
 * the drawing shows its generic 'app' icon.
 */
export {}

declare module '@os/core/types' {
  interface SiteIcons {
    /** The Parts Cabinet: a cabinet of small drawers. */
    parts: true
  }
}
