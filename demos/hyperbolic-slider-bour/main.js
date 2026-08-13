/**
 * Hyperbolic surface — Bour's isometric deformation
 *
 * Starts from the K = -1 surface of revolution with profile
 *   r(s) = a cosh(s),  h'(s) = sqrt(1 - a² sinh²(s))
 * and continuously deforms it into a helicoidal surface with pitch c,
 * preserving the intrinsic metric (and therefore K = -1).
 *
 * Bour's theorem gives the isometric helicoidal surface:
 *   ρ(s) = sqrt(r(s)² - c²)
 *   f'(s) = r · sqrt(r²h'² - c²) / ρ²
 *   φ'(s) = -c · f'(s) / r²
 *   X(θ,s) = (ρ cos(θ+φ), f + c(θ+φ), -ρ sin(θ+φ))
 *
 * The constraint r²h'² ≥ c² restricts the domain. The function
 * g(s) = r²h'² peaks at an interior point, so the valid domain is:
 *   c ≤ a:  s ∈ [-s₂, s₂]     (full tube including waist)
 *   c > a:  s ∈ [s₁, s₂]       (annular strip, waist excluded)
 *
 * The maximum pitch is c_max = (a²+1)/2  (for a ≤ 1) or a (for a > 1).
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { SurfaceMesh } from '@/surfaces/SurfaceMesh.js';
import { NumericalCurve } from '@/curves/NumericalCurve.js';
import { Slider } from '@/ui/Slider.js';

import pentagonFrag from './shaders/pentagon.frag.glsl?raw';

// --- Scene setup ---

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 2, 5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Lighting ---

const light = new THREE.DirectionalLight(0xffffff, 5);
light.position.set(5, Math.tan(20 * Math.PI / 180) * 5, 0);
scene.add(light);
scene.add(new THREE.AmbientLight(0xffffff, 0.5));

// --- Background ---

scene.background = new THREE.Color(0x0a0a1a);

// --- Profile helpers ---

// g(s) = r(s)²h'(s)² — the Bour constraint function
function gFunc(a, s) {
  const r = a * Math.cosh(s);
  const hP2 = Math.max(0, 1 - a * a * Math.sinh(s) ** 2);
  return r * r * hP2;
}

// Maximum pitch: c_max where g(s*) = c_max²
function computeCMax(a) {
  if (a >= 1) return a;
  return (a * a + 1) / 2;
}

// s where g(s) peaks (only meaningful for a < 1)
function computeSPeak(a) {
  if (a >= 1) return 0;
  return Math.asinh(Math.sqrt((1 - a * a) / (2 * a * a)));
}

// Binary search: largest s in [lo, hi] where g(s) ≥ threshold
function bsearchRight(a, threshold, lo, hi) {
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (gFunc(a, mid) >= threshold) lo = mid;
    else hi = mid;
  }
  return lo;
}

// --- Bour profile computation ---

const PROFILE_STEPS = 400;

function solveBourProfile(a, c) {
  const sMax = Math.asinh(1 / a);
  const c2 = c * c;

  // c = 0: original surface of revolution
  if (c < 1e-10) {
    const ds = sMax / PROFILE_STEPS;
    const topPoints = [];
    let hVal = 0;

    for (let i = 0; i <= PROFILE_STEPS; i++) {
      const s = i * ds;
      const r = a * Math.cosh(s);
      topPoints.push(new THREE.Vector3(r, hVal, 0));

      if (i < PROFILE_STEPS) {
        const sN = (i + 1) * ds;
        const hP = Math.sqrt(Math.max(0, 1 - a * a * Math.sinh(s) ** 2));
        const hPN = Math.sqrt(Math.max(0, 1 - a * a * Math.sinh(sN) ** 2));
        hVal += 0.5 * ds * (hP + hPN);
      }
    }

    const bottomHalf = topPoints.slice(1).reverse().map(p =>
      new THREE.Vector3(p.x, -p.y, 0),
    );

    return { points: [...bottomHalf, ...topPoints], sMin: -sMax, sMax: sMax };
  }

  // Find s2: rightmost s where g(s) ≥ c² (outer boundary)
  const sPeak = computeSPeak(a);
  const s2 = bsearchRight(a, c2, sPeak, sMax);

  if (s2 < 1e-8) {
    // Degenerate
    const r = a * Math.cosh(0);
    const rho = Math.sqrt(Math.max(0, r * r - c2));
    return {
      points: [new THREE.Vector3(rho, 0, 0), new THREE.Vector3(rho, 0, 0)],
      sMin: 0, sMax: 0,
    };
  }

  // Always integrate from 0 to s2 and mirror.
  // In the "forbidden zone" where r²h'² < c², the clamps make ρ→0
  // and f'→0, so the surface smoothly pinches at the waist.
  const ds = s2 / PROFILE_STEPS;
  const topPoints = [];
  let fVal = 0, phiVal = 0;

  for (let i = 0; i <= PROFILE_STEPS; i++) {
    const s = i * ds;
    const r = a * Math.cosh(s);
    const r2 = r * r;
    const hP2 = Math.max(0, 1 - a * a * Math.sinh(s) ** 2);
    const rho = Math.sqrt(Math.max(0, r2 - c2));

    topPoints.push(new THREE.Vector3(rho, fVal, phiVal));

    if (i < PROFILE_STEPS) {
      const rhoSq = Math.max(1e-12, rho * rho);
      const inner = Math.max(0, r2 * hP2 - c2);
      const fPrime = r * Math.sqrt(inner) / rhoSq;
      const phiPrime = -c * fPrime / r2;

      const sN = (i + 1) * ds;
      const rN = a * Math.cosh(sN);
      const rN2 = rN * rN;
      const hPN2 = Math.max(0, 1 - a * a * Math.sinh(sN) ** 2);
      const rhoN = Math.sqrt(Math.max(0, rN2 - c2));
      const rhoNSq = Math.max(1e-12, rhoN * rhoN);
      const innerN = Math.max(0, rN2 * hPN2 - c2);
      const fPrimeN = rN * Math.sqrt(innerN) / rhoNSq;
      const phiPrimeN = -c * fPrimeN / rN2;

      fVal += 0.5 * ds * (fPrime + fPrimeN);
      phiVal += 0.5 * ds * (phiPrime + phiPrimeN);
    }
  }

  // Always mirror about s = 0
  const bottomHalf = topPoints.slice(1).reverse().map(p =>
    new THREE.Vector3(p.x, -p.y, -p.z),
  );
  return { points: [...bottomHalf, ...topPoints], sMin: -s2, sMax: s2 };
}

// --- Initial state ---

let currentA = 0.5;
let currentC = 0.0;

const initial = solveBourProfile(currentA, currentC);

const bourCurve = new NumericalCurve({
  points: initial.points,
  closed: false,
  curveType: 'catmullrom',
  tension: 0.5,
});

// --- Surface ---

const surface = {
  evaluate(u, v) {
    const p = bourCurve.evaluate(v);
    const rho = p.x;
    const f = p.y;
    const phi = p.z;

    if (currentC < 1e-10) {
      return new THREE.Vector3(
        rho * Math.cos(u),
        f,
        -rho * Math.sin(u),
      );
    }

    const sigma = u + phi;
    return new THREE.Vector3(
      rho * Math.cos(sigma),
      f + currentC * (sigma - Math.PI),
      -rho * Math.sin(sigma),
    );
  },
  getDomain() {
    return { uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: 1 };
  },
};

// --- Shader uniforms ---

const uniforms = {
  uA:    { value: currentA },
  uSMin: { value: initial.sMin },
  uSMax: { value: initial.sMax },
  uTime: { value: 0 },
};

const mesh = new SurfaceMesh(surface, {
  color: 0xcc6633,
  roughness: 0.6,
  metalness: 0.1,
  uSegments: 128,
  vSegments: 64,
  fragmentShader: pentagonFrag,
  uniforms,
});

scene.add(mesh);

// --- Rebuild ---

function rebuild() {
  const { points, sMin, sMax } = solveBourProfile(currentA, currentC);
  bourCurve.updatePoints(points);
  uniforms.uA.value = currentA;
  uniforms.uSMin.value = sMin;
  uniforms.uSMax.value = sMax;
  mesh.rebuild();
}

// --- Sliders ---

function getCMax() {
  return computeCMax(currentA) * 0.97;
}

const sliderA = new Slider({
  label: 'a',
  min: 0.1, max: 2, step: 0.01, value: currentA,
  format: v => `a = ${v.toFixed(2)}`,
  onChange: v => {
    currentA = v;
    const cMax = getCMax();
    sliderC.input.max = cMax;
    sliderC.input.step = cMax / 100;
    if (currentC > cMax) {
      currentC = cMax;
      sliderC.input.value = currentC;
      sliderC.labelEl.textContent = sliderC._format(currentC);
    }
    rebuild();
  },
});

const sliderC = new Slider({
  label: 'c',
  min: 0, max: getCMax(), step: getCMax() / 100, value: currentC,
  format: v => `pitch c = ${v.toFixed(3)}`,
  onChange: v => { currentC = v; rebuild(); },
});

sliderC.container.style.bottom = '72px';

// --- Animate ---

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const time = clock.getElapsedTime();
  uniforms.uTime.value = time;
  mesh.rotation.y = time * 0.1;
  controls.update();
  renderer.render(scene, camera);
}

animate();
