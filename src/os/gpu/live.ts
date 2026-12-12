/**
 * Live wallpaper on WebGPU. Why WebGPU here: the animation runs entirely on
 * the GPU in one tiny fragment shader, costing ~0 main-thread time, while a
 * CSS/JS equivalent would repaint large layers on the CPU. Costs are kept low:
 * - rendered at 1/4 of the screen resolution (the image is soft, upscaling is free),
 * - ~24 fps, low-power adapter, opaque canvas,
 * - stopped (device destroyed) when hidden, covered, or in lite mode.
 * Without WebGPU the CSS gradient from the theme is shown instead.
 */

const SHADER = /* wgsl */ `
struct U { res: vec2f, t: f32, dark: f32 };
@group(0) @binding(0) var<uniform> u: U;

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1.0, -3.0), vec2f(-1.0, 1.0), vec2f(3.0, 1.0));
  return vec4f(p[i], 0.0, 1.0);
}

fn blob(uv: vec2f, c: vec2f, r: f32) -> f32 {
  let d = uv - c;
  return exp(-dot(d, d) / (r * r));
}

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let aspect = u.res.x / u.res.y;
  var uv = pos.xy / u.res;
  uv.x = uv.x * aspect;
  let t = u.t * 0.05;
  let c1 = vec2f(aspect * (0.25 + 0.15 * sin(t * 1.3)), 0.30 + 0.12 * cos(t * 1.1));
  let c2 = vec2f(aspect * (0.75 + 0.12 * cos(t * 0.9)), 0.25 + 0.15 * sin(t * 1.7));
  let c3 = vec2f(aspect * (0.60 + 0.20 * sin(t * 0.7)), 0.80 + 0.10 * cos(t * 1.3));
  let c4 = vec2f(aspect * (0.15 + 0.10 * cos(t * 1.5)), 0.85 + 0.08 * sin(t * 0.8));

  let light = vec3f(0.957, 0.957, 0.961);
  let dark = vec3f(0.035, 0.035, 0.043);
  var col = mix(light, dark, u.dark);
  let k1 = mix(vec3f(0.78, 0.82, 0.99), vec3f(0.19, 0.18, 0.51), u.dark);
  let k2 = mix(vec3f(0.98, 0.81, 0.91), vec3f(0.30, 0.11, 0.58), u.dark);
  let k3 = mix(vec3f(0.73, 0.90, 0.99), vec3f(0.05, 0.29, 0.43), u.dark);
  let k4 = mix(vec3f(0.87, 0.84, 1.00), vec3f(0.25, 0.25, 0.28), u.dark);
  col = mix(col, k1, blob(uv, c1, 0.42) * 0.85);
  col = mix(col, k2, blob(uv, c2, 0.38) * 0.70);
  col = mix(col, k3, blob(uv, c3, 0.45) * 0.75);
  col = mix(col, k4, blob(uv, c4, 0.35) * 0.60);
  return vec4f(col, 1.0);
}
`

/**
 * A canvas has exactly one WebGPU context. If two starts overlap (React
 * StrictMode, rapid show/hide), the older one must never unconfigure the
 * context the newer one is using: each start takes ownership with a token and
 * only the current owner may configure, draw or unconfigure.
 */
const owners = new WeakMap<HTMLCanvasElement, symbol>()

export async function startLive(canvas: HTMLCanvasElement, _kind: 'aurora', scheme: 'light' | 'dark'): Promise<() => void> {
  const noop = () => {}
  const token = Symbol('live')
  owners.set(canvas, token)
  const mine = () => owners.get(canvas) === token
  const gpu = navigator.gpu
  if (!gpu) return noop
  const adapter = await gpu.requestAdapter({ powerPreference: 'low-power' })
  if (!adapter || !mine()) return noop
  const device = await adapter.requestDevice()
  const ctx = canvas.getContext('webgpu')
  if (!ctx || !mine()) {
    device.destroy()
    return noop
  }
  const format = gpu.getPreferredCanvasFormat()
  ctx.configure({ device, format, alphaMode: 'opaque' })

  const SCALE = 0.25
  const resize = () => {
    canvas.width = Math.max(1, Math.round(window.innerWidth * SCALE))
    canvas.height = Math.max(1, Math.round(window.innerHeight * SCALE))
  }
  resize()

  const module = device.createShaderModule({ code: SHADER })
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  })
  const ubuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const bind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubuf } }] })
  const data = new Float32Array(4)

  let raf = 0
  let stopped = false
  const t0 = performance.now()
  // Paced by a timer, not every vsync: the page wakes ~24 times a second
  // (not 60–120) and each wake draws exactly one frame.
  let timer: ReturnType<typeof setTimeout> | undefined
  const frame = (now: number) => {
    if (stopped || !mine()) return
    timer = setTimeout(() => (raf = requestAnimationFrame(frame)), 41)
    data[0] = canvas.width
    data[1] = canvas.height
    data[2] = (now - t0) / 1000
    data[3] = scheme === 'dark' ? 1 : 0
    device.queue.writeBuffer(ubuf, 0, data)
    const enc = device.createCommandEncoder()
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, bind)
    pass.draw(3)
    pass.end()
    device.queue.submit([enc.finish()])
  }
  raf = requestAnimationFrame(frame)
  window.addEventListener('resize', resize, { passive: true })
  canvas.dataset.ready = 'true'

  return () => {
    stopped = true
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    window.removeEventListener('resize', resize)
    if (mine()) {
      ctx.unconfigure()
      owners.delete(canvas)
    }
    ubuf.destroy()
    device.destroy()
  }
}
