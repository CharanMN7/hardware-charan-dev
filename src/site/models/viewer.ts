/**
 * The take-apart model viewer: one GLB with its take-apart clip, lit like the
 * Blender studio it came from, on a transparent canvas (the page draws the
 * backdrop, so it follows the theme).
 *
 * Light: an environment map built from the model's studio file, with the four
 * softboxes as bright panels and the grey sweep the renders were shot against
 * (floor and back wall). Through PMREM that one map gives the soft key, fill,
 * rim and top light and the softbox reflections on metal and solder mask,
 * without real-time area lights (their lookup tables alone are ~100 KB gzip).
 * A soft contact shadow sits on the ground and fades as parts lift away.
 *
 * The explosion is the clip pinned to a time: 0 is assembled, 1 fully apart
 * (clip 0.967 s → 4.3 s). Until the visitor zooms or pans, the camera eases
 * out with the parts so the whole model stays in frame. Rendered only while
 * something moves. Plain three.js; the React side (ModelView.tsx) talks to it
 * through the returned handle. Throws when WebGL is missing.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js'
import type { Studio, StudioLight } from './index'

/** Clip timing, 30 fps: the parts come apart from frame 30 to frame 130. */
const T0 = 29 / 30
const T1 = 129 / 30
/** Neutral tone mapping at this exposure matches the colours of the Blender (AgX) renders. */
const EXPOSURE = 0.6
/** The lit grey sweep behind the models in the renders (scene-linear radiance). */
const SWEEP = [0.42, 0.43, 0.45] as const
/** When a model has no studio file: a 3/4 view from the front right. */
const ISO = new THREE.Vector3(0.55, 0.62, 0.75)
/** Nodes that hold parts rather than being one (click names the part under them). */
const GROUP = /_(Root|Carrier)$/

export interface ViewerLook {
  dark: boolean
  tron?: boolean
}

export interface ViewerOptions {
  host: HTMLElement
  look: ViewerLook
  /** Fewer pixels and a smaller shadow (perf lite). */
  lite?: boolean
  reducedMotion?: boolean
  /** 'modifier': the wheel scrolls the page and ⌘/Ctrl + wheel (or a pinch) zooms. */
  wheel?: 'zoom' | 'modifier'
  onProgress?(fraction: number | null): void
  /** The part under a click, by name (null: empty space). */
  onPart?(name: string | null): void
  /** The explosion moved (the take-apart animation, a key). */
  onExplode?(value: number): void
  /** A plain wheel over the model while zoom needs ⌘/Ctrl. */
  onWheelHint?(): void
}

export interface ViewerHandle {
  /** Load a model (replacing the one shown). Rejects when it can't. */
  load(url: string, studio: Studio | null): Promise<void>
  /** 0 assembled … 1 fully apart, at once. */
  setExplode(value: number): void
  /** Take it apart (1) or put it back together (0), animated. */
  animateExplode(to: number): void
  resetView(): void
  setLook(look: ViewerLook): void
  setWheel(mode: 'zoom' | 'modifier'): void
  /** Stop rendering while the window is hidden. */
  setActive(on: boolean): void
  /** Arrow keys turn, + and − zoom, 0 resets, Space takes it apart. Returns true when handled. */
  key(e: KeyboardEvent): boolean
  dispose(): void
}

const pretty = (s: string) => s.replace(/_Geometry$/, '').replace(/\.\d+$/, '').replace(/_/g, ' ')

export function createViewer(o: ViewerOptions): ViewerHandle {
  const { host } = o
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = EXPOSURE
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lite ? 1 : 2))
  const canvas = renderer.domElement
  canvas.className = 'model-gl'
  host.prepend(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(20, 1, 0.0005, 20)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.09
  controls.zoomToCursor = true
  controls.screenSpacePanning = true
  controls.rotateSpeed = 0.8

  let wheelMode = o.wheel ?? 'zoom'
  let look = o.look
  let active = true
  let disposed = false
  let raf = 0

  /* ---------------------------------------------------------- environment */
  let env: THREE.Texture | null = null
  const pmrem = new THREE.PMREMGenerator(renderer)
  function buildEnvironment(lights: StudioLight[]) {
    const s = new THREE.Scene()
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { sweep: { value: new THREE.Color().setRGB(...SWEEP) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 sweep; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 room = mix(vec3(0.05, 0.052, 0.056), vec3(0.2, 0.205, 0.215), smoothstep(-0.3, 0.95, d.y));
          float floorMask = smoothstep(0.02, -0.12, d.y);
          float wallMask = smoothstep(-0.05, -0.4, d.z) * smoothstep(0.75, 0.35, d.y);
          gl_FragColor = vec4(mix(room, sweep, max(floorMask, wallMask)), 1.0);
        }`,
    })
    const owned: { dispose(): void }[] = [domeMat]
    const domeGeo = new THREE.SphereGeometry(10, 48, 24)
    owned.push(domeGeo)
    s.add(new THREE.Mesh(domeGeo, domeMat))
    // Each softbox at the same angle and angular size it has from the model, with the
    // radiance of Blender's area light (watts / (π · width · height)).
    for (const L of lights) {
      const pos = new THREE.Vector3(...L.position)
      const k = 6 / Math.max(pos.length(), 1e-6)
      const geo = new THREE.PlaneGeometry(L.size[0] * k, L.size[1] * k)
      const radiance = L.watts / (Math.PI * L.size[0] * L.size[1])
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(L.color[0] * radiance, L.color[1] * radiance, L.color[2] * radiance),
        side: THREE.DoubleSide,
        toneMapped: false,
      })
      owned.push(geo, mat)
      const panel = new THREE.Mesh(geo, mat)
      panel.position.copy(pos).multiplyScalar(k)
      if (L.up) panel.up.set(...L.up)
      panel.lookAt(0, 0, 0)
      s.add(panel)
    }
    const next = pmrem.fromScene(s, 0.01, 0.1, 100).texture
    for (const x of owned) x.dispose()
    env?.dispose()
    env = next
    scene.environment = env
  }

  /* -------------------------------------------- contact shadow on the ground */
  const shadow = (() => {
    const SIZE = o.lite ? 256 : 512
    const group = new THREE.Group()
    scene.add(group)
    const rt = new THREE.WebGLRenderTarget(SIZE, SIZE)
    rt.texture.generateMipmaps = false
    const rtBlur = new THREE.WebGLRenderTarget(SIZE, SIZE)
    rtBlur.texture.generateMipmaps = false
    const planeMat = new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, depthWrite: false, opacity: 0.5 })
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), planeMat)
    plane.renderOrder = 1
    plane.scale.y = -1
    group.add(plane)
    const blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1))
    blurPlane.visible = false
    group.add(blurPlane)
    const cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1)
    cam.rotation.x = Math.PI / 2
    group.add(cam)
    const depthMat = new THREE.MeshDepthMaterial()
    depthMat.onBeforeCompile = (sh) => {
      sh.uniforms.darkness = { value: 1.4 }
      sh.fragmentShader =
        'uniform float darkness;\n' +
        sh.fragmentShader.replace(
          'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
          'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );',
        )
    }
    depthMat.depthTest = depthMat.depthWrite = false
    const hBlur = new THREE.ShaderMaterial(HorizontalBlurShader)
    hBlur.depthTest = false
    const vBlur = new THREE.ShaderMaterial(VerticalBlurShader)
    vBlur.depthTest = false
    const blurPass = (amount: number) => {
      blurPlane.visible = true
      blurPlane.material = hBlur
      hBlur.uniforms.tDiffuse.value = rt.texture
      hBlur.uniforms.h.value = amount / 256
      renderer.setRenderTarget(rtBlur)
      renderer.render(blurPlane, cam)
      blurPlane.material = vBlur
      vBlur.uniforms.tDiffuse.value = rtBlur.texture
      vBlur.uniforms.v.value = amount / 256
      renderer.setRenderTarget(rt)
      renderer.render(blurPlane, cam)
      blurPlane.visible = false
    }
    return {
      group,
      setOpacity(v: number) {
        planeMat.opacity = v
      },
      place(cx: number, cz: number, groundY: number, size: number, height: number) {
        group.position.set(cx, groundY, cz)
        plane.scale.set(size, -1, size)
        blurPlane.scale.set(size, size, 1)
        blurPlane.rotation.x = Math.PI / 2
        cam.left = -size / 2
        cam.right = size / 2
        cam.top = size / 2
        cam.bottom = -size / 2
        cam.far = height
        cam.updateProjectionMatrix()
      },
      update() {
        plane.visible = false
        const bg = scene.background
        scene.background = null
        scene.overrideMaterial = depthMat
        renderer.setRenderTarget(rt)
        renderer.clear()
        renderer.render(scene, cam)
        scene.overrideMaterial = null
        scene.background = bg
        blurPass(3.2)
        blurPass(1.3)
        renderer.setRenderTarget(null)
        plane.visible = true
      },
      dispose() {
        rt.dispose()
        rtBlur.dispose()
        planeMat.dispose()
        plane.geometry.dispose()
        blurPlane.geometry.dispose()
        depthMat.dispose()
        hBlur.dispose()
        vBlur.dispose()
      },
    }
  })()
  let shadowDirty = true
  const applyLook = () => shadow.setOpacity(look.tron ? 0.9 : look.dark ? 0.8 : 0.5)
  applyLook()

  /* ------------------------------------------------------------ the model */
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  let model: THREE.Object3D | null = null
  let mixer: THREE.AnimationMixer | null = null
  let action: THREE.AnimationAction | null = null
  let explode = 0
  let loadToken = 0

  // Framing: the boxes of the assembled and the fully exploded model.
  const fit = { b0: new THREE.Box3(), b1: new THREE.Box3(), r0: 0.03, r1: 0.05, dir: ISO.clone().normalize() }
  /** True until the visitor zooms, pans or double-clicks: the camera then follows the explosion. */
  let auto = true

  /** Distance at which a sphere of radius r fills the view (zoom limits). */
  function fitDistance(r: number) {
    const vfov = THREE.MathUtils.degToRad(camera.fov)
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect)
    return r / Math.sin(Math.min(vfov, hfov) / 2)
  }
  /**
   * Where the camera goes to show the model at explosion e, looking along dir: the box's
   * centre, from the nearest distance at which all eight corners are inside the frame
   * (with room for the controls along the bottom).
   */
  const corner = new THREE.Vector3()
  function framed(e: number, dir = fit.dir) {
    const box = new THREE.Box3(
      new THREE.Vector3().lerpVectors(fit.b0.min, fit.b1.min, e),
      new THREE.Vector3().lerpVectors(fit.b0.max, fit.b1.max, e),
    )
    const target = box.getCenter(new THREE.Vector3())
    const f = dir.clone().negate().normalize()
    const r = new THREE.Vector3().crossVectors(f, camera.up)
    if (r.lengthSq() < 1e-8) r.set(1, 0, 0)
    r.normalize()
    const u = new THREE.Vector3().crossVectors(r, f)
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
    const th = tv * camera.aspect
    const mx = 0.86
    const my = 0.74
    let dist = 0
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target)
      const z = corner.dot(f)
      dist = Math.max(dist, Math.abs(corner.dot(r)) / (th * mx) - z, Math.abs(corner.dot(u)) / (tv * my) - z)
    }
    // Shift the aim down a little, so the model sits above the controls.
    target.addScaledVector(u, -dist * tv * 0.08)
    return { target, dist: Math.max(dist, controls.minDistance) }
  }
  function follow() {
    if (!auto || !model) return
    const dir = camera.position.clone().sub(controls.target).normalize()
    const f = framed(explode, dir)
    controls.target.copy(f.target)
    camera.position.copy(f.target).addScaledVector(dir, f.dist)
  }

  function pose(e: number) {
    explode = THREE.MathUtils.clamp(e, 0, 1)
    if (action && mixer) {
      action.time = T0 + explode * (T1 - T0)
      mixer.update(0)
    }
    shadowDirty = true
  }

  function disposeModel() {
    if (!model) return
    scene.remove(model)
    model.traverse((n) => {
      const m = n as THREE.Mesh
      if (!m.isMesh) return
      m.geometry?.dispose()
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!mat) continue
        for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose()
        mat.dispose()
      }
    })
    mixer?.stopAllAction()
    model = null
    mixer = null
    action = null
  }

  async function load(url: string, st: Studio | null) {
    const token = ++loadToken
    o.onProgress?.(0)
    const gltf = await loader.loadAsync(url, (ev) => {
      if (token === loadToken) o.onProgress?.(ev.lengthComputable && ev.total ? ev.loaded / ev.total : null)
    })
    if (disposed || token !== loadToken) return
    disposeModel()
    model = gltf.scene
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    model.traverse((n) => {
      const m = n as THREE.Mesh
      if (!m.isMesh) return
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const v of Object.values(mat ?? {})) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).anisotropy = aniso
      }
    })
    scene.add(model)
    const clip = THREE.AnimationClip.findByName(gltf.animations, 'TakeApart_Reassemble') ?? gltf.animations[0]
    if (clip) {
      mixer = new THREE.AnimationMixer(model)
      action = mixer.clipAction(clip)
      action.play()
      action.paused = true
    }

    // Frame both states, and size the ground shadow for the exploded one.
    const sphere = new THREE.Sphere()
    pose(1)
    model.updateMatrixWorld(true)
    const box1 = fit.b1.setFromObject(model)
    fit.r1 = box1.getBoundingSphere(sphere).radius
    pose(0)
    model.updateMatrixWorld(true)
    const box0 = fit.b0.setFromObject(model)
    fit.r0 = box0.getBoundingSphere(sphere).radius

    const size1 = box1.getSize(new THREE.Vector3())
    const centre1 = box1.getCenter(new THREE.Vector3())
    shadow.place(centre1.x, centre1.z, box0.min.y - fit.r0 * 0.002, Math.max(size1.x, size1.z) * 1.7, Math.max(size1.y, fit.r0) * 1.1)

    if (st?.camera) {
      fit.dir.fromArray(st.camera.position).sub(new THREE.Vector3().fromArray(st.camera.target)).normalize()
      if (st.camera.vfov_deg) camera.fov = st.camera.vfov_deg
    } else fit.dir.copy(ISO).normalize()
    camera.near = fit.r0 * 0.02
    camera.far = fit.r1 * 60
    camera.updateProjectionMatrix()
    controls.minDistance = fit.r0 * 0.25
    controls.maxDistance = fitDistance(fit.r1) * 3

    buildEnvironment(st?.lights ?? DEFAULT_LIGHTS)
    resetView(false)
    o.onExplode?.(0)
    o.onProgress?.(1)
    invalidate()
  }

  /* --------------------------------------------------------- camera moves */
  let tween: {
    t0: number
    ms: number
    fromTarget: THREE.Vector3
    toTarget: THREE.Vector3
    fromDir: THREE.Vector3
    q: THREE.Quaternion
    fromDist: number
    toDist: number
  } | null = null
  function moveCamera(toTarget: THREE.Vector3, toDir: THREE.Vector3, toDist: number, ms = 650) {
    const fromTarget = controls.target.clone()
    const offset = camera.position.clone().sub(fromTarget)
    const fromDist = offset.length()
    const fromDir = offset.normalize()
    if (o.reducedMotion || ms <= 0) {
      controls.target.copy(toTarget)
      camera.position.copy(toTarget).addScaledVector(toDir.clone().normalize(), toDist)
      tween = null
      invalidate()
      return
    }
    const q = new THREE.Quaternion().setFromUnitVectors(fromDir, toDir.clone().normalize())
    tween = { t0: performance.now(), ms, fromTarget, toTarget: toTarget.clone(), fromDir, q, fromDist, toDist }
    invalidate()
  }
  function stepTween(now: number) {
    if (!tween) return false
    const k = Math.min(1, (now - tween.t0) / tween.ms)
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
    const dir = tween.fromDir.clone().applyQuaternion(new THREE.Quaternion().slerp(tween.q, e))
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e)
    camera.position.copy(controls.target).addScaledVector(dir, THREE.MathUtils.lerp(tween.fromDist, tween.toDist, e))
    if (k >= 1) tween = null
    return true
  }
  function resetView(animate = true) {
    auto = true
    const f = framed(explode)
    moveCamera(f.target, fit.dir, f.dist, animate ? 650 : 0)
  }

  /* ------------------------------------------------------ take it apart */
  let anim: { from: number; to: number; t0: number; ms: number } | null = null
  function setExplode(v: number) {
    anim = null
    pose(v)
    follow()
    invalidate()
  }
  function animateExplode(to: number) {
    const from = explode
    if (o.reducedMotion) {
      setExplode(to)
      o.onExplode?.(explode)
      return
    }
    anim = { from, to, t0: performance.now(), ms: Math.max(250, Math.abs(to - from) * 1500) }
    invalidate()
  }
  function stepAnim(now: number) {
    if (!anim) return false
    const k = Math.min(1, (now - anim.t0) / anim.ms)
    pose(THREE.MathUtils.lerp(anim.from, anim.to, k))
    follow()
    o.onExplode?.(explode)
    if (k >= 1) anim = null
    return true
  }

  /* ------------------------------------------------------------- picking */
  const raycaster = new THREE.Raycaster()
  function hitAt(x: number, y: number) {
    if (!model) return null
    const r = canvas.getBoundingClientRect()
    raycaster.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera)
    return raycaster.intersectObject(model, true).find((h) => (h.object as THREE.Mesh).isMesh) ?? null
  }
  function partOf(obj: THREE.Object3D) {
    let n = obj
    while (n.parent && n.parent !== model && !GROUP.test(n.parent.name)) n = n.parent
    return n
  }
  function focusPart(hit: THREE.Intersection) {
    const box = new THREE.Box3().setFromObject(partOf(hit.object))
    const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, fit.r0 * 0.08)
    auto = false
    moveCamera(hit.point, camera.position.clone().sub(controls.target), Math.max(fitDistance(r) * 1.5, controls.minDistance))
  }
  let down: { x: number; y: number } | null = null
  let lastTap: { t: number; x: number; y: number } | null = null
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY }
  }
  const onUp = (e: PointerEvent) => {
    const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < (e.pointerType === 'touch' ? 10 : 4)
    down = null
    if (!tap) return
    const hit = hitAt(e.clientX, e.clientY)
    o.onPart?.(hit ? pretty(partOf(hit.object).name) : null)
    // Touch screens don't send dblclick reliably: spot a double tap here.
    if (e.pointerType === 'touch') {
      const now = performance.now()
      if (hit && lastTap && now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        focusPart(hit)
        lastTap = null
      } else lastTap = { t: now, x: e.clientX, y: e.clientY }
    }
  }
  const onDbl = (e: MouseEvent) => {
    const hit = hitAt(e.clientX, e.clientY)
    if (hit) focusPart(hit)
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('dblclick', onDbl)

  // Zooming or panning by hand ends the follow-the-explosion framing.
  const onWheel = (e: WheelEvent) => {
    if (wheelMode === 'modifier' && !e.ctrlKey && !e.metaKey) {
      e.stopPropagation() // the page scrolls instead (OrbitControls never sees it)
      o.onWheelHint?.()
      return
    }
    auto = false
  }
  host.addEventListener('wheel', onWheel, { capture: true })
  const onStart = () => {
    tween = null
  }
  controls.addEventListener('start', onStart)
  const onPanZoom = (e: PointerEvent) => {
    if (e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey) auto = false
  }
  canvas.addEventListener('pointerdown', onPanZoom)
  let touches = 0
  const onTouch = (e: TouchEvent) => {
    touches = e.touches.length
    if (touches > 1) auto = false
  }
  canvas.addEventListener('touchstart', onTouch, { passive: true })
  controls.addEventListener('change', () => invalidate())

  /* -------------------------------------------------------------- frames */
  let last = performance.now()
  function tick(now: number) {
    raf = 0
    if (!active || disposed) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const a = stepAnim(now)
    const t = stepTween(now)
    controls.update(dt)
    if (shadowDirty && model) {
      shadow.update()
      shadowDirty = false
    }
    renderer.render(scene, camera)
    if (a || t || anim || tween) invalidate()
  }
  function invalidate() {
    if (!raf && active && !disposed) raf = requestAnimationFrame(tick)
  }

  function resize() {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    follow()
    invalidate()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  resize()

  /* --------------------------------------------------------------- keys */
  function orbit(dAz: number, dPol: number) {
    const off = camera.position.clone().sub(controls.target)
    const s = new THREE.Spherical().setFromVector3(off)
    s.theta += dAz
    s.phi = THREE.MathUtils.clamp(s.phi + dPol, 0.05, Math.PI - 0.05)
    moveCamera(controls.target.clone(), new THREE.Vector3().setFromSpherical(s), off.length(), 260)
  }
  function zoom(f: number) {
    auto = false
    const off = camera.position.clone().sub(controls.target)
    const d = THREE.MathUtils.clamp(off.length() * f, controls.minDistance, controls.maxDistance)
    moveCamera(controls.target.clone(), off, d, 220)
  }

  return {
    load,
    setExplode,
    animateExplode,
    resetView: () => resetView(true),
    setLook(l) {
      look = l
      applyLook()
      invalidate()
    },
    setWheel(mode) {
      wheelMode = mode
    },
    setActive(on) {
      active = on
      if (on) {
        last = performance.now()
        invalidate()
      }
    },
    key(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return false
      const step = Math.PI / 12
      switch (e.key) {
        case 'ArrowLeft':
          orbit(-step, 0)
          return true
        case 'ArrowRight':
          orbit(step, 0)
          return true
        case 'ArrowUp':
          orbit(0, -step)
          return true
        case 'ArrowDown':
          orbit(0, step)
          return true
        case '+':
        case '=':
          zoom(0.8)
          return true
        case '-':
          zoom(1.25)
          return true
        case '0':
          resetView(true)
          return true
        case ' ':
          animateExplode(explode < 0.5 ? 1 : 0)
          return true
      }
      return false
    },
    dispose() {
      disposed = true
      loadToken++
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('dblclick', onDbl)
      canvas.removeEventListener('pointerdown', onPanZoom)
      canvas.removeEventListener('touchstart', onTouch)
      host.removeEventListener('wheel', onWheel, { capture: true })
      disposeModel()
      shadow.dispose()
      env?.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}

/** Softboxes for a model without a studio file, scaled for a board about 5 cm across. */
const DEFAULT_LIGHTS: StudioLight[] = [
  { name: 'Key', position: [0.24, 0.3, 0.2], direction: [-0.5, -0.62, -0.42], size: [0.22, 0.25], watts: 2.4, color: [1, 0.97, 0.92] },
  { name: 'Fill', position: [-0.3, 0.14, 0.16], direction: [0.82, -0.38, -0.44], size: [0.35, 0.25], watts: 0.7, color: [0.92, 0.96, 1] },
  { name: 'Rim', position: [-0.1, 0.2, -0.2], direction: [0.33, -0.66, 0.66], size: [0.4, 0.06], watts: 2.2, color: [1, 1, 1] },
  { name: 'Top', position: [0, 0.42, -0.02], direction: [0, -1, 0.05], size: [0.45, 0.25], watts: 1.2, color: [1, 1, 1] },
]
