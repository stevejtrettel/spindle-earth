/**
 * A pseudosphere in every geometry — gallery build.
 *
 * Ported from SurfacesOfRevolution/demos/tiled-pseudosphere (joint work with
 * Fabian Lander; the profile curves, the H³ and S³ projection pipelines and the
 * (2,3,7) tiling shader are from there).
 *
 * The pseudosphere (curvature −1) is a surface of revolution in a space of
 * constant sectional curvature K. In every case it is parametrised by (θ, u)
 * with induced metric (dθ² + du²)/u², the upper half-plane metric, so the same
 * (2,3,7) tiling of the half-plane is painted on for every K. Profiles (r is
 * ambient distance to the axis, h is position along it):
 *
 *   K = −k² < 0:  r = arcsinh(k/u)/k,     h' = sqrt(u² + k² − 1)/(u² + k²),   u ≥ sqrt(1 − k²)
 *   K = 0:        r = 1/u,                h' = sqrt(u² − 1)/u²,               u ≥ 1
 *   K = 1/R² > 0: r = R arcsin(1/(Ru)),   h' = R sqrt(R²u² − 1 − R²)/(R²u² − 1), u ≥ sqrt(1 + K)
 *
 * Display: H³ in the Poincaré ball (upper half-space, then the Cayley map),
 * scaled by 2/k so it tends to ℝ³ as K → 0⁻; S³ by stereographic projection
 * from a point off the surface, recentred and scaled uniformly by 1/sqrt(1+K)
 * (a similarity, so shapes are honest). For K > 0 the profile is first slid
 * along the core geodesic by ln(u_min), the intrinsic length of the missing
 * piece, so the trumpet edge stays put as the cut-off grows.
 *
 * The rim u = u_min is where the embedding stops: for K > 0 it climbs, so less
 * of the pseudosphere fits; for K ≤ −1 it reaches u = 0 and the flare runs out
 * to the sphere at infinity. The inset shows the half-plane strip and the cut.
 *
 * The (2,3,7) tiling is not invariant under θ ↦ θ + 2π (the group has no
 * parabolic elements), so it cannot close up around the pseudosphere: there is
 * a seam at θ = 0, drawn as a hairline.
 *
 * `?K=<−3..3>` freezes a still; `?look=dark`.
 */
import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';

import { addBar, addRange, createStage, el, installHouseStyle, lookFromUrl, makeAutoFrame, oklch, palette } from '../_gallery/house.js';

const params = new URLSearchParams(location.search);
const LOOK = lookFromUrl();
const FROZEN = params.has('K') ? Number(params.get('K')) : null;
const dark = LOOK === 'dark';

const K_MIN = -3, K_MAX = 3;
const U_MAX = 40, U_FLOOR = 0.02;
const NU = 192, NV = 420;

installHouseStyle(LOOK);
const P = palette(LOOK);

const { renderer, scene, camera, controls } = createStage({ look: LOOK, fov: 32, position: [1.2, 2.4, 9] });
const framer = makeAutoFrame(camera, controls, renderer.domElement, 1.2);

// exact (2,3,7) triangle: mirrors x = 0, |z| = 1, and |z − c| = r with
// c = −r/2 (angle π/3 with x = 0) and angle π/7 with the unit circle
const C7 = Math.cos(Math.PI / 7);
const R237 = (2 * C7 + Math.sqrt(4 * C7 * C7 - 3)) / 1.5;
const TRI = new THREE.Vector2(-R237 / 2, R237);

// ── profile ─────────────────────────────────────────────────────────────────

function uMinFor(K) {
  if (K < 0) return Math.max(U_FLOOR, Math.sqrt(Math.max(0, 1 + K))) + 1e-3;
  return Math.sqrt(1 + K) + 1e-3;
}

function profileFns(K) {
  if (K < -1e-6) {
    const k = Math.sqrt(-K), k2 = k * k;
    return { r: (u) => Math.asinh(k / u) / k, hp: (u) => Math.sqrt(Math.max(0, u * u + k2 - 1)) / (u * u + k2) };
  }
  if (K > 1e-6) {
    const R = 1 / Math.sqrt(K), R2 = R * R;
    return { r: (u) => R * Math.asin(Math.min(1, 1 / (R * u))), hp: (u) => (R * Math.sqrt(Math.max(0, R2 * u * u - 1 - R2))) / (R2 * u * u - 1) };
  }
  return { r: (u) => 1 / u, hp: (u) => Math.sqrt(Math.max(0, u * u - 1)) / (u * u) };
}

/** Embed (r, h, θ) in the space of curvature K and project to the screen. */
function embed(K, r, h, th, out) {
  if (K < -1e-6) {
    const k = Math.sqrt(-K);
    const ekh = Math.exp(k * h), t = Math.tanh(k * r);
    const x = ekh * t * Math.cos(th), y = ekh * t * Math.sin(th), z = ekh / Math.cosh(k * r);
    const rr = x * x + y * y;
    const den = (k / 2) * (rr + (z + 1) * (z + 1));
    out[0] = (2 * y) / den; out[1] = (rr + z * z - 1) / den; out[2] = (2 * x) / den;
  } else if (K > 1e-6) {
    const R = 1 / Math.sqrt(K);
    const cr = Math.cos(r / R), sr = Math.sin(r / R), ch = Math.cos(h / R), sh = Math.sin(h / R);
    const den = R - R * sr * Math.sin(th);
    const s = R / Math.sqrt(R * R + 1);
    out[0] = ((R * R * cr * ch) / den - R) * s; out[1] = ((R * R * cr * sh) / den) * s; out[2] = ((R * R * sr * Math.cos(th)) / den) * s;
  } else {
    out[0] = r * Math.sin(th); out[1] = h; out[2] = r * Math.cos(th);
  }
}

// ── geometry ────────────────────────────────────────────────────────────────

const count = (NU + 1) * (NV + 1);
const pos = new Float32Array(count * 3);
const zAttr = new Float32Array(count * 2);
const index = [];
for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
  const a = i * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1;
  index.push(a, b, c, b, d, c);
}
const geometry = new THREE.BufferGeometry();
geometry.setIndex(index);
geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geometry.setAttribute('aZ', new THREE.BufferAttribute(zAttr, 2));

const tmp = [0, 0, 0];
function rebuild(K) {
  const uMin = uMinFor(K);
  const { r, hp } = profileFns(K);
  const hOffset = K >= 0 ? Math.log(uMin) : 0;
  const U = new Float64Array(NV + 1), H = new Float64Array(NV + 1);
  for (let i = 0; i <= NV; i++) U[i] = uMin * Math.pow(U_MAX / uMin, i / NV);
  H[0] = 0;
  for (let i = 1; i <= NV; i++) {
    // Simpson in log u (du = u dℓ), which keeps the sqrt edge at u_min tame
    const l0 = Math.log(U[i - 1]), l1 = Math.log(U[i]), lm = 0.5 * (l0 + l1);
    const f = (l) => { const u = Math.exp(l); return hp(u) * u; };
    H[i] = H[i - 1] + ((l1 - l0) / 6) * (f(l0) + 4 * f(lm) + f(l1));
  }
  for (let i = 0; i <= NV; i++) {
    const ri = r(U[i]), hi = H[i] + hOffset;
    for (let j = 0; j <= NU; j++) {
      const k = i * (NU + 1) + j;
      const th = (2 * Math.PI * j) / NU;
      embed(K, ri, hi, th + Math.PI, tmp); // θ = 0, the seam, at the back
      pos[3 * k] = tmp[0]; pos[3 * k + 1] = tmp[1]; pos[3 * k + 2] = tmp[2];
      zAttr[2 * k] = th; zAttr[2 * k + 1] = U[i];
    }
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.aZ.needsUpdate = true;
  geometry.computeVertexNormals();
  const nrm = geometry.attributes.normal.array;
  for (let i = 0; i <= NV; i++) {
    const k0 = i * (NU + 1), k1 = k0 + NU;
    for (let q = 0; q < 3; q++) { const m = 0.5 * (nrm[3 * k0 + q] + nrm[3 * k1 + q]); nrm[3 * k0 + q] = nrm[3 * k1 + q] = m; }
  }
  geometry.attributes.normal.needsUpdate = true;
  geometry.computeBoundingSphere();

  uniforms.uUMin.value = uMin;
  const ink = inksFor(K);
  uniforms.uFillA.value.copy(ink.a);
  uniforms.uFillB.value.copy(ink.b);
  panelUniforms.uUMin.value = uMin;

  // the Poincaré ball's boundary sphere, for K < 0
  if (K < -1e-6) {
    const k = Math.sqrt(-K);
    ball.visible = true;
    ball.scale.setScalar(2 / k);
    ballMat.uniforms.uFade.value = THREE.MathUtils.clamp((7 - 2 / k) / 3, 0, 1);
  } else ball.visible = false;
}

// inks drift with the ambient curvature: teal-blue in H³, steel blue in ℝ³, plum in S³
function inksFor(K) {
  const x = THREE.MathUtils.clamp(K / 3, -1, 1);
  const hue = x < 0 ? 252 + 50 * x : 252 + 45 * x;
  return { a: oklch(dark ? 0.6 : 0.5, 0.15, hue), b: oklch(dark ? 0.86 : 0.94, 0.03, hue + 40) };
}

// ── the tiling shader (shared by the surface and the inset) ──────────────────

const TILING_GLSL = /* glsl */ `
  uniform vec2 uTri;           // (centre, radius) of the third mirror
  uniform vec3 uFillA, uFillB, uEdge;

  vec2 invert(vec2 z, float c, float r) { z.x -= c; z *= (r * r) / dot(z, z); z.x += c; return z; }
  float distToCircle(vec2 z, float c, float r) {
    vec2 d = z - vec2(c, 0.0);
    return asinh(abs(dot(d, d) - r * r) / (2.0 * r * z.y));
  }

  // fold into the (2,3,7) triangle: x > 0, outside |z| = 1, inside |z − c| = r
  vec2 fold237(vec2 z, out float parity) {
    parity = 0.0;
    for (int i = 0; i < 300; i++) {
      bool moved = false;
      if (z.x < 0.0) { z.x = -z.x; parity += 1.0; moved = true; }
      if (dot(z, z) < 1.0) { z = invert(z, 0.0, 1.0); parity += 1.0; moved = true; }
      vec2 d = z - vec2(uTri.x, 0.0);
      if (dot(d, d) > uTri.y * uTri.y) { z = invert(z, uTri.x, uTri.y); parity += 1.0; moved = true; }
      if (!moved) break;
    }
    parity = mod(parity, 2.0);
    return z;
  }

  vec3 tiling(vec2 z) {
    float parity;
    vec2 w = fold237(z, parity);
    vec3 col = parity > 0.5 ? uFillA : uFillB;
    float de = min(asinh(abs(w.x) / w.y), min(distToCircle(w, 0.0, 1.0), distToCircle(w, uTri.x, uTri.y)));
    float aa = max(fwidth(de), 1e-5);
    col = mix(col, uEdge, 0.55 * (1.0 - smoothstep(0.012 - aa, 0.012 + aa, de)));
    // where tiles shrink below a few pixels, settle to their average
    float px = length(fwidth(z)) / z.y;
    col = mix(col, 0.5 * (uFillA + uFillB), smoothstep(0.03, 0.12, px));
    return col;
  }
`;

const uniforms = {
  uTri: { value: TRI },
  uFillA: { value: new THREE.Color() },
  uFillB: { value: new THREE.Color() },
  uEdge: { value: oklch(0.25, 0.03, 250) },
  uUMin: { value: 1 },
  uSeamInk: { value: new THREE.Color(dark ? 0xe8e4dc : 0x2c2c2c) },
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
    attribute vec2 aZ;
    varying vec2 vZ;
    void main() { vZ = aZ; }
  `,
  fragmentShader: TILING_GLSL + /* glsl */ `
    uniform vec3 uSeamInk;
    varying vec2 vZ;
    void main() {
      vec3 col = tiling(vZ);
      // the seam θ = 0 ≡ 2π, where the tiling does not match
      float d = min(vZ.x, 2.0 * PI - vZ.x);
      float line = 1.0 - smoothstep(0.6, 1.6, d / max(fwidth(vZ.x), 1e-6));
      col = mix(col, uSeamInk, 0.7 * line);
      csm_DiffuseColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(geometry, material));

// the ball's boundary: a faint rim, transparent face-on
const ballMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uInk: { value: new THREE.Color(dark ? 0xd5d3cf : 0x3d5a80) }, uFade: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec3 vN; varying vec3 vV;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uInk; uniform float uFade;
    varying vec3 vN; varying vec3 vV;
    void main() {
      float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
      gl_FragColor = vec4(uInk, uFade * (0.03 + 0.4 * pow(f, 3.0)));
    }
  `,
});
const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), ballMat);
ball.renderOrder = 2;
scene.add(ball);

// ── inset: the half-plane strip, with the part that embeds ───────────────────

const PANEL_YMAX = 2 * Math.PI * 1.25;
const panelUniforms = {
  uTri: uniforms.uTri,
  uFillA: uniforms.uFillA,
  uFillB: uniforms.uFillB,
  uEdge: uniforms.uEdge,
  uUMin: { value: 1 },
  uYMax: { value: PANEL_YMAX },
  uShade: { value: new THREE.Color(P.bg) },
  uLine: { value: new THREE.Color(P.ink) },
};
const panelScene = new THREE.Scene();
const panelCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
panelScene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), new THREE.ShaderMaterial({
  uniforms: panelUniforms,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: '#define PI 3.141592653589793\n' + TILING_GLSL + /* glsl */ `
    uniform float uUMin, uYMax;
    uniform vec3 uShade, uLine;
    varying vec2 vUv;
    void main() {
      vec2 z = vec2(vUv.x * 2.0 * PI, max(1e-3, vUv.y * uYMax));
      vec3 col = tiling(z);
      if (z.y < uUMin) col = mix(col, uShade, 0.72);
      float px = abs(z.y - uUMin) / max(fwidth(z.y), 1e-6);
      col = mix(col, uLine, 1.0 - smoothstep(0.5, 1.5, px));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
})));

const card = el('div', 'ps-card');
card.innerHTML = '<span>the half-plane</span>';
document.body.appendChild(card);
const css = document.createElement('style');
css.textContent = `
  .ps-card { position: fixed; right: 28px; top: 24px; width: 150px; height: 214px; border-radius: 10px; box-sizing: border-box; pointer-events: none; border: 1px solid ${P.border}; }
  .ps-card span { position: absolute; left: 0; right: 0; bottom: -22px; text-align: center; font: italic 14px/1 'EB Garamond', Georgia, serif; color: ${P.secondary}; }
  @media (max-width: 640px) { .ps-card { display: none; } }
`;
document.head.appendChild(css);

function renderPanel() {
  if (window.innerWidth <= 640) return;
  const r = card.getBoundingClientRect();
  const inset = 6;
  const x = r.left + inset, w = r.width - 2 * inset, h = r.height - 2 * inset;
  const y = window.innerHeight - r.bottom + inset;
  renderer.setScissorTest(true);
  renderer.setScissor(x, y, w, h);
  renderer.setViewport(x, y, w, h);
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(panelScene, panelCam);
  renderer.autoClear = true;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
}

// ── chrome ─────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play');
bar.appendChild(play);
bar.appendChild(el('span', 'g-label', 'H³'));
const range = addRange(bar, { min: K_MIN, max: K_MAX, step: 0.01, value: 0, ticks: [0], look: LOOK });
bar.appendChild(el('span', 'g-label', 'S³'));
bar.appendChild(el('div', 'g-sep'));
const readout = el('span', 'g-readout');
readout.style.minWidth = '9.5em';
bar.appendChild(readout);

let K = FROZEN ?? 0;
let playing = FROZEN === null;

function apply(x) {
  K = x;
  rebuild(K);
  range.value = String(K);
  const where = Math.abs(K) < 1e-6 ? 'Euclidean space' : K < 0 ? 'hyperbolic space' : 'the 3-sphere';
  const num = Math.abs(K) < 1e-6 ? '0' : (K < 0 ? '−' : '') + Math.abs(K).toFixed(2);
  readout.textContent = `K = ${num}, ${where}`;
}
function syncPlay() { play.textContent = playing ? '❚❚' : '▶'; }
play.onclick = () => { playing = !playing; syncPlay(); };
range.oninput = () => {
  playing = false; syncPlay();
  let x = Number(range.value);
  if (Math.abs(x) < 0.06) x = 0;
  apply(x);
};
syncPlay();

// The sweep: rest in ℝ³, out to H³, back through ℝ³, out to S³, back.
const LEG = 7, REST = 1.6;
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
const STOPS = [0, -2.2, 0, 2.2];
function sweep(t) {
  const p = t % (STOPS.length * (LEG + REST));
  const i = Math.floor(p / (LEG + REST)), q = p - i * (LEG + REST);
  const from = STOPS[i], to = STOPS[(i + 1) % STOPS.length];
  return q < REST ? from : from + (to - from) * ease((q - REST) / LEG);
}
let clock = REST + 0.6 * LEG;
apply(playing ? sweep(clock) : K);
framer.snap(radius());
controls.target.copy(center());

// frame the surface, and the ball too once it is close enough to matter
var frameSphere;
function framing() {
  frameSphere = geometry.boundingSphere.clone();
  if (ball.visible && ball.scale.x < 2.2 * frameSphere.radius) frameSphere.union(new THREE.Sphere(new THREE.Vector3(), ball.scale.x));
  return frameSphere;
}
function radius() { return framing().radius; }
// aim a little below centre, so the object sits clear of the control bar
function center() { const f = framing(); return f.center.clone().add(new THREE.Vector3(0, -0.07 * f.radius, 0)); }

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) { clock += dt; apply(sweep(clock)); }
  // follow the surface's centre and size as it moves between geometries
  const c = center();
  const shift = c.clone().sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 2.5));
  controls.target.add(shift);
  camera.position.add(shift);
  framer.update(radius(), dt);
  controls.update(dt);
  renderer.render(scene, camera);
  renderPanel();
}
requestAnimationFrame(frame);
