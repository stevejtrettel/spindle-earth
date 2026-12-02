/**
 * House style for gallery demos (stevejtrettel.site), plain-JS port of
 * elliptic-curve-viz/demos/_gallery/house.ts: the site's palette and type, a
 * title block, one pill bar for controls, plus a small three.js stage (paper
 * studio, ACES, slow drift that stops when grabbed).
 *
 * Site tokens: warm paper #F7F5F0, ink #2C2C2C, secondary #6B6B6B,
 * steel-blue accent #3D5A80, border #DDD9D2; EB Garamond for words,
 * IBM Plex Sans for UI.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const lookFromUrl = () =>
  (new URLSearchParams(location.search).get('look') === 'dark' ? 'dark' : 'paper');

const PALETTE = {
  paper: { bg: '#f7f5f0', ink: '#2c2c2c', secondary: '#6b6b6b', accent: '#3d5a80', border: '#ddd9d2', card: 'rgba(247,245,240,0.82)', onAccent: '#fff' },
  dark: { bg: '#1e1d1b', ink: '#d5d3cf', secondary: '#9a9894', accent: '#7a9abb', border: '#383735', card: 'rgba(30,29,27,0.72)', onAccent: '#1e1d1b' },
};

export const palette = (look) => PALETTE[look];

/** Fonts, base CSS, and the shared component classes (.g-title, .g-bar, …). */
export function installHouseStyle(look) {
  const p = palette(look);
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Sans:wght@400;500&display=swap';
  document.head.appendChild(fonts);

  const css = document.createElement('style');
  css.textContent = `
    html, body { margin: 0; height: 100%; overflow: hidden; background: ${p.bg}; }
    canvas { display: block; touch-action: none; }
    .g-title { position: fixed; left: 28px; top: 24px; color: ${p.ink}; pointer-events: none; }
    .g-title h1 { margin: 0; font: 500 22px/1.2 'EB Garamond', Georgia, serif; letter-spacing: 0.01em; }
    .g-title p { margin: 4px 0 0; font: italic 16px/1.35 'EB Garamond', Georgia, serif; color: ${p.secondary}; max-width: 34ch; }
    .g-card { background: ${p.card}; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border: 1px solid ${p.border}; }
    .g-bar { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
      display: flex; align-items: center; gap: 12px; padding: 8px 16px; border-radius: 999px;
      font: 400 13px/1 'IBM Plex Sans', 'Helvetica Neue', sans-serif; color: ${p.ink}; white-space: nowrap; }
    .g-chip { border: 0; background: none; font: inherit; color: ${p.secondary}; padding: 6px 10px; border-radius: 999px; cursor: pointer; }
    .g-chip.on { color: ${p.onAccent}; background: ${p.accent}; }
    .g-sep { width: 1px; height: 18px; background: ${p.border}; }
    .g-play { width: 28px; height: 28px; border-radius: 50%; border: 1px solid ${p.border}; background: none; color: ${p.ink}; cursor: pointer; font-size: 11px; padding: 0; flex: none; }
    .g-range { -webkit-appearance: none; appearance: none; width: 170px; height: 14px; background: transparent; outline: none; margin: 0; }
    .g-range::-webkit-slider-runnable-track { height: 2px; background: var(--track, ${p.border}); }
    .g-range::-moz-range-track { height: 2px; background: var(--track, ${p.border}); }
    .g-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; margin-top: -6px; border-radius: 50%; background: ${p.accent}; cursor: pointer; border: 0; }
    .g-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: ${p.accent}; cursor: pointer; border: 0; }
    .g-label { color: ${p.secondary}; font-size: 12px; }
    .g-readout { font: italic 17px/1.3 'EB Garamond', Georgia, serif; color: ${p.ink}; min-width: 7.5em; }
    @media (max-width: 640px) {
      .g-bar { flex-wrap: wrap; justify-content: center; border-radius: 16px; width: calc(100% - 32px); box-sizing: border-box; bottom: 16px; row-gap: 8px; }
      .g-range { width: 150px; }
      .g-sep { display: none; }
      .g-title { left: 16px; top: 16px; right: 16px; } }
  `;
  document.head.appendChild(css);
}

export function addTitle(title, caption) {
  const el = document.createElement('div');
  el.className = 'g-title';
  const h = document.createElement('h1');
  h.textContent = title;
  const c = document.createElement('p');
  c.textContent = caption;
  el.append(h, c);
  document.body.appendChild(el);
  return el;
}

/** The bottom pill bar; append controls to it. */
export function addBar() {
  const bar = document.createElement('div');
  bar.className = 'g-bar g-card';
  document.body.appendChild(bar);
  return bar;
}

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

/** A range input with optional tick marks at the given values (drawn on the track). */
export function addRange(bar, { min, max, step, value, ticks = [], look = 'paper' }) {
  const p = palette(look);
  const r = el('input', 'g-range');
  r.type = 'range';
  r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(value);
  if (ticks.length) {
    // ticks as thin dark stops on the 2px track
    const stops = [];
    for (const t of ticks) {
      const f = ((t - min) / (max - min)) * 100;
      stops.push(`transparent ${f - 0.6}%`, `${p.secondary} ${f - 0.6}%`, `${p.secondary} ${f + 0.6}%`, `transparent ${f + 0.6}%`);
    }
    r.style.setProperty('--track', `linear-gradient(90deg, ${stops.join(', ')}), linear-gradient(${p.border}, ${p.border})`);
  }
  bar.appendChild(r);
  return r;
}

/**
 * A three.js stage on the site's paper: ACES, soft room environment, a key and
 * a fill light, OrbitControls with a slow drift that stops when grabbed.
 */
export function createStage({ look, fov = 35, position = [0, 1.2, 7], target = [0, 0, 0] }) {
  const p = palette(look);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look === 'dark' ? 1.0 : 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(p.bg);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = look === 'dark' ? 0.35 : 0.55;

  const key = new THREE.DirectionalLight(0xfff6ea, look === 'dark' ? 2.6 : 2.2);
  key.position.set(-4, 5, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6);
  fill.position.set(5, -1, 2);
  scene.add(fill);
  const hemi = new THREE.HemisphereLight(0xffffff, look === 'dark' ? 0x222222 : 0xe8e4dc, 0.5);
  scene.add(hemi);

  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, 0.05, 200);
  camera.position.set(...position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  // ?az=<degrees> turns the opening view about the vertical axis (for stills)
  const az = Number(new URLSearchParams(location.search).get('az'));
  if (az) {
    const v = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), (az * Math.PI) / 180);
    camera.position.copy(controls.target).add(v);
  }
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.45;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  // Pull the camera back on narrow screens so the object still fits across.
  const baseDist = camera.position.distanceTo(controls.target);
  function fitToAspect() {
    const aspect = window.innerWidth / window.innerHeight;
    const k = aspect < 1 ? Math.min(2.1, 1 / Math.pow(aspect, 0.85)) : 1;
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, baseDist * k);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', () => { resize(); fitToAspect(); });
  fitToAspect();

  return { renderer, scene, camera, controls, key, fill, hemi };
}

/** OKLCH → linear sRGB THREE.Color (for uniforms). */
export function oklch(L, C, h) {
  const hr = (h * Math.PI) / 180;
  const a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  return new THREE.Color(
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  );
}

/**
 * Keep an object of the given bounding radius framed: eases the camera's
 * distance to the target. Stops once the user zooms (wheel or pinch).
 */
export function makeAutoFrame(camera, controls, dom, margin = 1.15) {
  let userZoomed = false;
  dom.addEventListener('wheel', () => { userZoomed = true; }, { passive: true });
  dom.addEventListener('touchstart', (e) => { if (e.touches.length > 1) userZoomed = true; }, { passive: true });
  const want = (radius) => {
    const vfov = (camera.fov * Math.PI) / 360;
    const hfov = Math.atan(Math.tan(vfov) * camera.aspect);
    return (margin * radius) / Math.sin(Math.min(vfov, hfov));
  };
  return {
    snap(radius) {
      const dir = camera.position.clone().sub(controls.target).normalize();
      camera.position.copy(controls.target).addScaledVector(dir, want(radius));
    },
    update(radius, dt) {
      if (userZoomed) return;
      const off = camera.position.clone().sub(controls.target);
      const d = off.length();
      const k = 1 - Math.exp(-dt * 2.5);
      off.setLength(d + (want(radius) - d) * k);
      camera.position.copy(controls.target).add(off);
    },
  };
}
