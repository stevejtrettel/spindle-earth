/**
 * art-hyperbolic-neck — the K = −1 neck tiled by right-angled pentagons, with
 * two geodesics, as a path-traced still.
 *
 * Same surface and drawing as demos/gallery-hyperbolic-neck: profile
 * r(s) = a cosh s, h'(s) = sqrt(1 − a² sinh² s); Bour's helicoids for a twist c;
 * (s, t = aθ) sent to the upper half-plane by e^t (tanh s, sech s). There the
 * demo's fragment shader folds every point into the (2,4,5) triangle to colour
 * the pentagons; here that same fold runs in JavaScript once per texel of a
 * texture over (s, θ), so the path tracer sees an ordinary texture.
 *
 * The tiling closes up around the neck exactly when 2πa = nL with n even
 * (L = side of the right-angled pentagon); those sizes are one-click choices.
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { type LCH, colorControls } from 'math-art-kit/color'
import { chips, foldLast } from 'math-art-kit/render-panel'

const L = 2 * Math.acosh(Math.cos(Math.PI / 5) / Math.sin(Math.PI / 4))
const closingA = (n: number) => (n * L) / (2 * Math.PI)

const state = {
  a: closingA(4),
  twist: 0,
  detail: 1,
  fillA: [0.5, 0.12, 252] as LCH,
  fillB: [0.94, 0.025, 85] as LCH,
  edge: [0.28, 0.03, 250] as LCH,
  geo1: [0.62, 0.2, 32] as LCH,
  geo2: [0.74, 0.16, 75] as LCH,
  showGeodesics: true,
  edgeWidth: 0.018,
  hairWidth: 0.006,
  geoWidth: 0.04,
  roughness: 0.5,
  clearcoat: 0.25,
}

const page = createArtPage({ title: 'Hyperbolic necks', fileName: () => `hyperbolic-neck-a${state.a.toFixed(3).replace('.', '_')}${state.twist > 0 ? '-twisted' : ''}` })
const mat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat)
mesh.castShadow = mesh.receiveShadow = true
page.stage.add(mesh)

// ── profile and geometry (as in the demo) ─────────────────────────────────────
const g = (a: number, s: number) => {
  const r = a * Math.cosh(s)
  return r * r * Math.max(0, 1 - a * a * Math.sinh(s) ** 2)
}
let Smax = 1

const final = () => page.quality() === 'final'
function geometry(a: number, cTwist: number): THREE.BufferGeometry {
  const d = final() ? state.detail : 0.35 * state.detail
  const NU = Math.round(320 * d), NV = 2 * Math.round(120 * d)
  const c = cTwist * a
  const sMax = Math.asinh(1 / a)
  let S = sMax
  if (c > 1e-9) {
    const sPeak = a >= 1 ? 0 : Math.asinh(Math.sqrt((1 - a * a) / (2 * a * a)))
    let lo = sPeak, hi = sMax
    for (let i = 0; i < 60; i++) {
      const m = 0.5 * (lo + hi)
      if (g(a, m) >= c * c) lo = m
      else hi = m
    }
    S = lo
  }
  Smax = S
  const n = NV / 2
  const sRow = new Float64Array(NV + 1), rho = new Float64Array(NV + 1), fRow = new Float64Array(NV + 1), phiRow = new Float64Array(NV + 1)
  const deriv = (s: number): [number, number] => {
    const r = a * Math.cosh(s), r2 = r * r
    const rho2 = Math.max(1e-12, r2 - c * c)
    const fp = (r * Math.sqrt(Math.max(0, g(a, s) - c * c))) / rho2
    return [fp, (-c * fp) / r2]
  }
  let f = 0, phi = 0
  for (let k = 0; k <= n; k++) {
    const s = (S * k) / n
    if (k > 0) {
      const s0 = (S * (k - 1)) / n, m = 0.5 * (s0 + s)
      const d0 = deriv(s0), dm = deriv(m), d1 = deriv(s)
      f += ((s - s0) / 6) * (d0[0] + 4 * dm[0] + d1[0])
      phi += ((s - s0) / 6) * (d0[1] + 4 * dm[1] + d1[1])
    }
    const r = a * Math.cosh(s)
    const rh = Math.sqrt(Math.max(0, r * r - c * c))
    for (const [i, sign] of [[n + k, 1], [n - k, -1]] as const) {
      sRow[i] = sign * s; rho[i] = rh; fRow[i] = sign * f; phiRow[i] = sign * phi
    }
  }
  const count = (NU + 1) * (NV + 1)
  const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2)
  for (let i = 0; i <= NV; i++)
    for (let j = 0; j <= NU; j++) {
      const k = i * (NU + 1) + j
      const th = (2 * Math.PI * j) / NU - Math.PI
      const sigma = th + phiRow[i]!
      pos.set([rho[i]! * Math.sin(sigma), fRow[i]! + c * sigma, rho[i]! * Math.cos(sigma)], 3 * k)
      uv.set([j / NU, (sRow[i]! + S) / (2 * S)], 2 * k)
    }
  const idx: number[] = []
  for (let i = 0; i < NV; i++)
    for (let j = 0; j < NU; j++) {
      const q = i * (NU + 1) + j, b = q + 1, cc = q + NU + 1, d = cc + 1
      idx.push(q, b, cc, b, d, cc)
    }
  const geo = new THREE.BufferGeometry()
  geo.setIndex(idx)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  if (c < 1e-9) {
    const nrm = geo.getAttribute('normal').array as Float32Array
    for (let i = 0; i <= NV; i++) {
      const k0 = i * (NU + 1), k1 = k0 + NU
      for (let q = 0; q < 3; q++) {
        const m = 0.5 * (nrm[3 * k0 + q]! + nrm[3 * k1 + q]!)
        nrm[3 * k0 + q] = nrm[3 * k1 + q] = m
      }
    }
  }
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}

// ── the tiling, painted over (s, θ) — the demo's shader, in JavaScript ───────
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

function paint(): THREE.CanvasTexture {
  const W = final() ? 2048 : 512, H = W / 2
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const A = linear(state.fillA), B = linear(state.fillB), Ed = linear(state.edge), G1 = linear(state.geo1), G2 = linear(state.geo2)
  const E = Math.exp(0.5 * L), R2 = Math.sqrt(2)
  const logLambda = 2 * Math.PI * state.a
  const c0 = 1 / Math.tan((12 * Math.PI) / 180), r0 = Math.sqrt(c0 * c0 + 1)
  const geoA: [number, number] = [c0 - r0, c0 + r0], geoB: [number, number] = [0.6, 9]
  // anti-aliasing width in hyperbolic distance ≈ one texel's worth at the waist
  const aa = Math.max((2 * Smax) / H, (2 * Math.PI * state.a) / W)
  const stroke = (d: number, w: number) => 1 - Math.min(1, Math.max(0, (d - (w - aa)) / (2 * aa)))
  const geodesicDist = (zx: number, zy: number, p: number, q: number) => {
    const nx = zx - p, ny = zy, dx = zx - q, dy = zy
    const den = dx * dx + dy * dy
    const wx = (nx * dx + ny * dy) / den, wy = (ny * dx - nx * dy) / den
    return Math.acosh(Math.max(1, Math.hypot(wx, wy) / Math.abs(wy)))
  }
  const orbitDist = (zx: number, zy: number, gq: [number, number]) => {
    let d = 1e6
    for (let n = -8; n <= 8; n++) {
      const k = Math.exp(-n * logLambda)
      d = Math.min(d, geodesicDist(zx * k, zy * k, gq[0], gq[1]))
    }
    return d
  }
  const mix = (c: number[], t: number[], k: number) => c.map((x, i) => x + (t[i]! - x) * k)
  for (let py = 0; py < H; py++) {
    const s = -Smax + (2 * Smax * (1 - (py + 0.5) / H)) // canvas row 0 is uv v = 1
    const ch = Math.cosh(s), th_ = Math.tanh(s)
    for (let px = 0; px < W; px++) {
      const theta = -Math.PI + (2 * Math.PI * (px + 0.5)) / W
      const t = state.a * theta
      const e = Math.exp(t)
      let zx = e * th_, zy = e / ch
      const z0x = zx, z0y = zy
      let tri = 0, pent = 0
      for (let i = 0; i < 80; i++) {
        let moved = false
        if (zx < 0) { zx = -zx; tri++; pent++; moved = true }
        if (zx * zx + zy * zy > E * E) { const k = (E * E) / (zx * zx + zy * zy); zx *= k; zy *= k; tri++; moved = true }
        const dx = zx - 1
        if (dx * dx + zy * zy < 2) { const k = 2 / (dx * dx + zy * zy); zx = 1 + dx * k; zy *= k; tri++; moved = true }
        if (!moved) break
      }
      let col: number[] = pent % 2 ? A : B
      if (tri % 2) col = col.map((x) => x * 0.94)
      const distCircle = (cc: number, r: number) => Math.asinh(Math.abs((zx - cc) ** 2 + zy * zy - r * r) / (2 * r * zy))
      const dm = Math.min(distCircle(0, E), distCircle(1, R2))
      col = mix(col, Ed, 0.22 * stroke(dm, state.hairWidth))
      col = mix(col, Ed, 0.85 * stroke(Math.asinh(Math.abs(zx) / zy), state.edgeWidth))
      if (state.showGeodesics) {
        col = mix(col, G2, stroke(orbitDist(z0x, z0y, geoB), state.geoWidth))
        col = mix(col, G1, stroke(orbitDist(z0x, z0y, geoA), state.geoWidth))
      }
      const o = 4 * (py * W + px)
      img.data[o] = enc(col[0]!); img.data[o + 1] = enc(col[1]!); img.data[o + 2] = enc(col[2]!); img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function rebuild(repaint: boolean): void {
  mesh.geometry.dispose()
  mesh.geometry = geometry(state.a, state.twist)
  if (repaint) {
    mat.map?.dispose()
    mat.map = paint()
  }
  mat.roughness = state.roughness
  mat.clearcoat = state.clearcoat
  mat.needsUpdate = true
  page.changed()
  if (ready) page.groundToFloor()
}

// ── controls ────────────────────────────────────────────────────────────────
let timer: number | undefined
const later = (fn: () => void, ms = 200) => () => {
  if (page.busy()) return
  clearTimeout(timer)
  timer = window.setTimeout(fn, ms)
}
const reshape = later(() => rebuild(true), 250)
const retwist = later(() => rebuild(false), 80)
const repaint = later(() => rebuild(true), 300)

const t = page.panel.tab('Neck')
t.section('Neck')
const aSl = t.slider('Waist size (a)', { min: 0.2, max: 1.4, step: 0.001, value: state.a }, (v) => ((state.a = v), reshape()))
chips(
  t,
  'Tiling closes up',
  [2, 4, 6, 8, 10].map((n) => ({ label: `n = ${n}`, value: n })),
  4,
  (n) => {
    state.a = closingA(n)
    aSl.set(state.a)
    reshape()
  },
)
t.slider('Twist (Bour)', { min: 0, max: 0.95, step: 0.005, value: state.twist }, (v) => ((state.twist = v), retwist()))
t.section('Drawing')
t.toggle('Two geodesics', state.showGeodesics, (v) => ((state.showGeodesics = v), repaint()))
t.slider('Pentagon edge width', { min: 0, max: 0.06, step: 0.001, value: state.edgeWidth }, (v) => ((state.edgeWidth = v), repaint()))
t.slider('Triangle hairline width', { min: 0, max: 0.03, step: 0.0005, value: state.hairWidth }, (v) => ((state.hairWidth = v), repaint()))
t.slider('Geodesic width', { min: 0.005, max: 0.12, step: 0.001, value: state.geoWidth }, (v) => ((state.geoWidth = v), repaint()))
t.section('More')
t.slider('Mesh detail', { min: 0.5, max: 3, step: 0.05, value: state.detail }, (v) => ((state.detail = v), retwist()))
foldLast(t)

const look = page.panel.tab('Look')
look.section('Finish')
look.slider('Roughness', { min: 0, max: 1, step: 0.01, value: state.roughness }, (v) => ((state.roughness = v), retwist()))
look.slider('Clearcoat', { min: 0, max: 1, step: 0.01, value: state.clearcoat }, (v) => ((state.clearcoat = v), retwist()))
colorControls(look, 'Pentagons, one colour', state.fillA, repaint)
colorControls(look, 'Pentagons, other colour', state.fillB, repaint)
colorControls(look, 'Edges', state.edge, repaint)
colorControls(look, 'Geodesic crossing the waist', state.geo1, repaint)
colorControls(look, 'Geodesic turning back', state.geo2, repaint)

page.onQuality(() => rebuild(true))
let ready = false
rebuild(true)
page.finish()
ready = true
page.groundToFloor()

export {}
