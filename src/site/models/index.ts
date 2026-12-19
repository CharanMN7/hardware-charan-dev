/**
 * The take-apart 3D models: Charan's Blender models, exported to GLB with their
 * take-apart animation and compressed by `npm run model -- add` (meshopt
 * geometry, WebP textures). Each lives in ./files as `<id>.glb`, with
 * `<id>.studio.json` beside it: the Blender studio's camera and softboxes, in
 * the GLB's coordinates.
 *
 * Vite fingerprints the GLBs into /assets/ (cached for good, free to serve from
 * Workers static assets); a studio file and the viewer code load only when a
 * model is shown. Parts point at a model with `model` in src/data/parts.ts,
 * projects with `model:` in their front matter.
 */

export interface StudioLight {
  name: string
  /** Metres, glTF Y-up. */
  position: [number, number, number]
  direction: [number, number, number]
  up?: [number, number, number]
  /** Softbox width × height, metres. */
  size: [number, number]
  watts: number
  color: [number, number, number]
}

export interface Studio {
  environment?: { intensity?: number }
  lights?: StudioLight[]
  camera?: { position: [number, number, number]; target: [number, number, number]; vfov_deg?: number }
}

const glbs = import.meta.glob('./files/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const studios = import.meta.glob('./files/*.studio.json', { import: 'default' }) as Record<string, () => Promise<Studio>>

const idOf = (path: string) => path.replace(/^.*\//, '').replace(/(\.studio\.json|\.glb)$/, '')

/** Every model by id: its GLB's URL and its studio, loaded on demand. */
export const MODELS: Record<string, { url: string; studio: () => Promise<Studio | null> }> = Object.fromEntries(
  Object.entries(glbs).map(([path, url]) => {
    const id = idOf(path)
    const load = studios[`./files/${id}.studio.json`]
    return [id, { url, studio: () => (load ? load().catch(() => null) : Promise.resolve(null)) }]
  }),
)

export const hasModel = (id: string | null | undefined): id is string => !!id && id in MODELS
