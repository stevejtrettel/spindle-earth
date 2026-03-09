/**
 * Dini's Surface — Pentagon tiling
 *
 * A twisted pseudosphere with constant Gaussian curvature K = -1.
 *
 * Parametrization (u, v, twist t):
 *   x = sin(t) cos(u) sin(v)
 *   y = sin(t) sin(u) sin(v)
 *   z = sin(t)(cos(v) + ln(tan(v/2))) + v cos(t)
 *
 * The parameter t controls the Dini twist:
 *   t → π/2  gives the standard pseudosphere (tractricoid)
 *   t → 0    flattens toward a plane
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { SurfaceMesh } from '@/surfaces/SurfaceMesh.js';
import { quadrature } from '@/ode/quadrature.js';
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

// --- Dini surface (direct parametric) ---

const EPS_V = 0.05;
const N_WRAPS = 4;

function makeSurface(t) {
  const sinT = Math.sin(t);
  const cosT = Math.cos(t);

  return {
    evaluate(u, v) {
      const sinV = Math.sin(v);
      return new THREE.Vector3(
        sinT * Math.cos(u) * sinV,
        sinT * Math.sin(u) * sinV,
        sinT * (Math.cos(v) + Math.log(Math.tan(v / 2))) + u * cosT,
      );
    },
    getDomain() {
      return { uMin: 0, uMax: N_WRAPS * Math.PI, vMin: EPS_V, vMax: Math.PI / 2 };
    },
  };
}

// --- Lookup texture for g(v) ---
//
// The Dini metric has a cross term F = sin(t)cos(t)cos²(v)/sin(v).
// Diagonalizing via σ = u + h(v), where h'(v) = F/E, gives the UHP map:
//
//   α(v) = arctan(tan(t) · sin(v))           (polar angle from y-axis)
//   ρ(u,v) = exp(cos(t) · u + g(v))          (polar radius)
//
// where g(v) = cos(t) · ∫ h'(v) dv = ∫ cos²(t)sin(t)cos²(v) / [sin(v)·E(v)] dv
// and E(v) = sin²(t)sin²(v) + cos²(t).
//
// The lookup texture stores g(v) indexed by normalized v ∈ [EPS_V, π/2].

const LOOKUP_STEPS = 512;

function computeLookup(t) {
  const sinT = Math.sin(t);
  const cosT = Math.cos(t);
  const cos2T = cosT * cosT;
  const sin2T = sinT * sinT;

  // g'(v) = cos²(t) · sin(t) · cos²(v) / [sin(v) · E(v)]
  // where E(v) = sin²(t)sin²(v) + cos²(t)
  const { values } = quadrature(
    v => {
      const sinV = Math.sin(v);
      const cosV = Math.cos(v);
      const E = sin2T * sinV * sinV + cos2T;
      return cos2T * sinT * cosV * cosV / (sinV * E);
    },
    EPS_V, Math.PI / 2, LOOKUP_STEPS,
  );

  const data = new Float32Array(LOOKUP_STEPS + 1);
  for (let i = 0; i <= LOOKUP_STEPS; i++) {
    data[i] = values[i];
  }

  // Texture indexed by v: texCoord 0 = EPS_V, texCoord 1 = π/2
  const tex = new THREE.DataTexture(data, LOOKUP_STEPS + 1, 1, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  return { tex };
}

// --- Initial state ---

const initialT = Math.PI / 2 - 0.05;
const initialLookup = computeLookup(initialT);

const surface = makeSurface(initialT);

// --- Shader uniforms ---

const uniforms = {
  uTwist:   { value: initialT },
  uLookup:  { value: initialLookup.tex },
  uUMax:    { value: N_WRAPS * Math.PI },
  uTime:    { value: 0 },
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

// --- Rebuild for a given twist t ---

function setTwist(t) {
  mesh.surface = makeSurface(t);

  const { tex } = computeLookup(t);
  if (uniforms.uLookup.value) uniforms.uLookup.value.dispose();
  uniforms.uLookup.value = tex;
  uniforms.uTwist.value = t;

  mesh.rebuild();
}

// --- Slider ---

new Slider({
  label: 't',
  min: 0.15,
  max: Math.PI / 2 - 0.05,
  step: 0.01,
  value: initialT,
  format: v => `twist t = ${v.toFixed(2)} (${(v * 180 / Math.PI).toFixed(0)}\u00B0)`,
  onChange: setTwist,
});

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
