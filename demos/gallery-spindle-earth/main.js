/**
 * Spindle Earth — gallery build.
 *
 * The surfaces of revolution with constant curvature K = +1 form a
 * one-parameter family. With s the arc length along the profile,
 *
 *   r(s) = a sin s,     h'(s) = sqrt(1 − a² cos² s).
 *
 *   a < 1  spindle (s ∈ [0, π], cone points at the tips)
 *   a = 1  the round sphere
 *   a > 1  barrel  (s ∈ [s₀, π − s₀], s₀ = arccos(1/a))
 *
 * The metric is ds² + a² sin² s dθ², and the substitution λ = aθ makes it
 * ds² + sin² s dλ², the round metric in colatitude/longitude. So the point
 * (s, θ) of the surface is sent isometrically to colatitude s, longitude
 * λ_c + a(θ − π) of the globe: a spindle carries a wedge of 360a degrees of
 * longitude, a barrel a band of latitude wrapped more than once around. The
 * texture is sampled exactly there, so it is never stretched. Where θ = 0
 * meets θ = 2π the two edges of the wedge are glued, and the map does not
 * match across that meridian unless a = 1; it is drawn as a hairline.
 *
 * `?a=<0.2..1.6>` freezes the shape for stills; `?look=dark` for the dark look.
 */
import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';

import { addBar, addRange, createStage, el, installHouseStyle, lookFromUrl, oklch, palette } from '../_gallery/house.js';
import earthUrl from './earth-4k.jpg';

const params = new URLSearchParams(location.search);
const LOOK = lookFromUrl();
const FROZEN = params.has('a') ? Number(params.get('a')) : null;

const A_MIN = 0.2, A_MAX = 1.6;
const NU = 256, NV = 160;
const CENTER_LON = (18 * Math.PI) / 180; // the wedge is centred on Africa and Europe

installHouseStyle(LOOK);
const P = palette(LOOK);

const { renderer, scene, camera, controls, key, fill, hemi } = createStage({ look: LOOK, fov: 32, position: [0.5, 1.1, 6.5] });
// a sunlit globe: more key, less wrap-around light, so the form reads
key.intensity = 3.4;
key.position.set(-5, 3, 4);
fill.intensity = 0.35;
hemi.intensity = 0.25;
scene.environmentIntensity = 0.3;

// ── geometry: one grid, rewritten in place as a changes ─────────────────────

const count = (NU + 1) * (NV + 1);
const pos = new Float32Array(count * 3);
const nrm = new Float32Array(count * 3);
const tex = new Float32Array(count * 2);
const theta = new Float32Array(count);
for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) theta[i * (NU + 1) + j] = j / NU;

const index = [];
for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
  const a = i * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1;
  index.push(a, c, b, b, c, d);
}

const geometry = new THREE.BufferGeometry();
geometry.setIndex(index);
geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geometry.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
geometry.setAttribute('aTex', new THREE.BufferAttribute(tex, 2));
geometry.setAttribute('aTheta', new THREE.BufferAttribute(theta, 1));

/** Profile rows: s, r, height, and the unit normal (in the meridian plane). */
function setShape(a) {
  const s0 = a <= 1 ? 0 : Math.acos(1 / a);
  const s1 = Math.PI - s0;
  const hp = (s) => Math.sqrt(Math.max(0, 1 - a * a * Math.cos(s) ** 2));

  // cumulative height by Simpson's rule on each row interval
  const S = new Float64Array(NV + 1), H = new Float64Array(NV + 1);
  for (let i = 0; i <= NV; i++) S[i] = s0 + ((s1 - s0) * i) / NV;
  H[0] = 0;
  for (let i = 1; i <= NV; i++) {
    const x0 = S[i - 1], x1 = S[i], m = 0.5 * (x0 + x1);
    H[i] = H[i - 1] + ((x1 - x0) / 6) * (hp(x0) + 4 * hp(m) + hp(x1));
  }
  const total = H[NV];

  for (let i = 0; i <= NV; i++) {
    const s = S[i];
    const r = Math.max(0, a * Math.sin(s));
    const y = total / 2 - H[i];
    const dr = a * Math.cos(s), dh = hp(s);           // unit tangent (dr, −dh)
    const nr = dh, ny = dr;                          // outward normal in the meridian plane
    for (let j = 0; j <= NU; j++) {
      const k = i * (NU + 1) + j;
      const th = (2 * Math.PI * j) / NU;
      const phi = th - Math.PI;                       // θ = π faces the camera
      const cp = Math.cos(phi), sp = Math.sin(phi);
      pos[3 * k] = r * sp; pos[3 * k + 1] = y; pos[3 * k + 2] = r * cp;
      nrm[3 * k] = nr * sp; nrm[3 * k + 1] = ny; nrm[3 * k + 2] = nr * cp;
      // the isometry: colatitude s, longitude λ_c + a(θ − π)
      const lon = CENTER_LON + a * (th - Math.PI);
      tex[2 * k] = 0.5 + lon / (2 * Math.PI);
      tex[2 * k + 1] = 1 - s / Math.PI;
    }
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.normal.needsUpdate = true;
  geometry.attributes.aTex.needsUpdate = true;
  geometry.computeBoundingSphere();
  uniforms.uSeam.value = Math.min(1, Math.abs(a - 1) / 0.03);
}

// ── material: the globe, with glossy oceans and a thin sky at the limb ───────

const earth = new THREE.TextureLoader().load(earthUrl);
earth.colorSpace = THREE.SRGBColorSpace;
earth.wrapS = THREE.RepeatWrapping;
earth.anisotropy = renderer.capabilities.getMaxAnisotropy();

const uniforms = {
  uEarth: { value: earth },
  uSeam: { value: 1 },
  uSeamInk: { value: new THREE.Color(LOOK === 'dark' ? 0xe8e4dc : 0x2c2c2c) },
  uSky: { value: oklch(0.78, 0.09, 235) },
};

const material = new CustomShaderMaterial({
  baseMaterial: THREE.MeshPhysicalMaterial,
  uniforms,
  side: THREE.DoubleSide,
  roughness: 0.8,
  metalness: 0,
  clearcoat: 0.0,
  clearcoatRoughness: 0.35,
  vertexShader: /* glsl */ `
    attribute vec2 aTex;
    attribute float aTheta;
    varying vec2 vTex;
    varying float vTheta;
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      vTex = aTex;
      vTheta = aTheta;
      vN = normalize(normalMatrix * normal);
      vV = -(modelViewMatrix * vec4(position, 1.0)).xyz;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uEarth;
    uniform float uSeam;
    uniform vec3 uSeamInk;
    uniform vec3 uSky;
    varying vec2 vTex;
    varying float vTheta;
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      vec3 c = texture2D(uEarth, vTex).rgb;
      // a touch more depth than the flat scan, before ACES flattens it
      c = pow(c, vec3(1.08)) * 1.12;

      // oceans read as blue-dominant pixels: make them glossier
      float blue = c.b - max(c.r, c.g * 0.92);
      float ocean = smoothstep(0.015, 0.09, blue);
      csm_Roughness = mix(0.85, 0.5, ocean);

      // a thin sky at the limb
      float facing = abs(dot(normalize(vN), normalize(vV)));
      float limb = pow(1.0 - facing, 3.0);
      c = mix(c, uSky, 0.35 * limb);

      // the glued meridian, where the edges of the wedge meet
      float d = min(vTheta, 1.0 - vTheta);
      float px = d / max(fwidth(vTheta), 1e-6);
      float line = (1.0 - smoothstep(0.6, 1.6, px)) * uSeam;
      c = mix(c, uSeamInk, 0.8 * line);

      csm_DiffuseColor = vec4(c, 1.0);
    }
  `,
});

const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

// ── chrome ─────────────────────────────────────────────────────────────────

const bar = addBar();
const play = el('button', 'g-play');
bar.appendChild(play);
bar.appendChild(el('span', 'g-label', 'spindle'));
const range = addRange(bar, { min: A_MIN, max: A_MAX, step: 0.005, value: 0.5, ticks: [1], look: LOOK });
bar.appendChild(el('span', 'g-label', 'barrel'));
bar.appendChild(el('div', 'g-sep'));
const readout = el('span', 'g-readout');
bar.appendChild(readout);

let a = FROZEN ?? 0.45;
let playing = FROZEN === null;

function kind(x) {
  if (Math.abs(x - 1) < 0.0025) return 'sphere';
  return x < 1 ? 'spindle' : 'barrel';
}
function apply(x) {
  a = x;
  setShape(a);
  range.value = String(a);
  const deg = Math.round(360 * a);
  readout.textContent = kind(a) === 'sphere' ? 'a = 1, the sphere' : `a = ${a.toFixed(2)}, ${deg}° of longitude`;
}
function syncPlay() { play.textContent = playing ? '❚❚' : '▶'; }
play.onclick = () => { playing = !playing; syncPlay(); };
range.oninput = () => {
  playing = false; syncPlay();
  let x = Number(range.value);
  if (Math.abs(x - 1) < 0.02) x = 1; // detent at the sphere
  apply(x);
};
syncPlay();
apply(a);

// The sweep: spindle → sphere → barrel and back, resting at each end.
const LO = 0.4, HI = 1.45, HOLD = 1.8, MOVE = 7;
const PERIOD = 2 * (HOLD + MOVE);
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
function sweep(t) {
  const p = t % PERIOD;
  if (p < HOLD) return LO;
  if (p < HOLD + MOVE) return LO + (HI - LO) * ease((p - HOLD) / MOVE);
  if (p < 2 * HOLD + MOVE) return HI;
  return HI - (HI - LO) * ease((p - 2 * HOLD - MOVE) / MOVE);
}
// start part-way in, already moving from spindle towards the sphere
let clock = HOLD + 0.2 * MOVE;
if (FROZEN === null) apply(sweep(clock));

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) { clock += dt; apply(sweep(clock)); }
  controls.update(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
