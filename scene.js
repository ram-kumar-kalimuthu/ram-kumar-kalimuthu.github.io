/*
  Anodized neural field: the WebGL layer behind the page.

  A displaced silk-and-lattice surface rendered with Three.js:
  - a spring-damped magnetic lift under the pointer, with coordinate lensing and a specular sheen
  - ripples that follow pointer speed, and radial shockwaves on click and drag
  - a camera that dollies and tilts with scroll, and a soft dark-to-light edge that tracks the first light chapter
  - turbulence and an amber or crimson tint driven by the simulator's "fedids:statechange" events

  Budget: device pixel ratio capped at 2 inside a pixel budget, adaptive resolution, fewer vertices on touch
  and small screens, no frames while the tab is hidden or an opaque chapter covers the viewport, one static
  frame per scroll step under reduced motion. Without WebGL2 the page keeps its solid chapter colours.
*/

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const force = /[?&]field=force\b/.test(location.search);
const lite = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const approach = (cur, target, dt, rate) => cur + (target - cur) * (1 - Math.exp(-dt * rate));

const VERT = /* glsl */ `
uniform float uTime;
uniform vec2 uCursor;
uniform float uPresence;
uniform float uRipple;
uniform float uTurb;
uniform vec4 uShock[6];
varying vec3 vWorld;
varying vec3 vN;
varying float vH;
varying vec2 vP;
varying float vShock;

float surface(vec2 p, out float shock) {
  float t = uTime;
  float h = 0.20 * sin(p.x * 0.42 + t * 0.16) * cos(p.y * 0.37 - t * 0.12);
  h += 0.12 * sin(dot(p, vec2(0.63, 0.77)) * 0.9 - t * 0.27);
  h += 0.07 * sin(dot(p, vec2(-0.81, 0.59)) * 1.6 + t * 0.35);
  h += 0.035 * sin(dot(p, vec2(0.29, -0.96)) * 2.9 - t * 0.52);
  h += uTurb * (0.055 * sin(p.x * 3.3 + t * 2.1) * sin(p.y * 2.9 - t * 1.7) + 0.035 * sin(dot(p, vec2(0.7, -0.7)) * 5.1 + t * 3.2));
  vec2 dc = p - uCursor;
  float d2 = dot(dc, dc);
  float d = sqrt(d2);
  h += uPresence * 0.26 * exp(-d2 * 1.4);
  h += uRipple * 0.075 * sin(d * 6.5 - t * 7.0) * exp(-d * 0.8) * smoothstep(0.0, 0.6, d);
  shock = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 s = uShock[i];
    float age = t - s.z;
    if (s.w > 0.0 && age > 0.0 && age < 4.0) {
      float x = distance(p, s.xy) - age * 2.6;
      float env = exp(-x * x * 5.0) * exp(-age * 1.05);
      h += s.w * 0.2 * env * cos(x * 8.0);
      shock += s.w * env;
    }
  }
  return h;
}

void main() {
  vec2 p = position.xz;
  float s0;
  float s1;
  float s2;
  float h = surface(p, s0);
  float hx = surface(p + vec2(0.05, 0.0), s1);
  float hz = surface(p + vec2(0.0, 0.05), s2);
  vN = normalize(vec3(-(hx - h) / 0.05, 1.0, -(hz - h) / 0.05));
  vec4 world = modelMatrix * vec4(position.x, h, position.z, 1.0);
  vWorld = world.xyz;
  vH = h;
  vP = p;
  vShock = s0;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAG = /* glsl */ `
uniform vec2 uCursor;
uniform float uPresence;
uniform float uTurb;
uniform float uThreat;
uniform vec3 uThreatCol;
uniform float uEdge;
uniform float uSoft;
uniform float uVig;
uniform vec2 uView;
uniform float uDpr;
varying vec3 vWorld;
varying vec3 vN;
varying float vH;
varying vec2 vP;
varying float vShock;

const vec3 DARK = vec3(0.0196, 0.0196, 0.0275);
const vec3 LIGHT = vec3(0.9608, 0.9608, 0.9686);
const vec3 SILVER = vec3(0.6314, 0.6314, 0.651);
const vec3 TITANIUM = vec3(0.8235, 0.8235, 0.8431);
const vec3 BLUE = vec3(0.0, 0.4431, 0.8902);

float isoLine(float v, float width) {
  float fw = max(fwidth(v), 1e-5);
  float d = abs(fract(v - 0.5) - 0.5) / fw;
  return (1.0 - smoothstep(width - 0.5, width + 0.5, d)) * (1.0 - smoothstep(0.2, 0.5, fw));
}

void main() {
  vec2 css = gl_FragCoord.xy / uDpr;
  float fromTop = uView.y - css.y;
  float light = smoothstep(uEdge - uSoft, uEdge + uSoft, fromTop);

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

  vec2 dc = vP - uCursor;
  vec2 q = vP - dc * uPresence * 0.45 * exp(-dot(dc, dc) * 1.1);

  float contour = isoLine(vH * 8.5, 0.6);
  vec2 g = q * 2.0;
  vec2 gfw = max(fwidth(g), vec2(1e-5));
  vec2 gd = abs(fract(g - 0.5) - 0.5) / gfw;
  float gridFade = 1.0 - smoothstep(0.12, 0.35, max(gfw.x, gfw.y));
  float lattice = (1.0 - smoothstep(0.0, 1.0, min(gd.x, gd.y))) * gridFade;
  float nodes = (1.0 - smoothstep(0.6, 2.2, length(gd))) * gridFade;

  float fog = 1.0 - smoothstep(6.0, 15.0, length(cameraPosition - vWorld));

  vec3 L = normalize(vec3(uCursor.x, 2.2, uCursor.y + 0.8) - vWorld);
  float spec = pow(clamp(dot(N, normalize(L + V)), 0.0, 1.0), 42.0) * (0.25 + 0.75 * uPresence);
  float sheen = pow(clamp(dot(N, normalize(normalize(vec3(-0.35, 0.85, -0.4)) + V)), 0.0, 1.0), 18.0);

  float tint = clamp(fres * 0.85 + vShock * 0.7, 0.0, 1.0);
  float heat = uThreat * clamp(uTurb * 1.3 + vShock * 0.4 * uTurb, 0.0, 1.0);
  vec3 ink = mix(mix(SILVER, BLUE, tint * 0.6), uThreatCol, heat * 0.85);
  vec3 gloss = mix(mix(TITANIUM, BLUE, 0.3), uThreatCol, heat * 0.7);

  vec2 sc = (css - 0.5 * uView) / uView.y;
  float vig = 1.0 - uVig * (1.0 - smoothstep(0.16, 0.78, length(sc * vec2(0.62, 1.0))));

  float aD = (contour * 0.28 + lattice * 0.06 + nodes * 0.1 + vShock * 0.1) * fog * vig;
  vec3 dark = DARK + ink * aD + gloss * (spec * 0.2 + sheen * 0.035) * fog * vig;

  float aL = (contour * 0.09 + lattice * 0.022 + nodes * 0.04 + vShock * 0.05) * fog;
  vec3 pale = mix(LIGHT, mix(SILVER, BLUE, tint * 0.25), aL);

  vec3 col = mix(dark, pale, light);
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

function whenIdle() {
  return new Promise((resolve) => {
    const go = () => ('requestIdleCallback' in window ? window.requestIdleCallback(() => resolve(), { timeout: 1500 }) : setTimeout(resolve, 200));
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  });
}

async function boot() {
  const canvas = document.createElement('canvas');
  canvas.id = 'field';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true,
    preserveDrawingBuffer: false, powerPreference: lite ? 'low-power' : 'high-performance',
    failIfMajorPerformanceCaveat: !force
  });
  if (!gl) { root.classList.add('no-gl'); return; }

  await whenIdle();
  let THREE;
  try { THREE = await import('three'); } catch (err) { root.classList.add('no-gl'); return; }

  document.body.insertBefore(canvas, document.body.firstChild);
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: false });
  renderer.setClearColor(0x050507, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  const seg = lite ? 140 : 280;
  const geometry = new THREE.PlaneGeometry(30, 30, seg, seg);
  geometry.rotateX(-Math.PI / 2);

  const shocks = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0));
  const U = {
    uTime: { value: 0 },
    uCursor: { value: new THREE.Vector2(0, 0) },
    uPresence: { value: 0 },
    uRipple: { value: 0 },
    uTurb: { value: 0 },
    uShock: { value: shocks },
    uThreat: { value: 0 },
    uThreatCol: { value: new THREE.Vector3(1, 0.271, 0.227) },
    uEdge: { value: 1e5 },
    uSoft: { value: 160 },
    uVig: { value: 0.7 },
    uView: { value: new THREE.Vector2(1, 1) },
    uDpr: { value: 1 }
  };
  const material = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  /* ---------- layout cache (document coordinates) ---------- */
  const K = () => window.__keynote || {};
  const offs = { work: 1e9, specsTop: 1e9, specsBottom: 1e9, doc: 1 };
  let viewW = 1, viewH = 1;
  function measure() {
    const y = window.scrollY;
    const work = document.getElementById('work');
    const specs = document.getElementById('specs');
    if (work) offs.work = work.getBoundingClientRect().top + y;
    if (specs) { const r = specs.getBoundingClientRect(); offs.specsTop = r.top + y; offs.specsBottom = r.bottom + y; }
    offs.doc = document.documentElement.scrollHeight;
  }

  /* ---------- size and adaptive resolution ---------- */
  let quality = 1;
  function resize() {
    viewW = canvas.clientWidth || window.innerWidth;
    viewH = canvas.clientHeight || window.innerHeight;
    const budget = lite ? 1.3e6 : 4.2e6;
    let pr = Math.min(window.devicePixelRatio || 1, 2, lite ? 1.5 : 2);
    pr = Math.min(pr, Math.sqrt(budget / (viewW * viewH)));
    pr = Math.max(0.6, pr * quality);
    renderer.setPixelRatio(pr);
    renderer.setSize(viewW, viewH, false);
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
    U.uView.value.set(viewW, viewH);
    U.uDpr.value = pr;
    measure();
  }

  /* ---------- pointer: spring-damped follower on the plane ---------- */
  const pointer = { x: 0, y: 0, nx: 0, seen: false, last: -10, down: false, inside: false };
  const follow = { x: 0, y: 0, vx: 0, vy: 0, init: false };
  const target = { x: 0, y: 0 };
  const hit = { x: 0, y: 0 };
  const ndc = new THREE.Vector3();
  let presence = 0, ripple = 0, time = 0, shockIdx = 0, lastShock = { t: -10, x: 1e3, y: 1e3 };

  function planeHit(cx, cy, out) {
    ndc.set((cx / viewW) * 2 - 1, -(cy / viewH) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    if (ndc.y > -0.02) return false;
    const k = -camera.position.y / ndc.y;
    out.x = camera.position.x + ndc.x * k;
    out.y = camera.position.z + ndc.z * k;
    return true;
  }
  function addShock(x, y, strength) {
    shocks[shockIdx].set(x, y, time, strength);
    shockIdx = (shockIdx + 1) % shocks.length;
    lastShock = { t: time, x, y };
  }
  const interactive = 'a, button, select, input, textarea, label, summary, [role="button"], .fds, #drawer, .m-sticky';
  if (!reduced) {
    window.addEventListener('pointermove', (e) => {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.nx = (e.clientX / viewW) * 2 - 1;
      pointer.last = time; pointer.inside = true;
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') pointer.seen = true;
      if (pointer.down && time - lastShock.t > 0.09 && planeHit(e.clientX, e.clientY, hit) && Math.hypot(hit.x - lastShock.x, hit.y - lastShock.y) > 0.45) addShock(hit.x, hit.y, 0.55);
      wake();
    }, { passive: true });
    /* Mouse and pen: shockwave on press, a trail of smaller ones on drag. Touch: only on a clean tap, never while scrolling. */
    let tap = null;
    window.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target.closest && e.target.closest(interactive))) return;
      if (e.pointerType === 'touch') { tap = { x: e.clientX, y: e.clientY, t: performance.now() }; return; }
      pointer.down = true;
      if (planeHit(e.clientX, e.clientY, hit)) addShock(hit.x, hit.y, 1);
      wake();
    }, { passive: true });
    window.addEventListener('pointerup', (e) => {
      pointer.down = false;
      if (tap && e.pointerType === 'touch' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 350) {
        if (planeHit(e.clientX, e.clientY, hit)) addShock(hit.x, hit.y, 0.9);
        wake();
      }
      tap = null;
    }, { passive: true });
    window.addEventListener('pointercancel', () => { pointer.down = false; tap = null; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; });
  }

  /* ---------- FedIDS link ---------- */
  const AMBER = [1, 0.6235, 0.0392], CRIMSON = [1, 0.2706, 0.2275];
  let turbTarget = 0, threatTarget = 0, colTarget = CRIMSON;
  window.addEventListener('fedids:statechange', (e) => {
    const d = e.detail || {};
    threatTarget = d.threat && d.threat !== 'none' ? 1 : 0;
    turbTarget = threatTarget ? clamp01(+d.turbulence || 0) : 0;
    colTarget = d.threat === 'backdoor' ? AMBER : CRIMSON;
    if (d.roundPhase === 'broadcast' && !reduced) pulseFromServer();
  });
  function pulseFromServer() {
    const stage = document.querySelector('.fds-stage');
    if (!stage) return;
    const layer = stage.closest('.hero-device');
    if (layer && parseFloat(getComputedStyle(layer).opacity) < 0.5) return;
    const r = stage.getBoundingClientRect();
    if (r.width === 0 || r.bottom < 0 || r.top > viewH) return;
    if (planeHit(r.left + 0.5 * r.width, r.top + (138 / 262) * r.height, hit)) addShock(hit.x, hit.y, 0.3 + 0.45 * turbTarget);
  }

  /* ---------- camera ---------- */
  const cam = { x: 0, y: 2, z: 5.4, look: -1.6, par: 0, init: false };
  function poseFor(dt, snap) {
    const k = K();
    const sy = window.scrollY;
    const heroP = k.keynote && typeof k.hero === 'number' ? k.hero : clamp01(sy / (viewH * 1.8));
    const startPost = offs.work - viewH;
    const post = clamp01((sy - startPost) / Math.max(1, offs.doc - viewH - startPost));
    const eh = ease(heroP);
    const ty = lerp(2.0, 2.5, eh) + 0.95 * post;
    const tz = lerp(5.4, 3.8, eh) - 1.9 * post;
    const tl = lerp(-1.6, -0.25, eh) - 0.35 * post;
    const tp = reduced || !pointer.seen ? 0 : pointer.nx * 0.22;
    if (snap || !cam.init) { cam.y = ty; cam.z = tz; cam.look = tl; cam.par = tp; cam.init = true; }
    else { cam.y = approach(cam.y, ty, dt, 6); cam.z = approach(cam.z, tz, dt, 6); cam.look = approach(cam.look, tl, dt, 6); cam.par = approach(cam.par, tp, dt, 2.5); }
    cam.x = cam.par + (reduced ? 0 : Math.sin(time * 0.05) * 0.12);
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.par * 0.4, 0, cam.look);
    camera.updateMatrixWorld();
    U.uEdge.value = offs.work - sy;
    U.uSoft.value = Math.min(170, viewH * 0.2);
    U.uVig.value = lerp(0.72, 0.55, clamp01((heroP - 0.7) / 0.3));
  }

  function step(dt) {
    time += dt;
    U.uTime.value = time;
    poseFor(dt, false);
    /* pointer presence: full while moving, a resting glow when idle, gone when the pointer leaves */
    let presTarget = 0;
    if (pointer.seen && pointer.inside && planeHit(pointer.x, pointer.y, target)) {
      presTarget = time - pointer.last < 2.5 ? 1 : 0.4;
      if (!follow.init) { follow.x = target.x; follow.y = target.y; follow.init = true; }
    }
    const ks = 42, cs = 8.5;
    follow.vx += (ks * (target.x - follow.x) - cs * follow.vx) * dt;
    follow.vy += (ks * (target.y - follow.y) - cs * follow.vy) * dt;
    follow.x += follow.vx * dt;
    follow.y += follow.vy * dt;
    presence = approach(presence, presTarget, dt, 2.2);
    ripple = approach(ripple, Math.min(1, Math.hypot(follow.vx, follow.vy) / 2.6) * presence, dt, 3);
    U.uCursor.value.set(follow.x, follow.y);
    U.uPresence.value = presence;
    U.uRipple.value = ripple;
    /* threat turbulence rises quickly and settles slowly, so robust aggregation reads as damping */
    const turb = U.uTurb.value;
    U.uTurb.value = approach(turb, turbTarget, dt, turbTarget > turb ? 2.4 : 0.9);
    U.uThreat.value = approach(U.uThreat.value, threatTarget, dt, 1.6);
    const c = U.uThreatCol.value;
    c.set(approach(c.x, colTarget[0], dt, 3), approach(c.y, colTarget[1], dt, 3), approach(c.z, colTarget[2], dt, 3));
  }

  /* ---------- loop, pausing and power ---------- */
  let running = false, sleeping = false, modal = false, last = 0, perfAcc = 0, perfN = 0;
  const covered = () => offs.specsTop - window.scrollY <= 0 && offs.specsBottom - window.scrollY >= viewH;
  const minFrame = lite ? 1000 / 31 : 0; /* phones and tablets: about 30 fps is plenty for slow silk */
  function frame(now) {
    if (!running) return;
    if (now - last < minFrame) { requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    renderer.render(scene, camera);
    perfAcc += dt; perfN += 1;
    if (perfN >= 120) {
      if (perfAcc / perfN > (lite ? 0.045 : 0.024) && quality > 0.55) { quality = Math.max(0.55, quality - 0.15); resize(); }
      perfAcc = 0; perfN = 0;
    }
    if (covered()) { running = false; sleeping = true; return; }
    requestAnimationFrame(frame);
  }
  function start() {
    if (running || reduced || modal || document.hidden) return;
    if (covered()) { sleeping = true; return; }
    running = true; sleeping = false; last = performance.now();
    requestAnimationFrame(frame);
  }
  function stop() { running = false; }
  function wake() { if (!running && !reduced) start(); }
  let staticQueued = false;
  function renderStatic() {
    if (staticQueued) return;
    staticQueued = true;
    requestAnimationFrame(() => {
      staticQueued = false;
      if (covered() || modal) return;
      poseFor(0, true);
      renderer.render(scene, camera);
    });
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  window.addEventListener('scroll', () => { if (reduced) renderStatic(); else if (sleeping) start(); }, { passive: true });
  window.addEventListener('keynote:modal', (e) => {
    modal = !!(e.detail && e.detail.open);
    if (modal) stop(); else if (reduced) renderStatic(); else start();
  });
  window.addEventListener('keynote:refresh', () => { measure(); if (reduced) renderStatic(); });
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { resize(); if (reduced) renderStatic(); }).observe(canvas);
    new ResizeObserver(() => measure()).observe(document.body);
  } else {
    window.addEventListener('resize', () => { resize(); if (reduced) renderStatic(); });
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); root.classList.remove('gl'); }, false);
  canvas.addEventListener('webglcontextrestored', () => { root.classList.add('gl'); if (reduced) renderStatic(); else start(); }, false);

  /* First frame, then let the chapters turn transparent over it. */
  resize();
  time = reduced ? 12 : 0;
  U.uTime.value = time;
  poseFor(0, true);
  renderer.render(scene, camera);
  root.classList.add('gl');
  window.dispatchEvent(new CustomEvent('field:ready'));
  if (!reduced) start();
}

boot().catch(() => { root.classList.add('no-gl'); root.classList.remove('gl'); });
