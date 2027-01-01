// Shared pieces for the home page's 3D scenes: palette, the clay "studio" (lights,
// shadow-catching floor, white fog), materials, springs, a seeded random source,
// text textures and camera framing. Every scene is white clay with black ink and
// one red, the site's #d0140f.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { painted, shadeWash, puddle, stream, printed, palette, PAINT, CLAY as CLAY_LAYER } from './paintwork.js';
export { painted, shadeWash, puddle, stream, printed, palette, PAINT, CLAY_LAYER };

export const PAPER = 0xffffff;
export const CLAY = 0xf1efea;
export const CLAY_2 = 0xdedbd3;
export const INK = 0x161616;
export const INK_2 = 0x5a5a5a;
export const RED = 0xd0140f;
// The page's own typeface. Its file is cut down: a scene that draws a new kanji needs the fonts cut again.
export const FONT = '"Zen Kaku Gothic New", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_JA = '"Zen Kaku Gothic New", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", "Noto Sans JP", "Noto Sans CJK JP", sans-serif';

// A soft room reflection for the few glossy things (the red ball, ink pieces).
let envCache = null;
export function environment(renderer) {
  if (!envCache) {
    const pm = new THREE.PMREMGenerator(renderer);
    envCache = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return envCache;
}

// Lights, fog and a floor that only shows shadows, so the scene sits on the page's white.
export function studio(scene, renderer, opts = {}) {
  const {
    span = 24, center = new THREE.Vector3(), key = [-0.55, 1.0, 0.62], fog = [40, 90],
    sky = 2.1, ground = 0xcfcac1, keyI = 2.0, floorY = 0, shadow = 0.16, mapSize = 2048,
  } = opts;
  scene.background = null;
  if (fog) scene.fog = new THREE.Fog(PAPER, fog[0], fog[1]);
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.35;

  const hemi = new THREE.HemisphereLight(0xffffff, ground, sky);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, keyI);
  const dir = new THREE.Vector3(...key).normalize();
  sun.position.copy(center).addScaledVector(dir, span * 1.6);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  const sc = sun.shadow.camera;
  sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span;
  sc.near = 0.5; sc.far = span * 4;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  let floor = null;
  if (shadow > 0) {
    floor = new THREE.Mesh(new THREE.PlaneGeometry(span * 6, span * 6), new THREE.ShadowMaterial({ opacity: shadow, color: 0x2a2520 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(center.x, floorY, center.z);
    floor.receiveShadow = true;
    floor.material.userData.paint = shadeWash({ strength: opts.wash ?? 0.5 });
    scene.add(floor);
  }
  return { hemi, sun, floor };
}

// Every material takes the paint for its twin as the last argument.
export function clay(color = CLAY, extra = {}, paint = null) {
  return twin(new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, envMapIntensity: 0.25, ...extra }), paint);
}
export function gloss(color = RED, extra = {}, paint = null) {
  return twin(new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 1.1, ...extra }), paint);
}
export function twin(material, paint) {
  if (paint) material.userData.paint = paint.isMaterial ? paint : painted(paint);
  return material;
}
// Keeps a mesh to one of the two looks.
export function only(mesh, layer) { mesh.layers.set(layer); return mesh; }
export function roundedBox(w, h, d, r = 0.08, seg = 3) {
  return new RoundedBoxGeometry(w, h, d, seg, r);
}

// Darken the lower part of each piece so stacked or crowded geometry reads as clay with
// a touch of ambient occlusion. `span` is the geometry's height in local units.
export function addFalloff(material, { from = 0, span = 1, dark = 0.6, curve = 0.7 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAoFrom = { value: from };
    shader.uniforms.uAoSpan = { value: span };
    shader.uniforms.uAoDark = { value: dark };
    shader.uniforms.uAoCurve = { value: curve };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAoH;\nuniform float uAoFrom;\nuniform float uAoSpan;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAoH = clamp((position.y - uAoFrom) / uAoSpan, 0.0, 1.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAoH;\nuniform float uAoDark;\nuniform float uAoCurve;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(uAoDark, 1.0, pow(vAoH, uAoCurve));');
  };
  material.customProgramCacheKey = () => `falloff-${dark}-${curve}`;
  return material;
}

// A damped spring on one number: stiffness k, damping c.
export class Spring {
  constructor(x = 0, k = 140, c = 16) { this.x = x; this.v = 0; this.k = k; this.c = c; this.to = x; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.k * (this.to - this.x) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  snap(x = this.to) { this.x = this.to = x; this.v = 0; return this; }
  kick(v) { this.v += v; return this; }
  get rest() { return Math.abs(this.to - this.x) < 1e-3 && Math.abs(this.v) < 1e-3; }
}

export function damp(x, to, lambda, dt) { return x + (to - x) * (1 - Math.exp(-lambda * dt)); }
export function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
export function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

export function random(seed = 1) {
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// The ball of the game, for the scenes it visits. It is only in the painting.
export function temari(ctx, radius) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 24), painted({ map: ctx.temari, kind: 'round', stroke: 0.16, wash: 0.15, size: 0.3 / radius, line: 1, dark: 0.6, lift: 0.1, bleach: 0.2 }));
  m.castShadow = true;
  return only(m, PAINT);
}

// A canvas drawn with 2D calls and used as a texture.
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const redraw = (...args) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...args); tex.needsUpdate = true; };
  redraw();
  return { canvas: c, ctx: g, texture: tex, redraw };
}

// Point a camera at a target from (azimuth, elevation) far enough away that a sphere
// of `radius` fits, then slide the picture so the target lands at `at` (fractions of
// the stage, 0..1 from the left and the top).
// keep: on screens narrower than this aspect ratio, pull back so the scene keeps the same
// share of the width (a scene beside a text column must not grow into it).
export function frame(camera, w, h, { target, radius, azim = 0, elev = 30, at = [0.5, 0.5], fill = 1, keep = 0 }) {
  camera.aspect = w / h;
  const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hf = Math.atan(Math.tan(vf) * camera.aspect);
  const f = Math.min(vf, hf);
  let dist = radius / Math.sin(f) / fill;
  if (keep && camera.aspect < keep) dist *= keep / camera.aspect;
  const a = THREE.MathUtils.degToRad(azim), e = THREE.MathUtils.degToRad(elev);
  camera.position.set(
    target.x + dist * Math.cos(e) * Math.sin(a),
    target.y + dist * Math.sin(e),
    target.z + dist * Math.cos(e) * Math.cos(a),
  );
  camera.lookAt(target);
  const dx = (0.5 - at[0]) * w, dy = (0.5 - at[1]) * h;
  camera.setViewOffset(w, h, dx, dy, w, h);
  camera.updateProjectionMatrix();
  return dist;
}

// Pointer helpers: turn a stage-relative NDC point into a ray hit on a horizontal plane.
const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
export function hitPlane(camera, ndc, y = 0, out = new THREE.Vector3()) {
  ray.setFromCamera(ndc, camera);
  plane.constant = -y;
  return ray.ray.intersectPlane(plane, out);
}
export function pick(camera, ndc, objects, recursive = true) {
  ray.setFromCamera(ndc, camera);
  return ray.intersectObjects(objects, recursive)[0] || null;
}
