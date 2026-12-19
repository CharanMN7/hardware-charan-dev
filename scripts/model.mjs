/**
 * The take-apart 3D models (src/site/models/files): compresses a Blender GLB for
 * the site and puts it there with its studio file.
 *
 *   npm run model -- add ~/Downloads/x/Flip_Camera.glb --id breadboard-flip-camera
 *   npm run model -- list
 *
 * `add` keeps every part, its name and the take-apart animation, and makes the file
 * about a quarter of the size: the animation without repeated keyframes, textures
 * at most 1024 px as WebP, geometry quantised and meshopt-compressed (the viewer
 * decodes it with three.js's MeshoptDecoder). A `<name>.studio.json` beside the GLB
 * (the Blender studio's camera and softboxes) is copied too. `--id` names the model
 * (default: the file name, lowercase with hyphens); use it as `model` in
 * src/data/parts.ts or `model:` in a project's front matter.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, resample, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../src/site/models/files')
const { values: opt, positionals } = parseArgs({ allowPositionals: true, options: { id: { type: 'string' } } })
const [command, ...files] = positionals
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`

if (command === 'list') {
  for (const f of readdirSync(DIR).filter((f) => f.endsWith('.glb')).sort()) {
    const id = f.replace(/\.glb$/, '')
    const studio = existsSync(join(DIR, `${id}.studio.json`)) ? '' : '  (no studio file)'
    console.log(`${id.padEnd(28)} ${mb(statSync(join(DIR, f)).size)}${studio}`)
  }
} else if (command === 'add' && files.length === 1) {
  const src = files[0]
  const id = opt.id ?? basename(src, '.glb').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`--id ${id}: use lowercase letters, digits and hyphens`)
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  const doc = await io.read(src)
  await doc.transform(
    resample(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 85, resize: [1024, 1024] }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  )
  mkdirSync(DIR, { recursive: true })
  const out = join(DIR, `${id}.glb`)
  await io.write(out, doc)
  const studio = src.replace(/\.glb$/i, '.studio.json')
  if (existsSync(studio)) copyFileSync(studio, join(DIR, `${id}.studio.json`))
  else console.warn('No .studio.json beside the GLB: the viewer lights it with its default softboxes.')
  console.log(`${id}: ${mb(statSync(src).size)} → ${mb(statSync(out).size)}  (src/site/models/files/${id}.glb)`)
} else {
  console.log('npm run model -- add <file.glb> [--id <id>]\nnpm run model -- list')
  process.exit(command ? 1 : 0)
}
