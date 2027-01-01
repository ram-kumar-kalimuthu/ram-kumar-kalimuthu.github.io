// FedIDS-Bench: one federated round, in clay. Ten clients throw their update at a shared
// model in the middle. Poisoned clients (red) throw updates five times heavier, aimed the
// wrong way. FedAvg lets every update land, so poison knocks the model toward the chance
// ring. A trimmed mean drops the two most extreme updates on each side first: those bounce
// off the ring around the model, which holds until a third attacker joins.
// The number is not simulated. It is the balanced accuracy the paper measured for the same
// rule and share of attackers (ten clients, model poisoning with gamma = 5, macro average
// over five datasets and five seeds; results/report/tables/sweep_fraction.csv).
import * as THREE from 'three';
import { studio, clay, gloss, twin, only, painted, puddle, canvasTexture, roundedBox, frame, pick, damp, random, CLAY, INK, RED, PAINT } from './kit.js';
import { Scatter } from './scatter.js';

const PAPER = {
  fedavg: [0.946, 0.770, 0.542, 0.514, 0.512],
  trimmed: [0.945, 0.937, 0.921, 0.601, 0.500],
};
const NAME = { fedavg: 'FedAvg', trimmed: 'Trimmed mean' };
const N = 10, TRIM = 2, MAXK = 4;
const ORDER = [2, 7, 4, 9, 0, 5, 1, 6, 3, 8];

export function createFedids(ctx) {
  const { renderer, small } = ctx;
  const rand = random(46);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const rig = studio(scene, renderer, { span: 13, key: [-0.55, 1.0, 0.45], fog: [60, 120], shadow: 0.17, sky: 1.5, keyI: 2.4, mapSize: small ? 1024 : 2048 });

  const RING = 7.4;           // client ring radius
  const PLAT = 3.0;           // platform radius
  const WALL = 3.35;          // trim ring radius
  const PUSH = new THREE.Vector3(0.82, 0, 0.57).normalize();   // where poison drags the model
  const PLAT_TOP = 0.55;

  // ------------------------------------------------------------------ the shared model
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(PLAT, PLAT + 0.15, PLAT_TOP, 72), clay(0xe7e3db, {}, { colour: '#f4dcc6', kind: 'round', size: 0.14, stroke: 0.5, wash: 1.2, foot: [-PLAT_TOP / 2, 0.4, 0.5], lift: -0.06 }));
  platform.position.y = PLAT_TOP / 2;
  platform.castShadow = true; platform.receiveShadow = true;
  scene.add(platform);
  // Target rings on the platform: centre is the trained model, the outer ring is chance.
  const ringMat = twin(new THREE.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 0.9 }), { colour: '#d79a9f', line: 0.04, lift: 0.1 });
  [0.8, 1.6, 2.4].forEach((r, i) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, i === 2 ? 0.045 : 0.025, 8, 96), i === 2 ? twin(new THREE.MeshStandardMaterial({ color: RED, roughness: 0.6 }), { colour: '#c4141a', line: 0.04, lift: 0.1, bleach: 0 }) : ringMat);
    t.rotation.x = -Math.PI / 2;
    t.position.y = PLAT_TOP + 0.005;
    scene.add(t);
  });
  const edge = new THREE.Mesh(new THREE.TorusGeometry(PLAT - 0.02, 0.035, 8, 120), twin(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.6 }), { colour: '#7a3b45', line: 0.3 }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = PLAT_TOP;
  scene.add(edge);
  const model = new THREE.Mesh(new THREE.SphereGeometry(0.55, 48, 24), gloss(INK, { roughness: 0.25 }, { map: ctx.temari, kind: 'round', stroke: 0.16, wash: 0.15, size: 0.5, line: 1, dark: 0.6, lift: 0.1, bleach: 0.2 }));
  model.castShadow = true;
  scene.add(model);
  const m = { x: 0, z: 0, vx: 0, vz: 0, d: 0 };

  // The trim ring: only there for the trimmed mean.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const film = painted({ colour: '#f4a9bf', alpha: 0.4, kind: 'round', stroke: 0.6, wash: 1.6, line: 0, lift: 0.1, side: THREE.DoubleSide });
  twin(wallMat, film);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(WALL, WALL, 1.5, 96, 1, true), wallMat);
  wall.position.y = PLAT_TOP + 0.75;
  scene.add(wall);
  const rimMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.5, transparent: true, opacity: 0 });
  const rimPaint = painted({ colour: '#a3173c', alpha: 0.95, line: 0, kind: 'round' });
  twin(rimMat, rimPaint);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(WALL, 0.03, 6, 120), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = PLAT_TOP + 1.5;
  scene.add(rim);
  const flashes = [];
  const flashGeo = new THREE.CylinderGeometry(WALL + 0.01, WALL + 0.01, 1.5, 24, 1, true, 0, 0.5);

  // ------------------------------------------------------------------ clients
  const cGeo = roundedBox(1.35, 1.0, 1.35, 0.16, 3);
  // In the painting each client is a paper lantern: warm light through paper, and red when it lies.
  const lantern = (paper, glow, wood) => canvasTexture(256, 256, (g, w, h) => {
    const light = g.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h * 0.55, w * 0.62);
    light.addColorStop(0, glow); light.addColorStop(1, paper);
    g.fillStyle = light; g.fillRect(0, 0, w, h);
    g.strokeStyle = wood; g.lineCap = 'round';
    g.lineWidth = 5; g.globalAlpha = 0.75;
    for (const [x0, y0, x1, y1] of [[0.36, 0, 0.36, 1], [0.64, 0, 0.64, 1], [0, 0.34, 1, 0.34], [0, 0.68, 1, 0.68]]) { g.beginPath(); g.moveTo(x0 * w, y0 * h); g.bezierCurveTo(x0 * w + 2, y0 * h, x1 * w - 3, y1 * h, x1 * w, y1 * h); g.stroke(); }
    g.globalAlpha = 1; g.lineWidth = 34; g.strokeRect(0, 0, w, h);
  });
  const honestMat = clay(CLAY, {}, { map: lantern('#f3bd84', '#fff8dc', '#4e2f33').texture, size: 0.35, stroke: 0.3, wash: 0.7, lift: 0.2, foot: [-0.5, 0.7, 0.35], line: 1 });
  const poisonMat = clay(RED, { roughness: 0.7 }, { map: lantern('#b80f18', '#ff5a3c', '#3d0f1a').texture, size: 0.35, stroke: 0.3, wash: 0.5, lift: 0.2, foot: [-0.5, 0.7, 0.35], line: 1, bleach: 0.2 });
  const clients = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2 + 0.31;
    const mesh = new THREE.Mesh(cGeo, honestMat);
    mesh.position.set(Math.cos(a) * RING, 0.5, Math.sin(a) * RING);
    mesh.rotation.y = -a;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.i = i;
    scene.add(mesh);
    return { i, a, mesh, poison: i === 2 || i === 7, bob: 0, bobV: 0, hover: 0 };
  });
  const clientMeshes = clients.map((c) => c.mesh);

  // ------------------------------------------------------------------ cables
  // Each client hangs a cable to the platform: a verlet rope that sags under gravity and
  // jumps when its client sends an update.
  const SEG = 12;
  const ropes = clients.map((c) => {
    const pts = [], old = [];
    for (let j = 0; j <= SEG; j++) { pts.push(new THREE.Vector3()); old.push(new THREE.Vector3()); }
    return { c, pts, old };
  });
  const cable = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true), twin(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), { colour: new THREE.Color(5.5, 2.2, 2.6), kind: 'round', line: 0.2, bleach: 0 }), N * SEG);
  cable.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cable.castShadow = true;
  cable.frustumCulled = false;
  scene.add(cable);
  const inkC = new THREE.Color(0x2a2a2a), redC = new THREE.Color(RED);
  function anchors(r, a, b) {
    const c = r.c.mesh.position;
    const dir = new THREE.Vector3(-c.x, 0, -c.z).normalize();
    a.set(c.x + dir.x * 0.55, 0.62 * r.c.mesh.scale.y * 2 * 0.75, c.z + dir.z * 0.55);
    b.set(dir.x * -(PLAT - 0.05), PLAT_TOP * 0.55, dir.z * -(PLAT - 0.05));
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  function resetRopes() {
    for (const r of ropes) {
      anchors(r, A, B);
      for (let j = 0; j <= SEG; j++) { r.pts[j].lerpVectors(A, B, j / SEG); r.old[j].copy(r.pts[j]); }
    }
  }
  function stepRopes(dt) {
    const gdt = -14 * dt * dt;
    for (const r of ropes) {
      anchors(r, A, B);
      const rest = A.distanceTo(B) * 1.06 / SEG;
      for (let j = 1; j < SEG; j++) {
        const p = r.pts[j], o = r.old[j];
        const vx = (p.x - o.x) * 0.985, vy = (p.y - o.y) * 0.985, vz = (p.z - o.z) * 0.985;
        o.copy(p);
        p.x += vx; p.y += vy + gdt; p.z += vz;
        if (p.y < 0.035) p.y = 0.035;
      }
      r.pts[0].copy(A); r.pts[SEG].copy(B);
      for (let it = 0; it < 8; it++) {
        for (let j = 0; j < SEG; j++) {
          const p = r.pts[j], q = r.pts[j + 1];
          const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const f = (d - rest) / d;
          if (j === 0) { q.x -= dx * f; q.y -= dy * f; q.z -= dz * f; }
          else if (j === SEG - 1) { p.x += dx * f; p.y += dy * f; p.z += dz * f; }
          else { p.x += dx * f * 0.5; p.y += dy * f * 0.5; p.z += dz * f * 0.5; q.x -= dx * f * 0.5; q.y -= dy * f * 0.5; q.z -= dz * f * 0.5; }
        }
      }
    }
  }
  const up = new THREE.Vector3(0, 1, 0), seg = new THREE.Vector3(), mid = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), mx = new THREE.Matrix4();
  function drawRopes() {
    let n = 0;
    for (const r of ropes) {
      for (let j = 0; j < SEG; j++, n++) {
        const p = r.pts[j], p2 = r.pts[j + 1];
        seg.subVectors(p2, p);
        const len = seg.length() || 1e-4;
        mid.addVectors(p, p2).multiplyScalar(0.5);
        q.setFromUnitVectors(up, seg.multiplyScalar(1 / len));
        sc.set(1, len * 1.02, 1);
        mx.compose(mid, q, sc);
        cable.setMatrixAt(n, mx);
        cable.setColorAt(n, r.c.poison ? redC : inkC);
      }
    }
    cable.instanceMatrix.needsUpdate = true;
    if (cable.instanceColor) cable.instanceColor.needsUpdate = true;
  }
  function pluck(c, amount) {
    const r = ropes[c.i];
    for (let j = 1; j < SEG; j++) r.old[j].y -= amount * Math.sin((j / SEG) * Math.PI);
  }

  // ------------------------------------------------------------------ updates in flight
  const pebGeo = new THREE.SphereGeometry(1, 20, 12);
  const pebHonest = gloss(INK, { roughness: 0.3, clearcoat: 0.5 }, { colour: '#f3a3bb', kind: 'round', size: 1.2, line: 0.5, lift: 0.1 });
  const pebPoison = gloss(RED, { roughness: 0.35 }, { colour: '#c4141a', kind: 'round', size: 1, line: 1, bleach: 0.3 });
  const pebbles = [];

  let rule = 'fedavg';
  let roundT = 0.6, round = 0;
  const big = ctx.label('0.542', 'is-big');
  const chance = ctx.label('0.50 chance', 'is-plain');
  chance.pos.copy(PUSH).multiplyScalar(PLAT + 0.75).setY(0.05);

  const k = () => clients.reduce((n, c) => n + (c.poison ? 1 : 0), 0);
  const acc = () => PAPER[rule][Math.min(MAXK, k())];

  function paint() {
    for (const c of clients) c.mesh.material = c.poison ? poisonMat : honestMat;
    const el = ctx.el;
    if (!el) return;
    el.querySelectorAll('[data-act="fedavg"], [data-act="trimmed"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === rule)));
    const kk = k();
    const kEl = el.querySelector('[data-k]');
    if (kEl) kEl.textContent = `${kk} of 10 poisoned`;
    const less = el.querySelector('[data-act="less"]'), more = el.querySelector('[data-act="more"]');
    if (less) less.disabled = kk === 0;
    if (more) more.disabled = kk >= MAXK;
  }
  function announce() {
    ctx.announce?.(`${NAME[rule]}, ${k()} of 10 poisoned: balanced accuracy ${acc().toFixed(3)} in the paper.`);
  }

  // ------------------------------------------------------------------ a round
  function launch() {
    round++;
    const kk = k();
    // Which updates the rule throws out: trimmed mean always cuts two from each end, so
    // with fewer than two attackers some honest extremes go too.
    const poisoned = clients.filter((c) => c.poison);
    const honest = clients.filter((c) => !c.poison);
    const cut = new Set();
    if (rule === 'trimmed') {
      poisoned.slice(0, TRIM).forEach((c) => cut.add(c.i));
      const extra = Math.max(0, TRIM - poisoned.length);
      for (let j = 0; j < extra; j++) cut.add(honest[(round * 3 + j * 5) % honest.length].i);
    }
    clients.forEach((c, idx) => {
      const p0 = c.mesh.position.clone().setY(1.15);
      const heavy = c.poison;
      const trimmed = cut.has(c.i);
      let p1;
      if (trimmed) {
        p1 = c.mesh.position.clone().setY(0).normalize().multiplyScalar(WALL + (heavy ? 0.32 : 0.2)).setY(PLAT_TOP + 0.95);
      } else if (heavy) {
        p1 = new THREE.Vector3(m.x, PLAT_TOP + 0.55, m.z);
      } else {
        const a = rand() * Math.PI * 2, r = 0.5 + rand() * 1.1;
        p1 = new THREE.Vector3(Math.cos(a) * r, PLAT_TOP + 0.2, Math.sin(a) * r);
      }
      const mesh = new THREE.Mesh(pebGeo, heavy ? pebPoison : pebHonest);
      const r = heavy ? 0.3 : 0.17;
      mesh.scale.setScalar(r);
      mesh.castShadow = true;
      mesh.visible = false;
      scene.add(mesh);
      pebbles.push({
        mesh, r, p0, p1, heavy, trimmed, c, t: -idx * 0.045 - (heavy ? 0.12 : 0), dur: heavy ? 0.62 : 0.85,
        arc: heavy ? 1.6 : 2.6, state: 'fly', v: new THREE.Vector3(), life: 0,
      });
      c.bobV -= 3.2;
      pluck(c, heavy ? 0.16 : 0.08);
    });
    void kk;
  }

  const g = -22;
  function stepPebbles(dt) {
    for (let i = pebbles.length - 1; i >= 0; i--) {
      const p = pebbles[i];
      if (p.state === 'fly') {
        p.t += dt / p.dur;
        if (p.t < 0) continue;
        p.mesh.visible = true;
        const t = Math.min(1, p.t);
        p.mesh.position.lerpVectors(p.p0, p.p1, t);
        p.mesh.position.y += p.arc * 4 * t * (1 - t);
        if (t >= 1) {
          if (p.trimmed) {
            // Bounce off the ring and drop outside it.
            const out = p.p1.clone().setY(0).normalize();
            p.v.copy(out).multiplyScalar(3.2).setY(2.5);
            p.state = 'fall';
            flash(Math.atan2(p.p1.z, p.p1.x));
          } else if (p.heavy) {
            m.vx += PUSH.x * 4.2; m.vz += PUSH.z * 4.2;
            const out = new THREE.Vector3(p.p1.x, 0, p.p1.z).sub(p.p0.clone().setY(0)).normalize();
            p.v.copy(out).multiplyScalar(2.4).setY(3.2);
            p.state = 'fall';
          } else {
            p.state = 'rest';
            p.v.set(0, 2.2, 0);
          }
        }
      } else if (p.state === 'fall' || p.state === 'rest') {
        p.life += dt;
        p.v.y += g * dt;
        p.mesh.position.addScaledVector(p.v, dt);
        const onPlat = Math.hypot(p.mesh.position.x, p.mesh.position.z) < PLAT - 0.1;
        const floor = (onPlat ? PLAT_TOP : 0) + p.r;
        if (p.mesh.position.y < floor) {
          p.mesh.position.y = floor;
          p.v.y = Math.abs(p.v.y) * 0.35;
          p.v.x *= 0.6; p.v.z *= 0.6;
          if (Math.abs(p.v.y) < 0.4) p.v.y = 0;
        }
        const fade = p.life > 1.1 ? Math.max(0, 1 - (p.life - 1.1) / 0.5) : 1;
        p.mesh.scale.setScalar(p.r * fade);
        if (fade <= 0) { scene.remove(p.mesh); pebbles.splice(i, 1); }
      }
    }
  }

  function flash(angle) {
    const mat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    twin(mat, { colour: '#c4141a', alpha: 0.7, line: 0, side: THREE.DoubleSide, bleach: 0, id: 0.5 });
    const f = new THREE.Mesh(flashGeo, mat);
    f.position.y = PLAT_TOP + 0.75;
    // The geometry's arc starts at +z and runs toward +x; centre it on the hit.
    f.rotation.y = Math.PI / 2 - angle - 0.25;
    scene.add(f);
    flashes.push({ f, life: 0 });
  }

  // ------------------------------------------------------------------ only in the painting
  const pool = puddle([13, 12], { strength: 0.5, seed: 0.13 });
  scene.add(pool);
  const petals = new Scatter(scene, {
    count: small ? 46 : 110, size: 0.62, seed: 21, small, every: 0.9, top: 9,
    ground: (x, z) => (Math.hypot(x, z) < PLAT ? PLAT_TOP : 0),
    spot: (r) => { const a = r() * 6.283, d = r() < 0.14 ? r() * 2.6 : 3.7 + r() * 6.5; return [Math.cos(a) * d, Math.sin(a) * d]; },
  });

  // ------------------------------------------------------------------ framing
  const view = { w: 1, h: 1, wide: true };
  let scrollP = 0, hx = 0, hy = 0, htx = 0, hty = 0;
  function resize(w, h, layout) { view.w = w; view.h = h; view.wide = layout.wide; view.frame = layout.frame; }
  const target = new THREE.Vector3(0, 0.6, 0);
  function place() {
    const portrait = view.h > view.w * 1.05;
    // A phone's full-screen sheet: look down a little more and sit lower, between the note and the controls.
    const tall = !view.wide && view.h > view.w * 1.6;
    camera.fov = portrait ? 40 : 30;
    frame(camera, view.w, view.h, {
      target, radius: RING + 1.4, azim: 14 + scrollP * 10 + hx * 4, elev: (tall ? 44 : 34) - scrollP * 5 + hy * 3,
      at: view.wide ? [0.69, 0.5] : [0.5, tall ? 0.47 : portrait ? 0.4 : 0.42], fill: view.wide ? 0.95 : 1.0, keep: view.wide ? 1.6 : 0,
      ...view.frame,
    });
  }

  // ------------------------------------------------------------------ loop
  let wallOn = 0;
  function update(dt, time, p) {
    scrollP = damp(scrollP, p, 6, dt);
    hx = damp(hx, htx, 3, dt); hy = damp(hy, hty, 3, dt);
    if (dt > 0) {
      roundT -= dt;
      if (roundT <= 0) { launch(); roundT = 2.4; }
    }
    // The model rests where the paper's number puts it, and takes the hits on the way.
    const d = ((0.946 - acc()) / (0.946 - 0.5)) * 2.4;
    const tx = PUSH.x * d, tz = PUSH.z * d;
    const n = Math.max(1, Math.ceil(dt / 0.008));
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      m.vx += (26 * (tx - m.x) - 5 * m.vx) * h;
      m.vz += (26 * (tz - m.z) - 5 * m.vz) * h;
      m.x += m.vx * h; m.z += m.vz * h;
    }
    const rr = Math.hypot(m.x, m.z);
    if (rr > 2.55) { m.x *= 2.55 / rr; m.z *= 2.55 / rr; }
    model.position.set(m.x, PLAT_TOP + 0.55, m.z);
    model.rotation.z = -m.x * 0.8; model.rotation.x = m.z * 0.8;

    for (const c of clients) {
      c.bobV += (-160 * c.bob - 11 * c.bobV) * dt;
      c.bob += c.bobV * dt;
      const s = 1 + c.hover * 0.06;
      c.mesh.scale.set(s, s * (1 + c.bob * 0.05), s);
      c.mesh.position.y = 0.5 * c.mesh.scale.y;
    }
    stepPebbles(dt);
    if (dt > 0) { const n2 = Math.ceil(dt / 0.012); for (let i = 0; i < n2; i++) stepRopes(dt / n2); }
    drawRopes();
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life += dt;
      f.f.material.opacity = 0.55 * Math.max(0, 1 - f.life / 0.6);
      f.f.material.userData.paint.uniforms.uAlpha.value = 0.7 * Math.max(0, 1 - f.life / 0.6);
      if (f.life > 0.6) { scene.remove(f.f); f.f.material.userData.paint.dispose(); f.f.material.dispose(); flashes.splice(i, 1); }
    }
    wallOn = damp(wallOn, rule === 'trimmed' ? 1 : 0, 6, dt || 1);
    wallMat.opacity = 0.18 * wallOn;
    rimMat.opacity = 0.9 * wallOn;
    film.uniforms.uAlpha.value = 0.42 * wallOn; rimPaint.uniforms.uAlpha.value = 0.95 * wallOn;
    petals.step(dt, null);
    wall.visible = rim.visible = wallOn > 0.01;

    big.text = acc().toFixed(3);
    big.pos.set(model.position.x, PLAT_TOP + 2.15, model.position.z);
    place();
  }

  function settle() {
    for (const p of pebbles) scene.remove(p.mesh);
    pebbles.length = 0;
    const d = ((0.946 - acc()) / (0.946 - 0.5)) * 2.4;
    m.x = PUSH.x * d; m.z = PUSH.z * d; m.vx = m.vz = 0;
    wallOn = rule === 'trimmed' ? 1 : 0;
    update(0, 0, scrollP);
  }

  function toggle(c) {
    if (!c.poison && k() >= MAXK) { c.bobV -= 6; return; }
    c.poison = !c.poison;
    c.bobV -= 5;
    pluck(c, 0.25);
    paint(); announce();
    if (ctx.still) settle();
  }

  const v2 = new THREE.Vector2();
  let hovered = null;
  function pointer(type, ndc) {
    if (type === 'leave') { htx = hty = 0; setHover(null); return false; }
    v2.set(ndc.x, ndc.y);
    const hit = pick(camera, v2, clientMeshes, false);
    const c = hit ? clients[hit.object.userData.i] : null;
    if (type === 'hover') { htx = ndc.x; hty = ndc.y; setHover(c); return false; }
    if (type === 'tap' && c) { toggle(c); return true; }
    return false;
  }
  function setHover(c) {
    if (hovered === c) return;
    if (hovered) hovered.hover = 0;
    hovered = c;
    if (c) c.hover = 1;
    if (ctx.el) ctx.el.style.cursor = c ? 'pointer' : '';
  }

  function act(name) {
    if (name === 'fedavg' || name === 'trimmed') { rule = name; }
    else if (name === 'more') { const c = ORDER.map((i) => clients[i]).find((x) => !x.poison); if (c && k() < MAXK) { c.poison = true; c.bobV -= 5; } }
    else if (name === 'less') { const c = ORDER.slice().reverse().map((i) => clients[i]).find((x) => x.poison); if (c) { c.poison = false; c.bobV -= 5; } }
    paint(); announce();
    if (ctx.still) settle();
  }

  function status() {
    return 'Balanced accuracy, as the paper measured it';
  }

  paint();
  resetRopes();
  for (let i = 0; i < 160; i++) stepRopes(1 / 60);
  return { scene, camera, resize, update, settle, pointer, status, act, petals, ball: model, land() { m.vx -= 3.4; m.vz += 1.2; }, actions: true, shadowLight: rig.sun, get debug() { return { m: { ...m }, rule, k: k(), acc: acc(), model: model.position.toArray() }; } };
}
