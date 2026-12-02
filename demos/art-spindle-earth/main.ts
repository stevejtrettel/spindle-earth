/**
 * art-spindle-earth — the constant-curvature +1 surfaces of revolution, wrapped
 * in the Earth, as a path-traced still (one surface, or spindle / sphere /
 * barrel side by side).
 *
 * Geometry and texture map exactly as demos/gallery-spindle-earth: profile
 * r(s) = a sin s, h'(s) = sqrt(1 − a² cos² s), and the point (s, θ) is sent
 * isometrically to colatitude s, longitude λ_c + a(θ − π), so the Earth is
 * never stretched. For the path tracer, the demo's shader effects become:
 * oceans glossier through a roughness map computed from the Earth image, and
 * the glued meridian (where the wedge's edges meet, unless a = 1) as a thin
 * tube. Page shell from the math-art kit.
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { type LCH, colorControls, oklchHex } from 'math-art-kit/color'
import { chips, foldLast } from 'math-art-kit/render-panel'

import earthUrl from '../gallery-spindle-earth/earth-4k.jpg'

type Layout = 'one' | 'three'

const state = {
  layout: 'three' as Layout,
  a: 0.5,
  /** The three of the triptych: spindle, sphere, barrel. */
  trio: [0.45, 1, 1.4] as [number, number, number],
  spacing: 0.35,
  centerLon: 18,
  seam: true,
  seamWidth: 0.008,
  seamColor: [0.25, 0.02, 260] as LCH,
  land: 0.85,
  ocean: 0.35,
  clearcoat: 0.15,
  detail: 1,
}

const page = createArtPage({
  title: 'Spindle Earth',
  fileName: () => (state.layout === 'one' ? `spindle-earth-a${state.a.toFixed(2).replace('.', '_')}` : 'spindle-earth-trio'),
})
const content = new THREE.Group()
page.stage.add(content)

// ── materials ───────────────────────────────────────────────────────────────
const earthMat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
const seamMat = new THREE.MeshPhysicalMaterial({ roughness: 0.4 })
let earthImage: HTMLImageElement | null = null

new THREE.TextureLoader().load(earthUrl, (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 8
  earthMat.map = tex
  earthImage = tex.image as HTMLImageElement
  roughnessMap()
  page.changed()
})

/** Oceans (blue-dominant pixels) glossy, land matte: three reads roughness from the green channel. */
function roughnessMap(): void {
  if (!earthImage) return
  const W = 2048, H = 1024
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(earthImage, 0, 0, W, H)
  const img = ctx.getImageData(0, 0, W, H)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]! / 255, g = d[i + 1]! / 255, b = d[i + 2]! / 255
    const blue = b - Math.max(r, g * 0.92)
    const ocean = Math.min(1, Math.max(0, (blue - 0.015) / (0.09 - 0.015)))
    const rough = state.land + (state.ocean - state.land) * ocean * ocean * (3 - 2 * ocean)
    const v = Math.round(255 * rough)
    d[i] = d[i + 1] = d[i + 2] = v
    d[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  earthMat.roughnessMap?.dispose()
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  earthMat.roughnessMap = tex
  earthMat.roughness = 1
  earthMat.needsUpdate = true
  page.changed()
}

// ── one surface ─────────────────────────────────────────────────────────────
const final = () => page.quality() === 'final'
function surface(a: number): THREE.Group {
  const d = final() ? state.detail : 0.35 * state.detail
  const NU = Math.round(256 * d), NV = Math.round(160 * d)
  const s0 = a <= 1 ? 0 : Math.acos(1 / a)
  const s1 = Math.PI - s0
  const hp = (s: number) => Math.sqrt(Math.max(0, 1 - a * a * Math.cos(s) ** 2))
  const S = new Float64Array(NV + 1), Hh = new Float64Array(NV + 1)
  for (let i = 0; i <= NV; i++) S[i] = s0 + ((s1 - s0) * i) / NV
  for (let i = 1; i <= NV; i++) {
    const x0 = S[i - 1]!, x1 = S[i]!, m = 0.5 * (x0 + x1)
    Hh[i] = Hh[i - 1]! + ((x1 - x0) / 6) * (hp(x0) + 4 * hp(m) + hp(x1))
  }
  const total = Hh[NV]!
  const count = (NU + 1) * (NV + 1)
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), uv = new Float32Array(count * 2)
  const lonC = (state.centerLon * Math.PI) / 180
  const seamPts: THREE.Vector3[] = []
  for (let i = 0; i <= NV; i++) {
    const s = S[i]!
    const r = Math.max(0, a * Math.sin(s))
    const y = total / 2 - Hh[i]!
    const nr = hp(s), ny = a * Math.cos(s)
    for (let j = 0; j <= NU; j++) {
      const k = i * (NU + 1) + j
      const th = (2 * Math.PI * j) / NU
      const phi = th - Math.PI
      const cp = Math.cos(phi), sp = Math.sin(phi)
      pos.set([r * sp, y, r * cp], 3 * k)
      nrm.set([nr * sp, ny, nr * cp], 3 * k)
      const lon = lonC + a * (th - Math.PI)
      uv.set([0.5 + lon / (2 * Math.PI), 1 - s / Math.PI], 2 * k)
    }
    seamPts.push(new THREE.Vector3(0, y, -r)) // θ = 0, the glued meridian (at the back)
  }
  const idx: number[] = []
  for (let i = 0; i < NV; i++)
    for (let j = 0; j < NU; j++) {
      const q = i * (NU + 1) + j, b = q + 1, c = q + NU + 1, d = c + 1
      idx.push(q, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const group = new THREE.Group()
  const mesh = new THREE.Mesh(g, earthMat)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  if (state.seam && Math.abs(a - 1) > 0.01) {
    const curve = new THREE.CatmullRomCurve3(seamPts)
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, NV * 2, state.seamWidth, 10, false), seamMat)
    tube.castShadow = true
    group.add(tube)
  }
  return group
}

function rebuild(): void {
  content.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
  content.clear()
  const as = state.layout === 'one' ? [state.a] : state.trio
  const groups = as.map((a) => surface(a))
  // lay them out in a row, each centred, with gaps proportional to their widths
  const widths = groups.map((g) => new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).x)
  const total = widths.reduce((x, y) => x + y, 0) + state.spacing * (groups.length - 1)
  let x = -total / 2
  groups.forEach((g, i) => {
    g.position.x = x + widths[i]! / 2
    x += widths[i]! + state.spacing
    g.position.y = -new THREE.Box3().setFromObject(g).min.y // every surface rests on the same floor
    content.add(g)
  })
  seamMat.color.set(oklchHex(state.seamColor))
  earthMat.clearcoat = state.clearcoat
  page.changed()
  if (ready) page.groundToFloor()
}

// ── controls ────────────────────────────────────────────────────────────────
let timer: number | undefined
const later = (fn: () => void, ms = 120) => () => {
  if (page.busy()) return
  clearTimeout(timer)
  timer = window.setTimeout(fn, ms)
}
const regeo = later(rebuild)
const rerough = later(roughnessMap, 200)

const t = page.panel.tab('Surfaces')
function buildTab(): void {
  t.page.replaceChildren()
  t.section('Layout')
  chips(t, '', [{ label: 'One surface', value: 'one' as Layout }, { label: 'Spindle · sphere · barrel', value: 'three' as Layout }], state.layout, (v) => {
    state.layout = v
    regeo()
    buildTab()
  })
  if (state.layout === 'one') {
    t.slider('Shape (a): spindle < 1 < barrel', { min: 0.2, max: 1.6, step: 0.005, value: state.a }, (v) => ((state.a = v), regeo()))
  } else {
    t.slider('Spindle (a)', { min: 0.2, max: 0.95, step: 0.005, value: state.trio[0] }, (v) => ((state.trio[0] = v), regeo()))
    t.slider('Middle (a)', { min: 0.2, max: 1.6, step: 0.005, value: state.trio[1] }, (v) => ((state.trio[1] = v), regeo()))
    t.slider('Barrel (a)', { min: 1.05, max: 1.6, step: 0.005, value: state.trio[2] }, (v) => ((state.trio[2] = v), regeo()))
    t.slider('Space between', { min: 0, max: 1.5, step: 0.01, value: state.spacing }, (v) => ((state.spacing = v), regeo()))
  }
  t.slider('Longitude at the centre (°)', { min: -180, max: 180, step: 1, value: state.centerLon }, (v) => ((state.centerLon = v), regeo()))
  t.section('Glued meridian')
  t.toggle('Show it as a thin line', state.seam, (v) => ((state.seam = v), regeo()))
  t.slider('Line thickness', { min: 0.002, max: 0.04, step: 0.001, value: state.seamWidth }, (v) => ((state.seamWidth = v), regeo()))
  t.section('More')
  t.slider('Mesh detail', { min: 0.5, max: 3, step: 0.05, value: state.detail }, (v) => ((state.detail = v), regeo()))
  foldLast(t)
}
buildTab()

const look = page.panel.tab('Look')
look.section('Surface')
look.slider('Land roughness', { min: 0, max: 1, step: 0.01, value: state.land }, (v) => ((state.land = v), rerough()))
look.slider('Ocean roughness', { min: 0, max: 1, step: 0.01, value: state.ocean }, (v) => ((state.ocean = v), rerough()))
look.slider('Clearcoat', { min: 0, max: 1, step: 0.01, value: state.clearcoat }, (v) => ((state.clearcoat = v), regeo()))
colorControls(look, 'Meridian line colour', state.seamColor, regeo)

page.onQuality(() => rebuild())
let ready = false
rebuild()
page.finish()
ready = true
page.groundToFloor()

export {}
