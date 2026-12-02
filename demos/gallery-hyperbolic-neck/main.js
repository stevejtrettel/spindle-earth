/**
 * Hyperbolic necks — gallery build.
 *
 * The K = −1 surface of revolution with waist radius a has profile
 *
 *   r(s) = a cosh s,     h'(s) = sqrt(1 − a² sinh² s),     |s| ≤ arcsinh(1/a),
 *
 * and metric ds² + a² cosh² s dθ². With t = a(θ − π) this is ds² + cosh² s dt²,
 * the hyperbolic plane in Fermi coordinates about a geodesic (the waist). The
 * map (s, t) ↦ e^t (tanh s, sech s) sends it into the upper half-plane with the
 * waist on the imaginary axis, and θ ↦ θ + 2π becomes the dilation
 * z ↦ e^{2πa} z. Everything drawn on the surface is drawn there.
 *
 * Tiling: the right-angled regular pentagons (side L, cosh L = golden ratio),
 * each cut into its ten (2,4,5) triangles (drawn as hairlines), placed so the
 * waist runs along a line of pentagon edges. Folding into the (2,4,5) triangle
 * counts reflections in its edge-line mirror, which gives the pentagon
 * two-colouring. The symmetries along the waist are the dilations by e^{nL},
 * and the pentagon colouring survives only even n, so the tiling closes up
 * around the neck exactly when 2πa = nL with n even. The slider has a tick at
 * each such a and settles on the nearest one when released; while dragging
 * between them the seam (at the back) shows.
 *
 * Geodesics: two half-plane geodesics, drawn with their whole orbit under the
 * dilation, so on the surface they are honest closed-up curves: one crosses
 * the waist at a shallow angle and winds out, the other approaches the waist
 * and turns back (Clairaut).
 *
 * Twist: Bour's theorem gives, for each pitch c < a, a helicoidal surface
 * isometric to the neck: ρ = sqrt(r² − c²), f' = r sqrt(r²h'² − c²)/ρ²,
 * φ' = −c f'/r², X = (ρ cos σ, f + cσ, ρ sin σ) with σ = θ + φ(s). The same
 * (s, θ) coordinates, so the tiling and geodesics ride along unchanged. The
 * domain shrinks to where r²h'² ≥ c², which for c < a still contains the waist.
 *
 * Profile and Bour formulas are from the spindle-earth demos
 * (hyperbolic-slider-tiling, hyperbolic-slider-bour); the Bour isometry was
 * checked numerically (E = 1, F = 0, G = r²).
 *
 * `?a=<0.25..1.4>&twist=<0..0.95>` freeze a still; `?look=dark`.
 */
import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';

import { addBar, addRange, createStage, el, installHouseStyle, lookFromUrl, makeAutoFrame, oklch, palette } from '../_gallery/house.js';

const params = new URLSearchParams(location.search);
const LOOK = lookFromUrl();
const FROZEN = params.has('twist') || params.has('a');

const L = 2 * Math.acosh(Math.cos(Math.PI / 5) / Math.sin(Math.PI / 4)); // pentagon side
const A_MIN = 0.25, A_MAX = 1.4;
const DETENTS = [2, 4, 6, 8].map((n) => (n * L) / (2 * Math.PI));
const TWIST_MAX = 0.95;
const C_SCALE = (a) => Math.min(a, 0.75); // pitch c = twist · min(a, 0.75): keeps the screw on screen

const NU = 288, NV = 200;

installHouseStyle(LOOK);
const P = palette(LOOK);

const { renderer, scene, camera, controls } = createStage({ look: LOOK, fov: 32, position: [0.8, 2.2, 7.4] });
const framer = makeAutoFrame(camera, controls, renderer.domElement, 1.3);
const radius = () => geometry.boundingSphere.radius + geometry.boundingSphere.center.length();

// ── profile: the neck, or its Bour helicoid ─────────────────────────────────

const g = (a, s) => { const r = a * Math.cosh(s); return r * r * Math.max(0, 1 - a * a * Math.sinh(s) ** 2); };

/** Rows s_i ∈ [−S, S] with ρ, f, φ at each. */
function solveProfile(a, c) {
  const sMax = Math.asinh(1 / a);
  let S = sMax;
  if (c > 1e-9) {
    // outer end: largest s with g(s) ≥ c² (g rises then falls on [0, sMax])
    const sPeak = a >= 1 ? 0 : Math.asinh(Math.sqrt((1 - a * a) / (2 * a * a)));
    let lo = sPeak, hi = sMax;
    for (let i = 0; i < 60; i++) { const m = 0.5 * (lo + hi); if (g(a, m) >= c * c) lo = m; else hi = m; }
    S = lo;
  }
  const n = NV / 2;
  const rows = { S, s: new Float64Array(NV + 1), rho: new Float64Array(NV + 1), f: new Float64Array(NV + 1), phi: new Float64Array(NV + 1) };
  const deriv = (s) => {
    const r = a * Math.cosh(s), r2 = r * r;
    const rho2 = Math.max(1e-12, r2 - c * c);
    const fp = (r * Math.sqrt(Math.max(0, g(a, s) - c * c))) / rho2;
    return [fp, (-c * fp) / r2];
  };
  // integrate outward from the waist (s = 0) with Simpson, then mirror (f, φ odd)
  let f = 0, phi = 0;
  for (let k = 0; k <= n; k++) {
    const s = (S * k) / n;
    if (k > 0) {
      const s0 = (S * (k - 1)) / n, m = 0.5 * (s0 + s);
      const d0 = deriv(s0), dm = deriv(m), d1 = deriv(s);
      f += ((s - s0) / 6) * (d0[0] + 4 * dm[0] + d1[0]);
      phi += ((s - s0) / 6) * (d0[1] + 4 * dm[1] + d1[1]);
    }
    const r = a * Math.cosh(s);
    const rho = Math.sqrt(Math.max(0, r * r - c * c));
    for (const [i, sign] of [[n + k, 1], [n - k, -1]]) {
      rows.s[i] = sign * s; rows.rho[i] = rho; rows.f[i] = sign * f; rows.phi[i] = sign * phi;
    }
  }
  return rows;
}

// ── geometry ────────────────────────────────────────────────────────────────

const count = (NU + 1) * (NV + 1);
const pos = new Float32Array(count * 3);
const st = new Float32Array(count * 2);
const index = [];
for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
  const a = i * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1;
  index.push(a, b, c, b, d, c);
}
const geometry = new THREE.BufferGeometry();
geometry.setIndex(index);
geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geometry.setAttribute('aST', new THREE.BufferAttribute(st, 2));

function rebuild(a, c) {
  const rows = solveProfile(a, c);
  const yMid = 0;
  for (let i = 0; i <= NV; i++) {
    for (let j = 0; j <= NU; j++) {
      const k = i * (NU + 1) + j;
      const th = (2 * Math.PI * j) / NU - Math.PI; // θ − π, so θ = π faces the camera
      const sigma = th + rows.phi[i];
      pos[3 * k] = rows.rho[i] * Math.sin(sigma);
      pos[3 * k + 1] = rows.f[i] + c * sigma - yMid;
      pos[3 * k + 2] = rows.rho[i] * Math.cos(sigma);
      st[2 * k] = rows.s[i];
      st[2 * k + 1] = th;
    }
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.aST.needsUpdate = true;
  geometry.computeVertexNormals();
  if (c < 1e-9) {
    // the surface of revolution closes up: share normals across θ = 0 ≡ 2π
    const nrm = geometry.attributes.normal.array;
    for (let i = 0; i <= NV; i++) {
      const k0 = i * (NU + 1), k1 = k0 + NU;
      for (let q = 0; q < 3; q++) {
        const m = 0.5 * (nrm[3 * k0 + q] + nrm[3 * k1 + q]);
        nrm[3 * k0 + q] = nrm[3 * k1 + q] = m;
      }
    }
    geometry.attributes.normal.needsUpdate = true;
  }
  geometry.computeBoundingSphere();
  uniforms.uA.value = a;
}

// ── material: pentagons and geodesics in the half-plane ─────────────────────

const dark = LOOK === 'dark';
const uniforms = {
  uA: { value: 0.676 },
  uFillA: { value: oklch(dark ? 0.6 : 0.5, 0.12, 252) },
  uFillB: { value: oklch(dark ? 0.86 : 0.94, 0.025, 85) },
  uEdge: { value: oklch(0.28, 0.03, 250) },
  uGeo1: { value: oklch(0.62, 0.2, 32) },
  uGeo2: { value: oklch(0.74, 0.16, 75) },
};

const material = new CustomShaderMaterial({
  baseMaterial: THREE.MeshPhysicalMaterial,
  uniforms,
  side: THREE.DoubleSide,
  roughness: 0.5,
  metalness: 0,
  clearcoat: 0.25,
  clearcoatRoughness: 0.3,
  vertexShader: /* glsl */ `
    attribute vec2 aST;
    varying vec2 vST;
    void main() { vST = aST; }
  `,
  fragmentShader: /* glsl */ `
    uniform float uA;
    uniform vec3 uFillA, uFillB, uEdge, uGeo1, uGeo2;
    varying vec2 vST;

    // Fermi (s, t) about the imaginary axis → upper half-plane
    vec2 fermiToUHP(float s, float t) {
      float e = exp(t), ch = cosh(s);
      return vec2(e * tanh(s), e / ch);
    }

    float geodesicDist(vec2 z, vec2 pq) {           // geodesic with endpoints p < q on ℝ
      vec2 num = z - vec2(pq.x, 0.0), den = z - vec2(pq.y, 0.0);
      z = vec2(dot(num, den), num.y * den.x - num.x * den.y) / dot(den, den);
      return acosh(max(1.0, length(z) / abs(z.y)));
    }
    float distToAxis(vec2 z) { return asinh(abs(z.x) / z.y); }   // to the line x = 0
    float distToCircle(vec2 z, float c, float r) {                  // to the geodesic |z − c| = r
      return asinh(abs(dot(z - vec2(c, 0.0), z - vec2(c, 0.0)) - r * r) / (2.0 * r * z.y));
    }
    vec2 invert(vec2 z, float c, float r) {
      z.x -= c; z *= (r * r) / dot(z, z); z.x += c; return z;
    }

    // ── the (2,4,5) triangle: a tenth of a right-angled regular pentagon ──
    // m1: x = 0 (a line of pentagon edges; the waist)          keep x > 0
    // m2: |z| = e^{L/2} (perpendicular bisector of that edge)  keep inside
    // m3: |z − 1| = √2 (through the vertex i at 45°, and the centre)  keep outside
    // Folding in counts all reflections (triangle parity) and the m1 ones
    // (pentagon parity, a homomorphism since every corner angle is π/even in m1).
    vec2 fold(vec2 z, float E, out float triPar, out float pentPar) {
      triPar = 0.0; pentPar = 0.0;
      for (int i = 0; i < 80; i++) {
        bool moved = false;
        if (z.x < 0.0) { z.x = -z.x; triPar += 1.0; pentPar += 1.0; moved = true; }
        if (dot(z, z) > E * E) { z = invert(z, 0.0, E); triPar += 1.0; moved = true; }
        vec2 d = z - vec2(1.0, 0.0);
        if (dot(d, d) < 2.0) { z = invert(z, 1.0, sqrt(2.0)); triPar += 1.0; moved = true; }
        if (!moved) break;
      }
      triPar = mod(triPar, 2.0); pentPar = mod(pentPar, 2.0);
      return z;
    }

    // distance to a geodesic and all its translates under z ↦ λⁿ z
    float orbitDist(vec2 z, vec2 g, float logLambda) {
      float d = 1e6;
      for (int n = -8; n <= 8; n++) {
        d = min(d, geodesicDist(z * exp(-float(n) * logLambda), g));
      }
      return d;
    }

    float stroke(float d, float w) {
      float aa = max(fwidth(d), 1e-5);
      return 1.0 - smoothstep(w - aa, w + aa, d);
    }

    void main() {
      float s = vST.x, t = uA * vST.y;
      vec2 z = fermiToUHP(s, t);

      float L = 2.0 * acosh(cos(PI / 5.0) / sin(PI / 4.0));
      float triPar, pentPar;
      vec2 w = fold(z, exp(0.5 * L), triPar, pentPar);
      vec3 col = pentPar > 0.5 ? uFillA : uFillB;
      col *= triPar > 0.5 ? 0.94 : 1.0;

      // the ten-triangle subdivision as hairlines, the pentagon edges drawn
      float dm = min(distToCircle(w, 0.0, exp(0.5 * L)), distToCircle(w, 1.0, sqrt(2.0)));
      col = mix(col, uEdge, 0.22 * stroke(dm, 0.006));
      col = mix(col, uEdge, 0.85 * stroke(distToAxis(w), 0.018));

      float logLambda = 2.0 * PI * uA;
      // crosses the waist at 12°: centre cot(12°) on the real axis, through i
      float c0 = 1.0 / tan(radians(12.0)), r0 = sqrt(c0 * c0 + 1.0);
      float d1 = orbitDist(z, vec2(c0 - r0, c0 + r0), logLambda);
      // misses the waist and turns back
      float d2 = orbitDist(z, vec2(0.6, 9.0), logLambda);
      col = mix(col, uGeo2, stroke(d2, 0.04));
      col = mix(col, uGeo1, stroke(d1, 0.04));

      csm_DiffuseColor = vec4(col, 1.0);
    }
  `,
});

scene.add(new THREE.Mesh(geometry, material));

// ── chrome ─────────────────────────────────────────────────────────────────

const bar = addBar();
bar.appendChild(el('span', 'g-label', 'waist'));
const rangeA = addRange(bar, { min: A_MIN, max: A_MAX, step: 0.002, value: 0.676, ticks: DETENTS, look: LOOK });
const readout = el('span', 'g-readout');
readout.style.minWidth = '4.2em';
bar.appendChild(readout);
bar.appendChild(el('div', 'g-sep'));
const play = el('button', 'g-play');
bar.appendChild(play);
bar.appendChild(el('span', 'g-label', 'twist'));
const rangeT = addRange(bar, { min: 0, max: TWIST_MAX, step: 0.002, value: 0, look: LOOK });
rangeT.style.width = '120px';

let a = Number(params.get('a') ?? DETENTS[1]);
let twist = Number(params.get('twist') ?? 0);
let playing = !FROZEN;

function apply() {
  rebuild(a, twist * C_SCALE(a));
  rangeA.value = String(a);
  rangeT.value = String(twist);
  readout.textContent = `a = ${a.toFixed(2)}`;
}
function syncPlay() { play.textContent = playing ? '❚❚' : '▶'; }
play.onclick = () => { playing = !playing; syncPlay(); };
rangeA.oninput = () => { a = Number(rangeA.value); apply(); };
rangeA.onchange = () => {
  // settle on the nearest width where the tiling closes up
  a = DETENTS.reduce((best, d) => (Math.abs(d - a) < Math.abs(best - a) ? d : best), DETENTS[0]);
  apply();
};
rangeT.oninput = () => { playing = false; syncPlay(); twist = Number(rangeT.value); apply(); };
syncPlay();
apply();

// Twist animation: rest as a neck, wind up into a screw, rest, unwind.
const HOLD = 2.2, MOVE = 6;
const PERIOD = 2 * (HOLD + MOVE);
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
function twistAt(t) {
  const p = t % PERIOD, top = 0.85;
  if (p < HOLD) return 0;
  if (p < HOLD + MOVE) return top * ease((p - HOLD) / MOVE);
  if (p < 2 * HOLD + MOVE) return top;
  return top * (1 - ease((p - 2 * HOLD - MOVE) / MOVE));
}
let clock = HOLD + 0.45 * MOVE;
if (playing) { twist = twistAt(clock); apply(); }
framer.snap(radius());

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) { clock += dt; twist = twistAt(clock); apply(); }
  framer.update(radius(), dt);
  controls.update(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
