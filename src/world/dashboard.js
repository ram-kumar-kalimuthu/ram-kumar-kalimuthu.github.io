// Startup AI Dashboard: the app's five real screens as slabs standing in a deck. Drag the
// front screen sideways and let go: it swings out on its springs and lands at the back,
// and the rest step forward. The screens are captures of the running app on its bundled
// sample data, not mock-ups.
import * as THREE from 'three';
import { studio, clay, twin, printed, puddle, temari, roundedBox, frame, pick, damp, Spring, CLAY } from './kit.js';
import { Scatter } from './scatter.js';

const SCREENS = [
  { file: 'analytics', name: 'Analytics' },
  { file: 'predictor', name: 'Success predictor' },
  { file: 'pitch', name: 'Pitch analyzer' },
  { file: 'forecast', name: 'Sector forecast' },
  { file: 'query', name: 'Plain-English query' },
];
const W = 6.4, H = 4.0;

export function createDashboard(ctx) {
  const { renderer, small } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const rig = studio(scene, renderer, { span: 12, key: [-0.5, 1.0, 0.7], fog: [70, 140], shadow: 0.2, sky: 1.6, keyI: 2.2, mapSize: small ? 1024 : 2048 });

  const loader = new THREE.TextureLoader();
  const base = ctx.images;
  const bodyGeo = roundedBox(W + 0.3, H + 0.3, 0.18, 0.14, 3);
  const faceGeo = new THREE.PlaneGeometry(W, H);
  const bodyMat = clay(0xf6f4f0, {}, { colour: '#8d5a50', size: 0.2, stroke: 0.7, wash: 1.2, line: 1, bleach: 0.35 });

  const screens = SCREENS.map((sc, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true; body.receiveShadow = true;
    // A frame holds blank paper until both of its pictures are here.
    let here = 0;
    const arrived = () => { if (++here === 2) face.visible = true; ctx.request?.(); };
    // Upload each screen to the GPU in idle time once it arrives, not on the frame where
    // the deck first scrolls into view.
    const tex = loader.load(`${base}sad-${sc.file}-1280.webp`, (t) => {
      (window.requestIdleCallback || setTimeout)(() => { try { renderer.initTexture(t); } catch (e) { /* first draw uploads it */ } arrived(); });
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff, toneMapped: false });
    // In the painting each screen is printed in one ink, and its own colours soak in once it is in front.
    const print = loader.load(`${base}ink-${sc.file}.webp`, arrived);
    print.anisotropy = 4;
    const sheet = printed({ ink: print, full: tex, wet: 0 });
    twin(faceMat, sheet);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.z = 0.095;
    face.visible = false;
    g.add(body, face);
    g.userData.i = i;
    body.userData.i = i; face.userData.i = i;
    scene.add(g);
    const S = (x) => new Spring(x, 90, 13);
    return { ...sc, i, g, face, faceMat, sheet, tex, bleed: 0, x: S(0), y: S(0), z: S(0), ry: S(0), rz: S(0), rx: S(0) };
  });

  let order = screens.map((s) => s.i);       // front first
  function slot(j) {
    return { x: j * 0.55, y: H / 2 + 0.2 + j * 0.32, z: -j * 1.15, ry: -0.2 - j * 0.035, rz: 0, rx: -0.04 };
  }
  function retarget(snap) {
    order.forEach((idx, j) => {
      const s = screens[idx], t = slot(j);
      for (const k of ['x', 'y', 'z', 'ry', 'rz', 'rx']) { s[k].to = t[k]; if (snap) s[k].snap(t[k]); }
    });
    updateLink();
  }
  function updateLink() {
    const el = ctx.el;
    if (!el) return;
    const a = el.querySelector('[data-full]');
    const front = screens[order[0]];
    if (a) a.setAttribute('href', `${base}sad-${front.file}.webp`);
  }

  // ------------------------------------------------------------------ flipping
  // Forward sends the front screen to the back, thrown towards `side` (the way it was
  // flung: a fling either way always moves on, like throwing the top card off a deck).
  function flip(dir = 1, side = 1) {
    if (dir > 0) {
      const s = screens[order[0]];
      order = order.slice(1).concat(order[0]);
      s.x.kick(side * (11 + Math.random() * 2)); s.y.kick(7); s.rz.kick(side * -2.6); s.ry.kick(side * -1.5);
    } else {
      const s = screens[order[order.length - 1]];
      order = [order[order.length - 1]].concat(order.slice(0, -1));
      s.x.kick(-9); s.y.kick(6); s.rz.kick(2.2);
    }
    b.vx += side * 3.4; b.vz += 1.2; b.vy = 3;
    retarget(ctx.still);
    told();
  }
  function told() {
    ctx.onFront?.(order[0]);
    ctx.announce?.(`${screens[order[0]].name}, ${order[0] + 1} of 5.`);
  }

  // ------------------------------------------------------------------ dragging the front screen
  const drag = { on: false, x0: 0, last: 0, vx: 0, px: 0, t: 0 };
  const v2 = new THREE.Vector2();
  function worldPerPixel() {
    const s = screens[order[0]];
    const d = camera.position.distanceTo(s.g.position);
    return (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / view.h;
  }
  function pointer(type, ndc, e) {
    if (type === 'leave') { htx = hty = 0; if (ctx.el) ctx.el.style.cursor = ''; return false; }
    v2.set(ndc.x, ndc.y);
    if (type === 'hover') {
      htx = ndc.x; hty = ndc.y;
      const hit = pick(camera, v2, screens.map((s) => s.g), true);
      if (ctx.el) ctx.el.style.cursor = !hit ? '' : hit.object.userData.i === order[0] ? 'grab' : 'pointer';
      return false;
    }
    if (type === 'down') {
      const hit = pick(camera, v2, screens.map((s) => s.g), true);
      if (!hit || hit.object.userData.i !== order[0]) return false;
      drag.on = true; drag.x0 = e.clientX; drag.last = e.clientX; drag.vx = 0; drag.t = performance.now();
      if (ctx.el) ctx.el.style.cursor = 'grabbing';
      return true;
    }
    if (type === 'drag' && drag.on) {
      const now = performance.now();
      const dx = e.clientX - drag.x0;
      const s = screens[order[0]];
      const t = slot(0);
      s.x.to = t.x + dx * worldPerPixel();
      s.rz.to = -dx * 0.0009;
      s.ry.to = t.ry + dx * 0.0012;
      const dtm = Math.max(1, now - drag.t);
      drag.vx = (e.clientX - drag.last) / dtm;
      drag.last = e.clientX; drag.t = now;
      return true;
    }
    if ((type === 'up' || type === 'cancel') && drag.on) {
      drag.on = false;
      if (ctx.el) ctx.el.style.cursor = '';
      const dx = e.clientX - drag.x0;
      if (type === 'up' && (Math.abs(dx) > 70 || Math.abs(drag.vx) > 0.6)) flip(1, (Math.abs(drag.vx) > 0.6 ? drag.vx : dx) >= 0 ? 1 : -1);
      else retarget(false);
      return true;
    }
    if (type === 'tap') {
      const hit = pick(camera, v2, screens.map((s) => s.g), true);
      if (!hit) return false;
      if (hit.object.userData.i === order[0]) flip(1);
      else { show(hit.object.userData.i); told(); }        // one from behind comes to the front
      return true;
    }
    return false;
  }
  function act(name) { if (name === 'next') flip(1); else if (name === 'prev') flip(-1); }

  // ------------------------------------------------------------------ only in the painting
  scene.add(puddle([10, 7.5], { strength: 0.5, seed: 0.81 }));
  const petals = new Scatter(scene, {
    count: small ? 40 : 90, size: 0.42, seed: 41, small, every: 0.8, top: 7, ground: () => 0,
    spot: (r) => [-6.5 + r() * 14, r() < 0.75 ? 0.7 + r() * 4.5 : -7 + r() * 8],
  });
  // The ball lies at the foot of the deck. A screen thrown to the back sends it rolling.
  const BR = 0.5, ball = temari(ctx, BR), b = { x: -3.1, z: 1.7, y: 0, vx: 0, vy: 0, vz: 0 }, home = { x: -3.1, z: 1.7 }, turn = new THREE.Quaternion(), about = new THREE.Vector3();
  scene.add(ball);
  function roll(dt) {
    b.vx += ((home.x - b.x) * 5 - b.vx * 1.5) * dt; b.vz += ((home.z - b.z) * 5 - b.vz * 1.5) * dt;
    b.vy -= 22 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
    if (b.y < 0) { b.y = 0; b.vy = b.vy < -1.2 ? -b.vy * 0.45 : 0; }
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 1e-3) ball.quaternion.premultiply(turn.setFromAxisAngle(about.set(b.vz / sp, 0, -b.vx / sp), (sp * dt) / BR));
    ball.position.set(b.x, b.y + BR, b.z);
  }

  // ------------------------------------------------------------------ framing and loop
  const view = { w: 1, h: 1, wide: true };
  let scrollP = 0, hx = 0, hy = 0, htx = 0, hty = 0;
  function resize(w, h, layout) { view.w = w; view.h = h; view.wide = layout.wide; view.frame = layout.frame; }
  const target = new THREE.Vector3(1.0, 2.7, -2.0);
  function place() {
    const portrait = view.h > view.w * 1.05;
    // A phone's full-screen sheet: look down a little more and sit lower, between the note and the controls.
    const tall = !view.wide && view.h > view.w * 1.6;
    camera.fov = portrait ? 38 : 28;
    frame(camera, view.w, view.h, {
      target, radius: portrait ? 5.6 : 6.4, azim: 16 + scrollP * 9 + hx * 5, elev: (tall ? 13 : 10) - scrollP * 4 + hy * 3,
      at: view.wide ? [0.66, 0.5] : [0.5, tall ? 0.46 : portrait ? 0.42 : 0.44], fill: 1, keep: view.wide ? 1.6 : 0,
      ...view.frame,
    });
  }
  function update(dt, time, p) {
    scrollP = damp(scrollP, p, 6, dt);
    hx = damp(hx, htx, 3, dt); hy = damp(hy, hty, 3, dt);
    screens.forEach((s) => {
      if (dt > 0) for (const k of ['x', 'y', 'z', 'ry', 'rz', 'rx']) s[k].step(dt);
      s.g.position.set(s.x.x, s.y.x, s.z.x);
      s.g.rotation.set(s.rx.x, s.ry.x, s.rz.x);
      // Keep the face readable when it swings: screens behind are a touch dimmer.
      const j = order.indexOf(s.i);
      s.faceMat.color.setScalar(1 - j * 0.06);
      s.bleed = j === 0 && s.tex.image?.width ? Math.min(1, s.bleed + dt * (s.bleed < 0.02 && Math.abs(s.z.x - s.z.to) > 0.3 ? 0 : 0.75)) : Math.max(0, s.bleed - dt * 1.6);
      s.sheet.uniforms.uBleed.value = ctx.still ? +(j === 0 && !!s.tex.image?.width) : s.bleed;
      s.sheet.uniforms.uShadeBy.value = Math.min(0.5, j * 0.13);
    });
    roll(dt);
    petals.step(dt, { x: ball.position.x, z: ball.position.z, vx: b.vx, vz: b.vz, r: BR, y: 0 });
    place();
  }
  function settle() { screens.forEach((s) => { for (const k of ['x', 'y', 'z', 'ry', 'rz', 'rx']) s[k].snap(); }); update(0, 0, scrollP); }
  function status() { const f = screens[order[0]]; return `${f.name} · ${order[0] + 1} of 5`; }

  // Brings one screen to the front, whatever the order was.
  function show(i) {
    const j = order.indexOf(i);
    if (j <= 0) return;
    const front = screens[order[0]];
    order = order.slice(j).concat(order.slice(0, j));
    front.x.kick(10); front.y.kick(6); front.rz.kick(-2.2); screens[i].z.kick(3);
    b.vx += 3; b.vy = 3;
    retarget(ctx.still);
  }

  retarget(true);
  roll(0);
  return { scene, camera, resize, update, settle, pointer, status, act, show, petals, ball, actions: true, shadowLight: rig.sun, land(v) { b.y = 0; b.vy = 3.4; b.vx = v?.x ?? 1.5; } };
}
