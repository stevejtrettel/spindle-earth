/**
 * art-pseudosphere — the pseudosphere (curvature −1) as a surface of
 * revolution in hyperbolic, flat and spherical space, tiled by (2,3,7)
 * triangles, as a path-traced still (one, or H³ · ℝ³ · S³ side by side).
 *
 * Profiles, embeddings and projections exactly as
 * demos/gallery-pseudosphere-geometries (joint work with Fabian Lander): the
 * surface is parametrised by (θ, u) with metric (dθ² + du²)/u², the upper
 * half-plane, so the same (2,3,7) tiling is painted for every K. The demo's
 * fragment-shader fold into the (2,3,7) triangle runs here once per texel of a
 * texture over (θ, log u), so the path tracer sees an ordinary texture; where
 * tiles fall below a texel they settle to their average, as in the demo.
 * The tiling cannot close up around the pseudosphere (no parabolics in
 * (2,3,7)), so the seam at θ = 0 shows as a hairline.
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { type LCH, colorControls } from 'math-art-kit/color'
import { chips, foldLast } from 'math-art-kit/render-panel'

const U_MAX = 60, U_FLOOR = 0.02
const C7 = Math.cos(Math.PI / 7)
const R237 = (2 * C7 + Math.sqrt(4 * C7 * C7 - 3)) / 1.5
const TRI_C = -R237 / 2, TRI_R = R237

type Layout = 'one' | 'three' | 'snake'

const state = {
  layout: 'snake' as Layout,
  /**
   * Snake: five or seven pieces (SNAKE_K, times Kend) in a wave across the picture, seen
   * straight on. Each surface is scaled to fit the same square `cell` (its larger side);
   * a hyperbolic piece's glass ball scales with its surface, so the balls differ in size.
   */
  snake: { count: 5 as 5 | 7, Kend: 4, cell: 2, gap: 0.5, wave: 1, reverse: false },
  K: -1,
  trio: [-1, 0, 1] as [number, number, number],
  spacing: 0.6,
  ball: true,
  inksFollowK: true,
  fillA: [0.5, 0.15, 252] as LCH,
  fillB: [0.94, 0.03, 292] as LCH,
  edge: [0.25, 0.03, 250] as LCH,
  edgeWidth: 0.012,
  roughness: 0.45,
  clearcoat: 0.3,
  detail: 1,
}

const page = createArtPage({
  title: 'Pseudospheres',
  fileName: () =>
    state.layout === 'one' ? `pseudosphere-K${state.K.toFixed(2).replace('.', '_').replace('-', 'm')}`
    : state.layout === 'snake' ? `pseudospheres-snake-K${state.snake.Kend}`
    : 'pseudospheres-H3-R3-S3',
})
const content = new THREE.Group()
page.stage.add(content)
const ballMat = new THREE.MeshPhysicalMaterial({ transmission: 1, roughness: 0.02, ior: 1.45, thickness: 0, color: 0xeaf2ff })

// ── profile and embedding (as in the demo) ─────────────────────────────────────
const uMinFor = (K: number) => (K < 0 ? Math.max(U_FLOOR, Math.sqrt(Math.max(0, 1 + K))) + 1e-3 : Math.sqrt(1 + K) + 1e-3)
function profileFns(K: number): { r: (u: number) => number; hp: (u: number) => number } {
  if (K < -1e-6) {
    const k = Math.sqrt(-K), k2 = k * k
    return { r: (u) => Math.asinh(k / u) / k, hp: (u) => Math.sqrt(Math.max(0, u * u + k2 - 1)) / (u * u + k2) }
  }
  if (K > 1e-6) {
    const R = 1 / Math.sqrt(K), R2 = R * R
    return { r: (u) => R * Math.asin(Math.min(1, 1 / (R * u))), hp: (u) => (R * Math.sqrt(Math.max(0, R2 * u * u - 1 - R2))) / (R2 * u * u - 1) }
  }
  return { r: (u) => 1 / u, hp: (u) => Math.sqrt(Math.max(0, u * u - 1)) / (u * u) }
}
function embed(K: number, r: number, h: number, th: number, out: number[]): void {
  if (K < -1e-6) {
    const k = Math.sqrt(-K)
    const ekh = Math.exp(k * h), t = Math.tanh(k * r)
    const x = ekh * t * Math.cos(th), y = ekh * t * Math.sin(th), z = ekh / Math.cosh(k * r)
    const rr = x * x + y * y
    const den = (k / 2) * (rr + (z + 1) * (z + 1))
    out[0] = (2 * y) / den; out[1] = (rr + z * z - 1) / den; out[2] = (2 * x) / den
  } else if (K > 1e-6) {
    const R = 1 / Math.sqrt(K)
    const cr = Math.cos(r / R), sr = Math.sin(r / R), ch = Math.cos(h / R), sh = Math.sin(h / R)
    const den = R - R * sr * Math.sin(th)
    const s = R / Math.sqrt(R * R + 1)
    out[0] = ((R * R * cr * ch) / den - R) * s; out[1] = ((R * R * cr * sh) / den) * s; out[2] = ((R * R * sr * Math.cos(th)) / den) * s
  } else {
    out[0] = r * Math.sin(th); out[1] = h; out[2] = r * Math.cos(th)
  }
}

const final = () => page.quality() === 'final'
function surfaceGeometry(K: number): THREE.BufferGeometry {
  const d = final() ? state.detail : 0.35 * state.detail
  const NU = Math.round(192 * d), NV = Math.round(420 * d)
  const uMin = uMinFor(K)
  const { r, hp } = profileFns(K)
  const hOffset = K >= 0 ? Math.log(uMin) : 0
  const U = new Float64Array(NV + 1), H = new Float64Array(NV + 1)
  for (let i = 0; i <= NV; i++) U[i] = uMin * Math.pow(U_MAX / uMin, i / NV)
  for (let i = 1; i <= NV; i++) {
    const l0 = Math.log(U[i - 1]!), l1 = Math.log(U[i]!), lm = 0.5 * (l0 + l1)
    const f = (l: number) => { const u = Math.exp(l); return hp(u) * u }
    H[i] = H[i - 1]! + ((l1 - l0) / 6) * (f(l0) + 4 * f(lm) + f(l1))
  }
  const count = (NU + 1) * (NV + 1)
  const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2)
  const tmp = [0, 0, 0]
  for (let i = 0; i <= NV; i++) {
    const ri = r(U[i]!), hi = H[i]! + hOffset
    for (let j = 0; j <= NU; j++) {
      const k = i * (NU + 1) + j
      const th = (2 * Math.PI * j) / NU
      embed(K, ri, hi, th + Math.PI, tmp)
      pos.set(tmp, 3 * k)
      uv.set([j / NU, i / NV], 2 * k)
    }
  }
  const idx: number[] = []
  for (let i = 0; i < NV; i++)
    for (let j = 0; j < NU; j++) {
      const a = i * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1
      idx.push(a, b, c, b, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.computeVertexNormals()
  const nrm = g.getAttribute('normal').array as Float32Array
  for (let i = 0; i <= NV; i++) {
    const k0 = i * (NU + 1), k1 = k0 + NU
    for (let q = 0; q < 3; q++) {
      const m = 0.5 * (nrm[3 * k0 + q]! + nrm[3 * k1 + q]!)
      nrm[3 * k0 + q] = nrm[3 * k1 + q] = m
    }
  }
  g.computeBoundingBox()
  return g
}

// ── the (2,3,7) tiling over (θ, u), painted (the demo's shader, in JavaScript) ─
function linear([Lc, C, hDeg]: LCH): [number, number, number] {
  const h = (hDeg * Math.PI) / 180
  const a = C * Math.cos(h), b = C * Math.sin(h)
  const l = (Lc + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (Lc - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (Lc - 0.0894841775 * a - 1.291485548 * b) ** 3
  const cl = (x: number) => Math.max(0, Math.min(1, x))
  return [cl(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), cl(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), cl(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]
}
const enc = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))

function inksFor(K: number): [LCH, LCH] {
  if (!state.inksFollowK) return [state.fillA, state.fillB]
  const x = Math.max(-1, Math.min(1, K / (state.layout === 'snake' ? state.snake.Kend : 3)))
  const hue = x < 0 ? 252 + 50 * x : 252 + 45 * x
  return [[state.fillA[0], state.fillA[1], hue], [state.fillB[0], state.fillB[1], hue + 40]]
}

function paint(K: number): THREE.CanvasTexture {
  const W = final() ? 2048 : 512, H = W
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const [ia, ib] = inksFor(K)
  const A = linear(ia), B = linear(ib), Ed = linear(state.edge)
  const avg = A.map((x, i) => 0.5 * (x + B[i]!))
  const uMin = uMinFor(K)
  const logSpan = Math.log(U_MAX / uMin)
  const dTheta = (2 * Math.PI) / W
  for (let py = 0; py < H; py++) {
    const v = 1 - (py + 0.5) / H // canvas row 0 is uv v = 1
    const u = uMin * Math.exp(v * logSpan)
    const texel = Math.max(dTheta / u, logSpan / H) // hyperbolic size of a texel
    const fade = Math.min(1, Math.max(0, (texel - 0.03) / 0.09))
    const aa = Math.max(texel, 1e-4)
    for (let px = 0; px < W; px++) {
      const o = 4 * (py * W + px)
      let col: number[]
      if (fade >= 1) col = avg
      else {
        let zx = (2 * Math.PI * (px + 0.5)) / W, zy = u
        let parity = 0
        for (let i = 0; i < 300; i++) {
          let moved = false
          if (zx < 0) { zx = -zx; parity++; moved = true }
          const r2 = zx * zx + zy * zy
          if (r2 < 1) { zx /= r2; zy /= r2; parity++; moved = true }
          const dx = zx - TRI_C
          const d2 = dx * dx + zy * zy
          if (d2 > TRI_R * TRI_R) { const k = (TRI_R * TRI_R) / d2; zx = TRI_C + dx * k; zy *= k; parity++; moved = true }
          if (!moved) break
        }
        col = parity % 2 ? A : B
        const dc = (c: number, r: number) => Math.asinh(Math.abs((zx - c) ** 2 + zy * zy - r * r) / (2 * r * zy))
        const de = Math.min(Math.asinh(Math.abs(zx) / zy), dc(0, 1), dc(TRI_C, TRI_R))
        const ink = 0.55 * (1 - Math.min(1, Math.max(0, (de - (state.edgeWidth - aa)) / (2 * aa))))
        col = col.map((x, i) => x + (Ed[i]! - x) * ink)
        if (fade > 0) col = col.map((x, i) => x + (avg[i]! - x) * fade)
      }
      if (px < 2 || px > W - 3) col = col.map((x, i) => x + (Ed[i]! - x) * 0.7) // the seam at θ = 0
      img.data[o] = enc(col[0]!); img.data[o + 1] = enc(col[1]!); img.data[o + 2] = enc(col[2]!); img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** The snake's curvatures, by shape rather than evenly: strong and mild hyperbolic, flat, bending, wrapped. */
const SNAKE_K: Record<5 | 7, number[]> = {
  5: [-1, -0.25, 0, 0.375, 1], // K = 4: −4, −1, 0, 1.5, 4
  7: [-1, -0.5, -0.1875, 0, 0.25, 0.625, 1], // K = 4: −4, −2, −0.75, 0, 1, 2.5, 4
}
const snakeKs = () => SNAKE_K[state.snake.count].map((f) => f * state.snake.Kend)

/** Lay the pieces left to right in one plane facing the camera, rising and falling along a wave. */
function placeSnake(groups: THREE.Group[]): void {
  const { cell, gap, wave, reverse } = state.snake
  const order = reverse ? [...groups].reverse() : groups
  const n = order.length
  // scale each by its surface alone (child 0), so the ball, if any, keeps its size relative to it
  const fitted = order.map((g) => {
    const surf = new THREE.Box3().setFromObject(g.children[0]!)
    const ss = surf.getSize(new THREE.Vector3())
    const k = cell / Math.max(1e-6, ss.x, ss.y)
    g.scale.setScalar(k)
    g.updateMatrixWorld(true)
    const all = new THREE.Box3().setFromObject(g) // with the ball
    const sc = new THREE.Box3().setFromObject(g.children[0]!).getCenter(new THREE.Vector3())
    return { g, all, sc }
  })
  const widths = fitted.map((f) => f.all.max.x - f.all.min.x)
  const total = widths.reduce((x, y) => x + y, 0) + gap * (n - 1)
  let x = -total / 2
  fitted.forEach(({ g, all, sc }, i) => {
    const a = n > 1 ? i / (n - 1) : 0.5
    const y = wave * Math.sin(2 * Math.PI * a) // one S across the picture
    // the surface's centre goes on the wave; the piece's full extent (ball included) sets the spacing
    g.position.x += x + widths[i]! / 2 - (all.min.x + all.max.x) / 2
    g.position.y += y - sc.y
    g.position.z += -sc.z
    x += widths[i]! + gap
    content.add(g)
  })
}

// ── scene ───────────────────────────────────────────────────────────────────
function piece(K: number): THREE.Group {
  const g = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, map: paint(K), roughness: state.roughness, clearcoat: state.clearcoat })
  const mesh = new THREE.Mesh(surfaceGeometry(K), mat)
  mesh.castShadow = mesh.receiveShadow = true
  g.add(mesh)
  if (state.ball && K < -1e-6) {
    const k = Math.sqrt(-K)
    const ball = new THREE.Mesh(new THREE.SphereGeometry(2 / k, 128, 64), ballMat)
    g.add(ball)
  }
  return g
}

function rebuild(): void {
  content.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.geometry.dispose()
    const mt = m.material as THREE.MeshPhysicalMaterial
    if (mt !== ballMat) { mt.map?.dispose(); mt.dispose() }
  })
  content.clear()
  const Ks = state.layout === 'one' ? [state.K] : state.layout === 'snake' ? snakeKs() : state.trio
  const groups = Ks.map((K) => piece(K))
  if (state.layout === 'snake') {
    placeSnake(groups)
    page.changed()
    if (ready) page.groundToFloor()
    return
  }
  const boxes = groups.map((g) => new THREE.Box3().setFromObject(g))
  const widths = boxes.map((b) => b.getSize(new THREE.Vector3()).x)
  const total = widths.reduce((x, y) => x + y, 0) + state.spacing * (groups.length - 1)
  let x = -total / 2
  groups.forEach((g, i) => {
    const b = boxes[i]!
    g.position.x = x + widths[i]! / 2 - (b.min.x + b.max.x) / 2
    g.position.y = -b.min.y // each rests on the floor
    g.position.z = -(b.min.z + b.max.z) / 2
    x += widths[i]! + state.spacing
    content.add(g)
  })
  page.changed()
  if (ready) page.groundToFloor()
}

// ── controls ────────────────────────────────────────────────────────────────
let timer: number | undefined
const later = (fn: () => void, ms = 300) => () => {
  if (page.busy()) return
  clearTimeout(timer)
  timer = window.setTimeout(fn, ms)
}
const regeo = later(rebuild)

const t = page.panel.tab('Pseudosphere')
function buildTab(): void {
  t.page.replaceChildren()
  t.section('Layout')
  chips(t, '', [{ label: 'One space', value: 'one' as Layout }, { label: 'H³ · ℝ³ · S³', value: 'three' as Layout }, { label: 'Snake', value: 'snake' as Layout }], state.layout, (v) => {
    state.layout = v
    regeo()
    buildTab()
    if (v === 'snake') setTimeout(() => page.camera().view(0, 0.03), 400) // straight on: a flat picture
  })
  if (state.layout === 'one') {
    t.slider('Curvature of the space (K)', { min: -6, max: 6, step: 0.01, value: state.K }, (v) => ((state.K = v), regeo()))
  } else if (state.layout === 'snake') {
    const sn = state.snake
    chips(t, 'Pieces', [{ label: '5', value: 5 as 5 | 7 }, { label: '7', value: 7 as 5 | 7 }], sn.count, (v) => ((sn.count = v), regeo()))
    t.slider('Curvature at the ends (K)', { min: 0.5, max: 6, step: 0.05, value: sn.Kend }, (v) => ((sn.Kend = v), regeo()))
    t.slider('Space between', { min: -1, max: 3, step: 0.01, value: sn.gap }, (v) => ((sn.gap = v), regeo()))
    t.slider('Height of the wave', { min: 0, max: 4, step: 0.01, value: sn.wave }, (v) => ((sn.wave = v), regeo()))
    t.toggle('Spherical end on the left instead', sn.reverse, (v) => ((sn.reverse = v), regeo()))
  } else {
    t.slider('Left: K', { min: -3, max: -0.05, step: 0.01, value: state.trio[0] }, (v) => ((state.trio[0] = v), regeo()))
    t.slider('Middle: K', { min: -3, max: 3, step: 0.01, value: state.trio[1] }, (v) => ((state.trio[1] = v), regeo()))
    t.slider('Right: K', { min: 0.05, max: 3, step: 0.01, value: state.trio[2] }, (v) => ((state.trio[2] = v), regeo()))
    t.slider('Space between', { min: 0, max: 3, step: 0.01, value: state.spacing }, (v) => ((state.spacing = v), regeo()))
  }
  t.toggle('Glass Poincaré ball (hyperbolic space)', state.ball, (v) => ((state.ball = v), regeo()))
  t.section('More')
  t.slider('Mesh detail', { min: 0.5, max: 3, step: 0.05, value: state.detail }, (v) => ((state.detail = v), regeo()))
  foldLast(t)
}
buildTab()

const look = page.panel.tab('Look')
look.section('Tiling')
look.toggle('Colours follow the curvature', state.inksFollowK, (v) => ((state.inksFollowK = v), regeo()))
look.slider('Edge width', { min: 0, max: 0.05, step: 0.001, value: state.edgeWidth }, (v) => ((state.edgeWidth = v), regeo()))
look.slider('Roughness', { min: 0, max: 1, step: 0.01, value: state.roughness }, (v) => ((state.roughness = v), regeo()))
look.slider('Clearcoat', { min: 0, max: 1, step: 0.01, value: state.clearcoat }, (v) => ((state.clearcoat = v), regeo()))
colorControls(look, 'Triangles, one colour', state.fillA, regeo)
colorControls(look, 'Triangles, other colour', state.fillB, regeo)
colorControls(look, 'Edges', state.edge, regeo)

page.onQuality(() => rebuild())
let ready = false
rebuild()
page.finish()
if (state.layout === 'snake') page.camera().view(0, 0.03)
ready = true
page.groundToFloor()

export {}
