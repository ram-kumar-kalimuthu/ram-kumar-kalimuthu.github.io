// Hero: a loss landscape in white clay. Each column's height is the loss at that point.
// The red ball is an optimizer: it rolls downhill with momentum (gradient descent with a
// heavy ball), so it can overshoot, settle, or get stuck in a local minimum. A tap adds a
// new minimum where you touched and sends a ripple through the field.
// The calm variant sits behind the contact section: lower relief, no autoplay.
import * as THREE from 'three';
import {
  studio, clay, gloss, addFalloff, canvasTexture, damp, clamp, smooth, random, hitPlane,
  CLAY, RED,
} from './kit.js';

export function createHero(ctx, opts = {}) {
  const calm = !!opts.calm;
  const { renderer, small } = ctx;
  const NX = small ? 36 : 64;
  const NZ = small ? 30 : 40;
  const HALF_X = NX / 2, HALF_Z = NZ / 2;
  const AMP = calm ? 1.4 : 1.9;
  const BASE = calm ? 0.7 : 0.9;
  const rand = random(calm ? 77 : 2026);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);
  const rig = studio(scene, renderer, {
    span: Math.max(HALF_X, HALF_Z) + 4, key: [-0.45, 1.0, -0.5], fog: [40, 90], shadow: 0,
    sky: 1.2, ground: 0xc4beb3, keyI: 2.3, mapSize: small ? 1024 : 2048,
  });

  // ------------------------------------------------------------------ the field
  const geo = new THREE.BoxGeometry(0.965, 1, 0.965);
  geo.translate(0, 0.5, 0);
  const mat = addFalloff(clay(0xffffff), { from: 0, span: 1, dark: 0.5, curve: 0.9 });
  const count = NX * NZ;
  const field = new THREE.InstancedMesh(geo, mat, count);
  field.castShadow = true;
  field.receiveShadow = true;
  field.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = new Float32Array(count * 3);
  field.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
  field.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const px = new Float32Array(count), pz = new Float32Array(count), hs = new Float32Array(count), lv = new Float32Array(count);
  const m = field.instanceMatrix.array;
  for (let j = 0, k = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++, k++) {
      const x = i - (NX - 1) / 2, z = j - (NZ - 1) / 2;
      px[k] = x; pz[k] = z;
      const o = k * 16;
      m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1], o);
    }
  }
  field.frustumCulled = false;
  scene.add(field);

  // ------------------------------------------------------------------ the loss surface
  // Wells are minima: depth eases toward `to`, so a new one grows in and old ones fade.
  const wells = calm
    ? [{ x: 13, z: 7, d: 0.8, to: 0.8, s: 4.2 }, { x: -12, z: -6, d: 0.45, to: 0.45, s: 3.4 }]
    : [{ x: 9, z: 1, d: 0.95, to: 0.95, s: 4.4 }, { x: -6, z: -7, d: 0.6, to: 0.6, s: 3.2 }, { x: 18, z: -10, d: 0.4, to: 0.4, s: 3 }];
  const bumps = [{ x: 1, z: -2, h: 0.42, s: 3.4 }, { x: -16, z: 6, h: 0.3, s: 4 }];
  const ripples = [];
  let clock = 0;

  function loss(x, z) {
    const nx = x / HALF_X, nz = z / HALF_Z;
    let L = 0.62 * (0.75 * nx * nx + 0.55 * nz * nz);
    L += 0.13 * Math.sin(0.43 * x + 0.9 + clock * 0.16) * Math.cos(0.31 * z - 0.4);
    L += 0.07 * Math.sin(0.19 * x - 0.41 * z + 2.1 - clock * 0.11);
    for (const w of wells) {
      const dx = x - w.x, dz = z - w.z;
      L -= w.d * Math.exp(-(dx * dx + dz * dz) / (2 * w.s * w.s));
    }
    for (const b of bumps) {
      const dx = x - b.x, dz = z - b.z;
      L += b.h * Math.exp(-(dx * dx + dz * dz) / (2 * b.s * b.s));
    }
    return L;
  }
  function wave(x, z) {
    let y = 0;
    for (const r of ripples) {
      const dist = Math.hypot(x - r.x, z - r.z);
      const front = dist - 9 * r.age;
      if (front > 3 || front < -14) continue;
      y += r.a * Math.exp(-r.age / 0.85) * Math.sin(2.3 * front) * Math.exp(-(front * front) / 7);
    }
    return y;
  }
  // Heights snap to terraces, so the field reads like contour lines of the loss.
  const STEP = 0.3;
  const terrace = (L) => Math.max(0.15, Math.round((BASE + AMP * (L + 0.22)) / STEP) * STEP);
  const height = (x, z) => terrace(loss(x, z)) + wave(x, z);

  // ------------------------------------------------------------------ the optimizer
  const R = 0.78;
  const ballTex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#d0140f'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(0, h * 0.47, w, h * 0.06);
    g.fillStyle = 'rgba(20,20,20,0.55)'; g.fillRect(w * 0.245, 0, w * 0.012, h); g.fillRect(w * 0.745, 0, w * 0.012, h);
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24), gloss(0xffffff, { map: ballTex.texture }));
  ball.castShadow = true;
  scene.add(ball);
  const opt = calm
    ? { x: wells[0].x - 0.5, z: wells[0].z + 0.4, vx: 0, vz: 0 }
    : { x: -3, z: 8, vx: 3.2, vz: -1.6 };

  // Steps the optimizer has taken, as red dots on the columns it passed.
  const DOTS = 72;
  const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 14), new THREE.MeshStandardMaterial({ color: RED, roughness: 0.5 }), DOTS);
  dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dots.frustumCulled = false;
  scene.add(dots);
  const trail = Array.from({ length: DOTS }, () => ({ x: 0, z: 0, age: 99 }));
  let trailHead = 0, sinceDot = 0;
  const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), ds = new THREE.Vector3(), dp = new THREE.Vector3();

  // ------------------------------------------------------------------ state for the readout
  let Lmin = -1, Lball = 0, settledFor = 0, lastTouch = -99, steps = 0, ballY = 0;
  const hover = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0;
  const view = { w: 1, h: 1, wide: true };

  function resize(w, h, layout) {
    view.w = w; view.h = h; view.wide = layout.wide;
  }

  function place() {
    const portrait = view.h > view.w;
    camera.fov = portrait ? 48 : 30;
    camera.aspect = view.w / view.h;
    const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
    const want = calm ? (portrait ? 22 : 36) : (portrait ? 18 : 29);
    const dist = want / (2 * Math.tan(hf / 2));
    const azim = THREE.MathUtils.degToRad(-8 + scrollP * 7 + hover.x * 3);
    const elev = THREE.MathUtils.degToRad((calm ? 27 : 31) - scrollP * 4 + hover.y * 2);
    const tx = calm ? (view.wide ? 4 : 10) : (view.wide ? 4 : 2), tz = calm ? 4 : 3;
    camera.position.set(tx + dist * Math.cos(elev) * Math.sin(azim), dist * Math.sin(elev) + 1, tz + dist * Math.cos(elev) * Math.cos(azim));
    camera.lookAt(tx, 1, tz);
    const at = calm ? [0.5, portrait ? 0.86 : 0.8] : view.wide ? [0.56, 0.66] : [0.5, portrait ? 0.8 : 0.7];
    camera.setViewOffset(view.w, view.h, (0.5 - at[0]) * view.w, (0.5 - at[1]) * view.h, view.w, view.h);
    camera.updateProjectionMatrix();
    scene.fog.near = dist * 0.92;
    scene.fog.far = dist * 2.05;
  }

  // ------------------------------------------------------------------ simulation
  const pale = new THREE.Color(0xf6c4bf), base = new THREE.Color(CLAY), deep = new THREE.Color(0xd2cec6), tmp = new THREE.Color();

  function addWell(x, z, user) {
    for (const w of wells) w.to *= 0.45;
    wells.push({ x, z, d: 0, to: calm ? 0.85 : 1.05, s: 3.4 + rand() * 1.6 });
    while (wells.length > 5) wells.shift();
    ripples.push({ x, z, a: calm ? 0.55 : 0.8, age: 0 });
    if (ripples.length > 4) ripples.shift();
    if (user) lastTouch = clock;
    settledFor = 0;
  }

  function physics(dt) {
    const h = 0.3;
    const gx = (loss(opt.x + h, opt.z) - loss(opt.x - h, opt.z)) / (2 * h) + (wave(opt.x + h, opt.z) - wave(opt.x - h, opt.z)) / (2 * h * AMP);
    const gz = (loss(opt.x, opt.z + h) - loss(opt.x, opt.z - h)) / (2 * h) + (wave(opt.x, opt.z + h) - wave(opt.x, opt.z - h)) / (2 * h * AMP);
    const G = 34, MU = 0.95;
    opt.vx += (-G * gx - MU * opt.vx) * dt;
    opt.vz += (-G * gz - MU * opt.vz) * dt;
    const sp = Math.hypot(opt.vx, opt.vz), MAX = 13;
    if (sp > MAX) { opt.vx *= MAX / sp; opt.vz *= MAX / sp; }
    opt.x += opt.vx * dt; opt.z += opt.vz * dt;
    const bx = HALF_X - 3, bz = HALF_Z - 3;
    if (Math.abs(opt.x) > bx) { opt.x = Math.sign(opt.x) * bx; opt.vx *= -0.5; }
    if (Math.abs(opt.z) > bz) { opt.z = Math.sign(opt.z) * bz; opt.vz *= -0.5; }
    // Roll the ball without slipping.
    if (sp > 1e-4) {
      // Rolling forward turns the ball about up x v = (vz, 0, -vx).
      const axis = ds.set(opt.vz, 0, -opt.vx).normalize();
      dq.setFromAxisAngle(axis, (sp * dt) / R);
      ball.quaternion.premultiply(dq);
    }
    return sp;
  }

  function update(dt, time, p) {
    dt = Math.min(dt, 1 / 20);
    clock += dt;
    scrollP = damp(scrollP, p, 6, dt);
    hover.x = damp(hover.x, hover.tx, 3, dt);
    hover.y = damp(hover.y, hover.ty, 3, dt);

    for (const w of wells) w.d = damp(w.d, w.to, 1.6, dt);
    for (let i = wells.length - 1; i >= 0; i--) if (wells[i].to < 0.05 && wells[i].d < 0.06) wells.splice(i, 1);
    for (const r of ripples) r.age += dt;
    while (ripples.length && ripples[0].age > 4) ripples.shift();

    let sp = 0;
    const n = Math.ceil(dt / 0.01);
    for (let i = 0; i < n; i++) sp = physics(dt / n);
    steps += n;

    // Columns: height from the surface; a slightly darker grey in the basins; darker again at
    // the foot of each step, where a taller neighbour hides the sky (cheap ambient occlusion);
    // a red blush under the ball.
    let lo = Infinity;
    for (let k = 0; k < count; k++) {
      const L = loss(px[k], pz[k]);
      lv[k] = L;
      if (L < lo) lo = L;
      const H = Math.max(0.12, terrace(L) + wave(px[k], pz[k]));
      hs[k] = H;
      m[k * 16 + 5] = H;
    }
    for (let j = 0, k = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++, k++) {
        const H = hs[k];
        let occ = 0;
        if (i > 0) occ += Math.max(0, hs[k - 1] - H);
        if (i < NX - 1) occ += Math.max(0, hs[k + 1] - H);
        if (j > 0) occ += Math.max(0, hs[k - NX] - H);
        if (j < NZ - 1) occ += Math.max(0, hs[k + NX] - H);
        tmp.copy(deep).lerp(base, smooth(-0.8, 0.4, lv[k]));
        tmp.multiplyScalar(1 - Math.min(0.32, occ * 0.42));
        const dx = px[k] - opt.x, dz = pz[k] - opt.z;
        const glow = Math.exp(-(dx * dx + dz * dz) / 4);
        if (glow > 0.01) tmp.lerp(pale, glow * 0.8);
        colors[k * 3] = tmp.r; colors[k * 3 + 1] = tmp.g; colors[k * 3 + 2] = tmp.b;
      }
    }
    field.instanceMatrix.needsUpdate = true;
    field.instanceColor.needsUpdate = true;
    Lmin = lo;

    const yb = Math.max(height(opt.x, opt.z), height(opt.x + 0.4, opt.z), height(opt.x - 0.4, opt.z), height(opt.x, opt.z + 0.4), height(opt.x, opt.z - 0.4));
    // Up a step at once, down a step with a short drop.
    ballY = yb > ballY ? yb : damp(ballY, yb, 22, dt);
    ball.position.set(opt.x, ballY + R * 0.96, opt.z);

    // Drop a step marker every so often while the ball moves.
    sinceDot += sp * dt;
    if (sinceDot > 0.85) {
      sinceDot = 0;
      const d = trail[trailHead];
      d.x = opt.x; d.z = opt.z; d.age = 0;
      trailHead = (trailHead + 1) % DOTS;
    }
    for (let i = 0; i < DOTS; i++) {
      const d = trail[i];
      d.age += dt;
      const s = d.age > 14 ? 0 : 1 - smooth(9, 14, d.age);
      dp.set(d.x, height(d.x, d.z) + 0.03, d.z);
      ds.set(s, 1, s);
      dm.compose(dp, dq.identity(), ds);
      dots.setMatrixAt(i, dm);
    }
    dots.instanceMatrix.needsUpdate = true;

    Lball = loss(opt.x, opt.z);
    if (sp < 0.12) settledFor += dt; else settledFor = 0;
    if (!calm && !ctx.still && settledFor > 3.2 && clock - lastTouch > 9) {
      // Nobody is touching it: feed it a new batch somewhere it can reach.
      // On wide screens keep the action right of the text.
      const x0 = view.wide ? 1 : -8, x1 = view.wide ? 17 : 8;
      let x = 0, z = 0;
      for (let tries = 0; tries < 16; tries++) {
        x = x0 + rand() * (x1 - x0);
        z = -7 + rand() * 14;
        if (Math.hypot(x - opt.x, z - opt.z) > 7) break;
      }
      addWell(x, z, false);
    }
    place();
  }

  function settle() {
    for (const w of wells) w.d = w.to;
    ripples.length = 0;
    // Run the optimizer forward until it comes to rest.
    for (let i = 0; i < 2400; i++) { if (physics(0.01) < 0.02 && i > 200) break; }
    opt.vx = 0; opt.vz = 0;
    settledFor = 1;
    update(0.0001, 0, scrollP);
  }

  const v2 = new THREE.Vector2(), hit = new THREE.Vector3();
  function pointer(type, ndc) {
    if (type === 'hover') { hover.tx = ndc.x; hover.ty = ndc.y; return false; }
    if (type === 'leave') { hover.tx = 0; hover.ty = 0; return false; }
    if (type !== 'tap') return false;
    v2.set(ndc.x, ndc.y);
    if (!hitPlane(camera, v2, BASE + 0.4, hit)) return false;
    if (Math.abs(hit.x) > HALF_X - 4 || Math.abs(hit.z) > HALF_Z - 4) return false;
    addWell(hit.x, hit.z, true);
    if (ctx.still) settle();
    return true;
  }

  function status() {
    const v = Math.max(0, Lball - Lmin);
    const s = v.toFixed(3);
    if (v < 0.03 && (calm || settledFor > 0.8)) return `Loss ${s} · converged`;
    if (settledFor > 0.8) return `Loss ${s} · stuck in a local minimum`;
    return `Loss ${s} · descending`;
  }

  // Start with the ball already partway into its run.
  if (calm) settle();
  else for (let i = 0; i < 60; i++) physics(0.01);

  return {
    scene, camera, resize, update, settle, pointer, status,
    act(name) { if (name === 'drop') { const x = (rand() * 2 - 1) * 10 + 6, z = (rand() * 2 - 1) * 6; addWell(x, z, true); if (ctx.still) settle(); } },
    shadowLight: rig.sun,
  };
}
