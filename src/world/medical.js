// Medical Report Simplifier: the pipeline as an assembly line, in clay. A report rides the
// belt through Extract (OCR), Rewrite (Llama 3.2, locally) and Audit (a second prompt), and
// drops onto the Export stack. The audit stamps one of the three errors the app's auditor
// prompt names (a flipped negation, a dropped finding, invented advice) and throws the card
// back to Rewrite. An illustration of the pipeline, not the model.
import * as THREE from 'three';
import { studio, clay, gloss, twin, only, painted, puddle, stream, temari, roundedBox, frame, damp, canvasTexture, random, CLAY, INK, RED, FONT, PAINT, CLAY_LAYER } from './kit.js';
import { Scatter } from './scatter.js';
import { cherry } from './grove.js';

const ERRORS = ['negation flipped', 'finding dropped', 'advice invented'];
const GATES = [
  { x: -6.2, name: 'Extract' },
  { x: -2.1, name: 'Rewrite' },
  { x: 2.1, name: 'Audit' },
  { x: 6.2, name: 'Export' },
];
// The belt starts just left of Extract, so on a wide screen it stays clear of the text.
const BELT_Y = 0.42, END = 8.7, START = -8.4, SPEED = 1.7;
const BELT_W = 18, BELT_X = 0.1, BELT_REP = 23;

export function createMedical(ctx) {
  const { renderer, small } = ctx;
  const rand = random(3);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const rig = studio(scene, renderer, { span: 14, key: [-0.45, 1.0, 0.6], fog: [70, 140], shadow: 0.17, wash: 0.34, sky: 1.5, keyI: 2.3, mapSize: small ? 1024 : 2048 });

  // ------------------------------------------------------------------ belt
  const bed = new THREE.Mesh(roundedBox(BELT_W + 0.3, 0.36, 2.4, 0.12, 2), clay(0xe2ded6, {}, { colour: '#d9c9d3', size: 0.2, stroke: 0.7, wash: 1.5, lift: -0.05, foot: [-0.18, 0.36, 0.5] }));
  bed.position.set(BELT_X, BELT_Y / 2 - 0.02, 0);
  bed.castShadow = true; bed.receiveShadow = true;
  scene.add(bed);
  const beltTex = canvasTexture(128, 32, (g, w, h) => {
    g.fillStyle = '#262626'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#353535'; g.fillRect(0, 0, 14, h);
  });
  beltTex.texture.wrapS = THREE.RepeatWrapping;
  beltTex.texture.repeat.set(BELT_REP, 1);
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(BELT_W, 2.1), new THREE.MeshStandardMaterial({ map: beltTex.texture, roughness: 0.7 }));
  // In the painting the belt is a stream.
  const water = stream([BELT_W, 2.1], SPEED);
  belt.material.userData.paint = water.material;
  belt.rotation.x = -Math.PI / 2;
  belt.position.set(BELT_X, BELT_Y + 0.165, 0);
  belt.receiveShadow = true;
  scene.add(belt);

  // ------------------------------------------------------------------ gates
  const postGeo = roundedBox(0.44, 2.6, 0.44, 0.1, 2);
  const lintelGeo = roundedBox(0.56, 0.46, 3.4, 0.12, 2);
  const gateMat = clay(0xf3f1ec);
  const auditMat = clay(0xf3f1ec);
  // And each gate is a torii: two leaning pillars, a tie beam, and a lintel that lifts at its ends.
  const lacquer = painted({ colour: '#d3341d', size: 0.3, stroke: 0.6, wash: 1.1, line: 1, bleach: 0.3, kind: 'round' }), tar = painted({ colour: '#4a3040', size: 0.4, stroke: 0.8, wash: 1, line: 0.9, bleach: 0.4 });
  const seal = painted({ colour: '#d3341d', size: 0.3, stroke: 0.6, wash: 1.1, line: 1, bleach: 0.3, kind: 'round' });
  const beam = (w, h, len, rise) => {
    const g = new THREE.BoxGeometry(w, h, len, 1, 1, 14), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const u = P.getZ(k) / (len / 2); P.setY(k, P.getY(k) + rise * u * u); }
    g.computeVertexNormals();
    return g;
  };
  const pillar = new THREE.CylinderGeometry(0.15, 0.2, 2.72, 14), foot = new THREE.CylinderGeometry(0.27, 0.3, 0.26, 14), tie = beam(0.17, 0.26, 3.7, 0), under = beam(0.3, 0.24, 4.1, 0.16), roof = beam(0.44, 0.15, 4.5, 0.19), plate = new THREE.BoxGeometry(0.12, 0.34, 0.3);
  GATES.forEach((gt, i) => {
    const torii = new THREE.Group(), red = i === 2 ? seal : lacquer;
    const add = (g, mat, y, z, lean = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(0, y, z); o.rotation.x = lean; o.castShadow = true; o.receiveShadow = true; torii.add(o); };
    for (const z of [-1, 1]) { add(pillar, red, 1.36, z * 1.4, z * -0.045); add(foot, tar, 0.13, z * 1.46); }
    add(tie, red, 2.06, 0); add(plate, tar, 2.36, 0); add(under, red, 2.72, 0); add(roof, tar, 2.92, 0);
    torii.position.x = gt.x;
    torii.traverse((o) => o.layers.set(PAINT));
    scene.add(torii);
    for (const z of [-1.45, 1.45]) {
      const p = new THREE.Mesh(postGeo, i === 2 ? auditMat : gateMat);
      p.position.set(gt.x, 1.3, z);
      p.castShadow = true; p.receiveShadow = true;
      scene.add(only(p, CLAY_LAYER));
    }
    const l = new THREE.Mesh(lintelGeo, i === 2 ? auditMat : gateMat);
    l.position.set(gt.x, 2.7, 0);
    l.castShadow = true;
    scene.add(only(l, CLAY_LAYER));
    const lab = ctx.label(gt.name, i === 2 ? 'is-red' : 'is-ink');
    lab.pos.set(gt.x, 4.05, 0);
    gt.label = lab;
  });
  const sub = ctx.label('Llama 3.2, on this machine', 'is-plain');
  sub.pos.set(GATES[1].x, 2.95, 1.7);
  // The audit stamp hangs from its gate and drops onto each card.
  const stamp = new THREE.Mesh(roundedBox(1.1, 0.55, 1.1, 0.12, 3), gloss(INK, { roughness: 0.35, clearcoat: 0.5 }));
  stamp.castShadow = true;
  scene.add(only(stamp, CLAY_LAYER));
  // In the painting it is a hanko, the seal a Japanese office signs with.
  const hanko = new THREE.Group(), wood = painted({ colour: '#e2b184', size: 0.5, stroke: 0.6, wash: 1.2, kind: 'round', line: 1 }), wax = painted({ colour: '#c4141a', kind: 'round', line: 0.8, bleach: 0 });
  [[new THREE.CylinderGeometry(0.2, 0.42, 0.62, 18), wood, 0.12], [new THREE.SphereGeometry(0.27, 18, 12), wood, 0.52], [new THREE.CylinderGeometry(0.42, 0.42, 0.14, 18), wax, -0.24]].forEach(([g, mat, y]) => { const o = new THREE.Mesh(g, mat); o.position.y = y; o.castShadow = true; hanko.add(o); });
  hanko.traverse((o) => o.layers.set(PAINT));
  scene.add(hanko);
  const stampState = { y: 2.05, v: 0, to: 2.05, red: 0 };

  // ------------------------------------------------------------------ cards
  const page = (kind, seal) => canvasTexture(256, 184, (g, w, h) => {
    g.fillStyle = '#fbfaf7'; g.fillRect(0, 0, w, h);
    if (kind === 'scan') {
      for (let i = 0; i < 70; i++) {
        g.fillStyle = `rgba(80,80,80,${0.05 + rand() * 0.12})`;
        g.fillRect(rand() * w, rand() * h, 8 + rand() * 40, 3 + rand() * 5);
      }
      return;
    }
    const dense = kind === 'draft';
    const n = dense ? 9 : 5, gap = dense ? 16 : 28, lw = dense ? 7 : 12;
    for (let i = 0; i < n; i++) {
      const y = 22 + i * gap;
      const len = (dense ? 0.55 : 0.5) + ((i * 37) % 10) / 22;
      g.fillStyle = '#2a2a2a';
      g.fillRect(20, y, (w - 40) * Math.min(1, len), lw);
    }
    if (kind === 'error') { g.fillStyle = '#d0140f'; g.fillRect(20, 22 + 2 * gap - 3, (w - 40) * 0.72, lw + 6); }
    if (kind === 'checked' && seal) {
      g.strokeStyle = '#c4141a'; g.lineWidth = 7; g.beginPath(); g.arc(w - 48, h - 46, 27, 0, 7); g.stroke();
      g.lineWidth = 6; g.beginPath(); g.moveTo(w - 62, h - 46); g.lineTo(w - 51, h - 34); g.lineTo(w - 34, h - 60); g.stroke();
      return;
    }
    if (kind === 'checked') {
      g.strokeStyle = '#161616'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.moveTo(w - 62, h - 46); g.lineTo(w - 46, h - 28); g.lineTo(w - 18, h - 64); g.stroke();
    }
  });
  const looks = {};
  for (const k of ['scan', 'draft', 'plain', 'error', 'checked']) {
    const top = twin(new THREE.MeshStandardMaterial({ map: page(k).texture, roughness: 0.85 }), { map: page(k, true).texture, size: 0.4, stroke: 0.2, wash: 0.5, lift: 0.2, dark: 0.7 }), edge = clay(0xf3f1ec, {}, { colour: '#fff3ea', size: 0.4, stroke: 0.3 });
    looks[k] = [edge, edge, top, edge, edge, edge];
  }
  const cardGeo = new THREE.BoxGeometry(1.75, 0.08, 1.28);
  const cards = [];
  const pile = [];
  let armed = 0, errIndex = 0, passed = 0, sentBack = 0, lastEvent = '', eventT = 0, spawnT = 0;

  function spawn() {
    const mesh = new THREE.Mesh(cardGeo, looks.scan);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    mesh.scale.setScalar(0.001);
    cards.push({ mesh, x: START, y: BELT_Y + 0.2, z: (rand() - 0.5) * 0.3, vx: 0, vy: 0, vz: 0, spin: 0, ry: (rand() - 0.5) * 0.15, state: 'belt', look: 'scan', err: null, stage: 0, hop: 0, age: 0 });
  }
  function setLook(c, look) { c.look = look; c.mesh.material = looks[look]; }

  function arm() {
    armed++;
    const name = ERRORS[errIndex % ERRORS.length];
    lastEvent = `Next rewrite will have an error: ${name}`;
    eventT = 2.4;
    ctx.announce?.(`The next rewrite will have an error: ${name}. Watch the audit catch it.`);
    // With motion off there is nothing to watch, so run on to the moment the audit answers.
    if (ctx.still) for (let i = 0, was = sentBack; i < 900 && sentBack === was; i++) update(1 / 30, clock + 1 / 30, scrollP);
  }

  // ------------------------------------------------------------------ the banks of the stream, painting only
  scene.add(puddle([15, 9], { strength: 0.55, seed: 0.37 }));
  const blossoms = small ? 90 : 170;
  [[-8.6, -3.6, 2.9, 1.8], [0.1, -4.4, 3.5, 2.1], [5.0, -5.2, 3.0, 1.9], [9.6, -3.1, 3.1, 1.9]].forEach(([x, z, height, spread], i) => scene.add(cherry(new THREE.Vector3(x, 0, z), { height, spread, n: Math.round(blossoms * spread / 1.7), seed: i + 12 })));
  const petals = new Scatter(scene, {
    count: small ? 50 : 120, size: 0.38, seed: 51, small, every: 0.5, top: 5, ground: () => 0,
    spot: (r) => [-9.5 + r() * 20, (r() < 0.55 ? 1 : -1) * (1.6 + r() * 3.6)],
  });
  // The ball floats down the stream between the pages.
  const ball = temari(ctx, 0.4), bob = { x: START + 1, y: 0, v: 0 }, turn = new THREE.Quaternion(), about = new THREE.Vector3(0, 0, 1);
  scene.add(ball);
  function float(dt, time) {
    bob.x += SPEED * dt;
    if (bob.x > END + 0.6) bob.x = START - 0.4;
    bob.v += (-70 * bob.y - 5 * bob.v) * dt; bob.y += bob.v * dt;
    ball.position.set(bob.x, BELT_Y + 0.38 + bob.y + Math.sin(bob.x * 2.1) * 0.03, 0.74);
    const s = Math.min(1, Math.max(0.001, Math.min(bob.x - START + 0.4, END + 0.6 - bob.x) * 2));
    ball.scale.setScalar(s);
    ball.quaternion.premultiply(turn.setFromAxisAngle(about, -dt * 1.1));
    water.time.value += dt;
  }

  // ------------------------------------------------------------------ framing
  const view = { w: 1, h: 1, wide: true };
  let scrollP = 0, hx = 0, hy = 0, htx = 0, hty = 0;
  function resize(w, h, layout) { view.w = w; view.h = h; view.wide = layout.wide; view.frame = layout.frame; }
  const target = new THREE.Vector3(0.2, 1.1, 0);
  function place() {
    const portrait = view.h > view.w * 1.05;
    // A phone's full-screen sheet: look down a little more and sit lower, between the note and the controls.
    const tall = !view.wide && view.h > view.w * 1.6;
    // Upright phone views put this note across the Extract gate; the text already names the model.
    sub.show = false;
    camera.fov = portrait ? 40 : 28;
    frame(camera, view.w, view.h, {
      target, radius: portrait ? 7.0 : 8.6, elev: (tall ? 32 : 24) - scrollP * 4 + hy * 3,
      at: view.wide ? [0.69, 0.52] : [0.5, tall ? 0.47 : portrait ? 0.42 : 0.44], fill: 1, keep: view.wide ? 1.6 : 0,
      ...view.frame, azim: (view.frame?.azim ?? (portrait ? 34 : 16)) + scrollP * 8 + hx * 4,
    });
  }

  // ------------------------------------------------------------------ loop
  const G = -24;
  let clock = 0;
  function update(dt, time, p) {
    clock = time;
    scrollP = damp(scrollP, p, 6, dt);
    hx = damp(hx, htx, 3, dt); hy = damp(hy, hty, 3, dt);
    if (dt > 0) {
      beltTex.texture.offset.x -= (SPEED * dt) / (BELT_W / BELT_REP);
      spawnT -= dt;
      if (spawnT <= 0) { spawn(); spawnT = 2.6; }
      eventT -= dt;
    }
    for (let i = cards.length - 1; i >= 0; i--) {
      const c = cards[i];
      if (c.state === 'belt') {
        c.x += SPEED * dt;
        c.hop = Math.max(0, c.hop - dt * 3);
        c.y = BELT_Y + 0.2 + Math.sin(c.hop * Math.PI) * 0.35;
        if (c.stage === 0 && c.x >= GATES[0].x) { c.stage = 1; setLook(c, 'draft'); c.hop = 1; }
        if (c.stage === 1 && c.x >= GATES[1].x) {
          c.stage = 2; c.hop = 1;
          if (armed > 0) { armed--; c.err = ERRORS[errIndex++ % ERRORS.length]; setLook(c, 'error'); } else setLook(c, 'plain');
        }
        if (c.stage === 2 && c.x >= GATES[2].x - 0.05) {
          c.stage = 3;
          stampState.to = BELT_Y + 0.62; stampState.v = -9;
          if (c.err) {
            stampState.red = 1;
            sentBack++;
            lastEvent = `Audit caught: ${c.err} · back to Rewrite`;
            eventT = 2.8;
            ctx.announce?.(`The audit caught an error, ${c.err}, and sent the rewrite back.`);
            c.state = 'air'; c.vx = -3.1; c.vy = 7.2; c.vz = 0; c.spin = 7; c.back = true;
          } else {
            setLook(c, 'checked');
          }
        }
        if (c.x >= END) { c.state = 'air'; c.vx = SPEED; c.vy = 0.4; c.vz = 0; c.spin = 3.5; c.back = false; passed++; }
      } else if (c.state === 'air') {
        c.vy += G * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.mesh.rotation.z -= c.spin * dt * (c.back ? -1 : 1);
        if (c.back) {
          if (c.vy < 0 && c.y <= BELT_Y + 0.2) {
            c.state = 'belt'; c.y = BELT_Y + 0.2; c.stage = 1; c.err = null; setLook(c, 'draft'); c.mesh.rotation.z = 0; c.x = Math.min(c.x, GATES[1].x - 0.4);
          }
        } else {
          const floor = 0.035 + pile.length * 0.075;
          if (c.x > END + 1.2) c.vx = damp(c.vx, 0, 6, dt);
          if (c.vy < 0 && c.y <= floor && c.x > END + 0.6) {
            c.y = floor; c.state = 'pile'; c.mesh.rotation.z = 0;
            c.ry = (rand() - 0.5) * 0.4;
            pile.push(c);
            if (pile.length > 9) { const old = pile.shift(); scene.remove(old.mesh); cards.splice(cards.indexOf(old), 1); pile.forEach((pc, k) => { pc.y = 0.035 + k * 0.075; }); }
          }
        }
      }
      // A new scan grows in where the belt begins instead of popping into place.
      if (c.age < 0.4) { c.age = Math.min(0.4, c.age + (ctx.still ? 0.4 : dt)); c.mesh.scale.setScalar(Math.max(0.001, 1 - (1 - c.age / 0.4) ** 3)); }
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y = c.ry;
    }
    // The stamp: falls fast, rebounds on a spring to its rest height.
    stampState.v += (stampState.to < 2 ? -60 : 70 * (stampState.to - stampState.y) - 9 * stampState.v) * dt;
    stampState.y += stampState.v * dt;
    if (stampState.to < 2 && stampState.y <= stampState.to) { stampState.y = stampState.to; stampState.to = 2.05; stampState.v = 3; }
    if (stampState.y > 2.25) { stampState.y = 2.25; stampState.v = 0; }
    stampState.red = Math.max(0, stampState.red - dt * 0.9);
    stamp.position.set(GATES[2].x, stampState.y, 0);
    hanko.position.set(GATES[2].x, stampState.y - 0.06, 0);
    float(dt, time);
    petals.step(dt, null);
    stamp.material.color.setHex(INK).lerp(new THREE.Color(RED), Math.min(1, stampState.red * 1.4));
    auditMat.color.setHex(0xf3f1ec).lerp(new THREE.Color(0xf6c9c5), Math.min(1, stampState.red * 1.4));
    place();
  }

  function settle() { update(0, 0, scrollP); }

  function pointer(type, ndc) {
    if (type === 'hover') { htx = ndc.x; hty = ndc.y; return false; }
    if (type === 'leave') { htx = hty = 0; return false; }
    if (type === 'tap') { arm(); return true; }
    return false;
  }
  function act(name) { if (name === 'error') arm(); }
  function status() {
    if (eventT > 0 && lastEvent) return lastEvent;
    return `Passed the audit: ${passed} · Sent back: ${sentBack}`;
  }

  // Start with the line already running.
  for (let i = 0; i < 4; i++) { spawn(); const c = cards[cards.length - 1]; c.x = START + 2 + i * SPEED * 2.6; c.age = 0.4; c.mesh.scale.setScalar(1); }
  cards.forEach((c) => { if (c.x >= GATES[0].x) { c.stage = 1; setLook(c, 'draft'); } if (c.x >= GATES[1].x) { c.stage = 2; setLook(c, 'plain'); } });
  spawnT = 1.2;
  return { scene, camera, resize, update, settle, pointer, status, act, petals, ball, actions: true, shadowLight: rig.sun, land() { bob.x = GATES[0].x - 1.2; bob.y = 0.1; bob.v = -4; } };
}
