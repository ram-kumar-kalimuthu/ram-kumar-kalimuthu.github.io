// Kotoba Line: the app's own picture of the course, a train line from N5 to N2, in clay.
// Each station holds a stack of cards to scale (one card per 50 words of that level, from
// the app's build: 722, 658, 2,131 and 1,787 words). The train stops at each station and
// a card flips up: a real entry from the app's word table, with its reading and meaning.
import * as THREE from 'three';
import { studio, clay, gloss, twin, only, painted, puddle, temari, PAINT, roundedBox, frame, pick, damp, canvasTexture, Spring, random, CLAY, INK, RED, FONT, FONT_JA } from './kit.js';
import { Scatter } from './scatter.js';
import { cherry } from './grove.js';

const LEVELS = [
  { name: 'N5', words: 722, cards: [['言葉', 'ことば', 'language; word(s); expression(s)'], ['私', 'わたし', 'I, myself'], ['食べる', 'たべる', 'to eat'], ['水', 'みず', 'water'], ['電車', 'でんしゃ', 'electric train'], ['友達', 'ともだち', 'friend']] },
  { name: 'N4', words: 658, cards: [['世界', 'せかい', 'world'], ['特別', 'とくべつ', 'special'], ['景色', 'けしき', 'scenery, landscape'], ['技術', 'ぎじゅつ', 'technique, technology, skill'], ['規則', 'きそく', 'rule, regulation'], ['線', 'せん', 'line, wire']] },
  { name: 'N3', words: 2131, cards: [['分析', 'ぶんせき', 'analysis'], ['予測', 'よそく', 'prediction, estimation'], ['実験', 'じっけん', 'lab work; experiment'], ['論文', 'ろんぶん', 'thesis, paper'], ['結論', 'けつろん', 'conclusion'], ['傾向', 'けいこう', 'tendency, trend, inclination']] },
  { name: 'N2', words: 1787, cards: [['統計', 'とうけい', 'statistics'], ['確率', 'かくりつ', 'probability'], ['観測', 'かんそく', 'observation'], ['診断', 'しんだん', 'diagnosis'], ['標本', 'ひょうほん', 'example, specimen'], ['学会', 'がっかい', 'academic conference']] },
];
const PER_CARD = 50;

export function createKotoba(ctx) {
  const { renderer, small } = ctx;
  const rand = random(5298);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const rig = studio(scene, renderer, { span: 16, key: [-0.4, 1.0, 0.55], fog: [60, 130], shadow: 0.16, wash: 0.34, sky: 1.5, keyI: 2.3, mapSize: small ? 1024 : 2048 });

  // ------------------------------------------------------------------ the line
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-22, 0, 3.5), new THREE.Vector3(-14, 0, 2.4), new THREE.Vector3(-7, 0, -1.2), new THREE.Vector3(0, 0, 0.9),
    new THREE.Vector3(7, 0, -1.3), new THREE.Vector3(14, 0, 1.6), new THREE.Vector3(22, 0, 0.2),
  ], false, 'centripetal');
  const LEN = curve.getLength();
  const at = (s, out = new THREE.Vector3()) => curve.getPointAt(THREE.MathUtils.clamp(s / LEN, 0, 1), out);
  const tangentAt = (s, out = new THREE.Vector3()) => curve.getTangentAt(THREE.MathUtils.clamp(s / LEN, 0, 1), out);

  const inkMat = twin(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.45, metalness: 0.2 }), { colour: '#5b3a48', kind: 'round', line: 0.15 });
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 220; i++) {
      const s = (i / 220) * LEN;
      const p = at(s), t = tangentAt(s);
      pts.push(new THREE.Vector3(p.x - t.z * 0.36 * side, 0.12, p.z + t.x * 0.36 * side));
    }
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 440, 0.045, 6, false), inkMat);
    rail.castShadow = true;
    scene.add(rail);
  }
  const SLEEP = 0.62, nSleep = Math.floor(LEN / SLEEP);
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.08, 1.15), clay(0xe4e0d8, {}, { colour: '#c79a80', size: 0.6, line: 0.3, stroke: 0.7 }), nSleep);
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nSleep; i++) {
    const s = (i + 0.5) * SLEEP;
    at(s, v); v.y = 0.04;
    const t = tangentAt(s);
    q.setFromAxisAngle(Y, -Math.atan2(t.z, t.x));
    sleepers.setMatrixAt(i, mx.compose(v, q, one));
  }
  sleepers.receiveShadow = true;
  scene.add(sleepers);

  // ------------------------------------------------------------------ stations and their stacks
  const STATION_S = [0.37, 0.46, 0.555, 0.645].map((u) => u * LEN);
  const cardGeo = roundedBox(1.25, 0.05, 0.88, 0.02, 1);
  const stackMat = clay(0xf7f5f0);
  const stations = LEVELS.map((lv, i) => {
    const s = STATION_S[i];
    const p = at(s), t = tangentAt(s);
    const n = new THREE.Vector3(-t.z, 0, t.x);
    const yaw = -Math.atan2(t.z, t.x);
    const center = p.clone().addScaledVector(n, -1.75), step = (i % 2) * 0.03;      // two of the platforms meet at a corner, so one stands a little higher
    const plat = new THREE.Mesh(roundedBox(3.0, 0.34, 1.9, 0.08, 2), clay(0xe9e5dd, {}, { colour: '#e6dbe6', size: 0.2, stroke: 0.5, wash: 1.3, lift: -0.08, foot: [-0.17, 0.34, 0.4] }));
    plat.position.copy(center).setY(0.17 + step);
    plat.rotation.y = yaw;
    plat.castShadow = true; plat.receiveShadow = true;
    scene.add(plat);
    const count = Math.round(lv.words / PER_CARD);
    const stack = new THREE.InstancedMesh(cardGeo, stackMat, count);
    stack.castShadow = true; stack.receiveShadow = true;
    // The harder the level, the deeper the pink of its cards.
    stack.userData.paint = painted({ colour: ['#fff1ea', '#fbd3da', '#f0a3b8', '#c98bb4'][i], size: 0.5, stroke: 0.45, wash: 0.9, line: 0.32, lift: -0.04 });
    for (let j = 0; j < count; j++) {
      v.copy(center).setY(0.34 + step + 0.025 + j * 0.062);
      v.x += (rand() - 0.5) * 0.05; v.z += (rand() - 0.5) * 0.05;
      q.setFromAxisAngle(Y, yaw + (rand() - 0.5) * 0.12);
      stack.setMatrixAt(j, mx.compose(v, q, one));
    }
    scene.add(stack);
    const top = 0.34 + count * 0.062;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(3.1, top + 0.8, 2.0), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.copy(center).setY((top + 0.6) / 2);
    hit.rotation.y = yaw;
    hit.userData.i = i;
    scene.add(hit);
    const label = ctx.label(lv.name, 'is-ink');
    label.pos.copy(center).setY(top + 0.55);
    const count2 = ctx.label(`${lv.words.toLocaleString('en-US')} words`, 'is-plain');
    count2.pos.copy(center).addScaledVector(n, -1.35).setY(0.15);
    return { lv, s, center, yaw, stack, count, top, hit, next: 0, label, count2 };
  });
  const hits = stations.map((st) => st.hit);

  // ------------------------------------------------------------------ the train
  const carGeo = roundedBox(1.55, 0.66, 0.82, 0.16, 3);
  const livery = (colour, bleach) => ({ colour, size: 0.32, stroke: 0.4, wash: 0.8, foot: [-0.33, 0.34, 0.3], line: 1, bleach });
  const cars = [gloss(RED, { roughness: 0.4, clearcoat: 0.6 }, livery('#c4141a', 0.4)), clay(0xf4f2ed, {}, livery('#fff0dc', 0.7)), clay(0xf4f2ed, {}, livery('#fff0dc', 0.7))].map((mat) => {
    const c = new THREE.Mesh(carGeo, mat);
    c.castShadow = true;
    scene.add(c);
    return c;
  });
  const windowMat = twin(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.3 }), { colour: '#4b5f86', size: 0.5, line: 0.5, stroke: 0.6 });
  cars.forEach((c) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.84), windowMat);
    w.position.y = 0.12;
    c.add(w);
  });
  // A red band along the two pale cars, and the ball riding on the last one. Painting only.
  const bandMat = painted({ colour: '#c4141a', size: 0.6, line: 0.3, bleach: 0.2 });
  cars.slice(1).forEach((c) => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.845), bandMat); b.position.y = -0.14; c.add(only(b, PAINT)); });
  const rider = temari(ctx, 0.4);
  rider.visible = false;
  scene.add(rider);
  const train = { s: 4, v: 0, target: 1, dwell: 0, state: 'run' };
  const GAP = 1.72;
  const STOP_AT = (i) => STATION_S[i] + GAP;   // middle car beside the platform

  // ------------------------------------------------------------------ the drawn card
  const face = canvasTexture(640, 448, (g, w, h, word, lvName) => {
    g.fillStyle = '#fbfaf7'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9d5cc'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    if (!word) return;
    g.fillStyle = '#d0140f'; g.font = `700 30px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(lvName, 30, 26);
    g.fillStyle = '#161616'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const size = word[0].length > 2 ? 150 : 176;
    g.font = `500 ${size}px ${FONT_JA}`;
    g.fillText(word[0], w / 2, 250);
    g.fillStyle = '#3a3a3a'; g.font = `400 62px ${FONT_JA}`;
    g.fillText(word[1], w / 2, 334);
    g.font = `500 42px ${FONT}`;
    let mean = word[2];
    while (g.measureText(mean).width > w - 60 && mean.length > 4) mean = mean.slice(0, -2);
    if (mean !== word[2]) mean = mean.replace(/[;,\s]+$/, '') + '…';
    g.fillText(mean, w / 2, 395);
  });
  const sheet = { colour: '#fff6ee', size: 0.3, stroke: 0.25, wash: 0.5, lift: 0.1 };
  const backMat = clay(0xf7f5f0, {}, { ...sheet, colour: '#f3a9bd' });
  const edgeMat = clay(0xefece5, {}, sheet);
  const faceMat = twin(new THREE.MeshStandardMaterial({ map: face.texture, roughness: 0.85 }), { ...sheet, map: face.texture, lift: 0.25, dark: 0.8 });
  // Box faces: +x, -x, +y (face), -y (back), +z, -z.
  const card = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.54), [edgeMat, edgeMat, faceMat, backMat, edgeMat, edgeMat]);
  card.castShadow = true;
  card.visible = false;
  scene.add(card);
  const drawn = { st: null, word: null, state: 'idle', t: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), from: new THREE.Vector3(), flat: new THREE.Quaternion(), up: new THREE.Quaternion(), turn: new Spring(0, 70, 9), rise: new Spring(0, 55, 8) };
  let lastWord = '';

  function faceCameraQuat(out) {
    const n = camera.position.clone().sub(drawn.pos).normalize();
    const upv = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(upv, n).normalize();
    const y = n;
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  function draw(i) {
    const st = stations[i];
    if (drawn.st) land(true);
    const word = st.lv.cards[st.next % st.lv.cards.length];
    st.next++;
    face.redraw(word, st.lv.name);
    drawn.st = st; drawn.word = word; drawn.state = 'up'; drawn.t = 0;
    stations.forEach((x) => { x.label.show = x !== st; x.count2.show = false; });
    st.stack.count = st.count - 1;
    drawn.from.copy(st.center).setY(st.top);
    drawn.pos.copy(drawn.from);
    drawn.flat.setFromAxisAngle(Y, st.yaw);
    drawn.rise.snap(0); drawn.rise.to = 1;
    drawn.turn.snap(0); drawn.turn.to = 1;
    card.visible = true;
    lastWord = `${st.lv.name} · ${word[0]} ${word[1]} · ${word[2]}`;
    ctx.announce?.(`${st.lv.name}: ${word[0]}, read ${word[1]}, meaning ${word[2]}.`);
  }
  function land(now) {
    const st = drawn.st;
    if (!st) return;
    if (now) { st.stack.count = st.count; card.visible = false; drawn.st = null; drawn.state = 'idle'; stations.forEach((x) => { x.label.show = x.count2.show = true; }); return; }
    drawn.state = 'down';
    drawn.vel.set(0, 1.2, 0);
  }

  // ------------------------------------------------------------------ the country it runs through, painting only
  scene.add(puddle([19, 9], { strength: 0.5, seed: 0.55 }));
  const plant = (s, off, opts) => { const p = at(s), t = tangentAt(s); scene.add(cherry(new THREE.Vector3(p.x - t.z * off, 0, p.z + t.x * off), opts)); };
  const blossoms = small ? 90 : 170;
  [[0.33, -3.0, 2.3, 1.45], [0.415, -3.9, 3.2, 1.9], [0.5, 4.4, 2.0, 1.2], [0.6, -4.6, 3.5, 2.1], [0.71, -2.8, 2.7, 1.7]].forEach(([u, off, height, spread], i) => plant(u * LEN, off, { height, spread, n: Math.round(blossoms * spread / 1.7), seed: i + 2 }));
  const petals = new Scatter(scene, {
    count: small ? 50 : 130, size: 0.36, seed: 31, small, every: 0.5, top: 5, ground: () => 0,
    spot: (r) => { const s = (0.24 + r() * 0.56) * LEN, p = at(s), t = tangentAt(s), o = (r() < 0.5 ? -1 : 1) * (0.8 + r() * 3.4); return [p.x - t.z * o, p.z + t.x * o]; },
  });

  // ------------------------------------------------------------------ framing
  const view = { w: 1, h: 1, wide: true };
  let scrollP = 0, hx = 0, hy = 0, htx = 0, hty = 0;
  function resize(w, h, layout) { view.w = w; view.h = h; view.wide = layout.wide; view.frame = layout.frame; }
  const target = stations.reduce((a, st) => a.add(st.center), new THREE.Vector3()).multiplyScalar(1 / stations.length).setY(1.1);
  function place() {
    const portrait = view.h > view.w * 1.05;
    // A phone's full-screen sheet: look down a little more and sit lower, between the note and the controls.
    const tall = !view.wide && view.h > view.w * 1.6;
    camera.fov = portrait ? 42 : 28;
    frame(camera, view.w, view.h, {
      target, radius: portrait ? 7.6 : 8.4, azim: 30 + scrollP * 8 + hx * 4, elev: (tall ? 38 : 29) - scrollP * 4 + hy * 3,
      at: view.wide ? [0.72, 0.53] : [0.5, tall ? 0.47 : portrait ? 0.4 : 0.44], fill: 1, keep: view.wide ? 1.6 : 0,
      ...view.frame,
    });
  }

  // ------------------------------------------------------------------ loop
  const tmpQ = new THREE.Quaternion(), hold = new THREE.Vector3(), tilt = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  const ride = { y: 0, v: 0, a: 0.6 };
  function placeTrain() {
    cars.forEach((c, i) => {
      const s = train.s - i * GAP;
      at(s, c.position); c.position.y = 0.48;
      const t = tangentAt(s);
      c.rotation.set(0, -Math.atan2(t.z, t.x), 0);
      const fade = Math.min(1, Math.min(s, LEN - s) / 3);
      c.visible = fade > 0.02;
      c.scale.setScalar(Math.max(0.001, Math.min(1, fade * 1.4)));
    });
    const last = cars[2];
    rider.visible = last.visible; rider.scale.copy(last.scale);
    rider.position.copy(last.position); rider.position.y += (0.33 + 0.38 + ride.y) * last.scale.y;
    rider.quaternion.setFromAxisAngle(Y, last.rotation.y).multiply(tilt.setFromAxisAngle(X, ride.a));
  }

  function update(dt, time, p) {
    scrollP = damp(scrollP, p, 6, dt);
    hx = damp(hx, htx, 3, dt); hy = damp(hy, hty, 3, dt);
    if (dt > 0) {
      if (train.state === 'run') {
        const goal = train.target < 4 ? STOP_AT(train.target) : LEN + 6;
        const d = goal - train.s;
        const want = Math.min(6, Math.max(0, d) * 1.6 + 0.25);
        train.v = damp(train.v, want, 2.2, dt);
        train.s += train.v * dt;
        if (train.target < 4 && d < 0.03) { train.s = goal; train.v = 0; train.state = 'dwell'; train.dwell = 3.4; draw(train.target); }
        if (train.target >= 4 && train.s >= LEN + 4) { train.s = 2; train.target = 0; }
      } else {
        train.dwell -= dt;
        if (train.dwell <= 0) { train.state = 'run'; train.target++; }
      }
    }
    // The ball rocks a little as the train pulls away.
    ride.v += (-60 * ride.y - 7 * ride.v) * dt; ride.y = Math.max(0, ride.y + ride.v * dt); ride.a = 0.6 + Math.sin(train.s * 1.7) * 0.16;
    placeTrain();
    petals.step(dt, null);

    // The drawn card: up on a spring, turn to face us, hold, then fall back on its stack.
    if (drawn.st) {
      drawn.t += dt;
      const st = drawn.st;
      if (drawn.state === 'up') {
        drawn.rise.step(dt); drawn.turn.step(dt);
        hold.copy(st.center).setY(Math.max(st.top, 1.2) + 2.5);
        hold.add(camera.position.clone().sub(st.center).setY(0).normalize().multiplyScalar(2.6));
        drawn.pos.lerpVectors(drawn.from, hold, drawn.rise.x);
        faceCameraQuat(drawn.up);
        card.quaternion.copy(drawn.flat).slerp(drawn.up, THREE.MathUtils.clamp(drawn.turn.x, -0.2, 1.2));
        if (drawn.t > 2.9 && dt > 0) land(false);
      } else if (drawn.state === 'down') {
        drawn.vel.y -= 26 * dt;
        drawn.pos.addScaledVector(drawn.vel, dt);
        drawn.pos.x = damp(drawn.pos.x, drawn.from.x, 5, dt);
        drawn.pos.z = damp(drawn.pos.z, drawn.from.z, 5, dt);
        tmpQ.copy(card.quaternion).slerp(drawn.flat, 1 - Math.exp(-7 * dt));
        card.quaternion.copy(tmpQ);
        if (drawn.pos.y <= drawn.from.y) {
          drawn.pos.y = drawn.from.y;
          if (Math.abs(drawn.vel.y) > 1.5) drawn.vel.y = -drawn.vel.y * 0.28;
          else land(true);
        }
      }
      card.position.copy(drawn.pos);
      // Lying on the stack it is stack-sized; held up it is big enough to read.
      const k = drawn.state === 'up' ? Math.min(1.1, Math.max(0, drawn.rise.x)) : Math.max(0, Math.min(1, (drawn.pos.y - drawn.from.y) / 2.2));
      card.scale.setScalar(0.57 + k * 0.78);
    }
    place();
  }

  function settle() {
    if (drawn.st) {
      drawn.rise.snap(1); drawn.turn.snap(1);
    }
    update(0, 0, scrollP);
  }

  const v2 = new THREE.Vector2();
  function pointer(type, ndc) {
    if (type === 'leave') { htx = hty = 0; if (ctx.el) ctx.el.style.cursor = ''; return false; }
    v2.set(ndc.x, ndc.y);
    const hit = pick(camera, v2, hits, false);
    if (type === 'hover') { htx = ndc.x; hty = ndc.y; if (ctx.el) ctx.el.style.cursor = hit ? 'pointer' : ''; return false; }
    if (type === 'tap' && hit) { draw(hit.object.userData.i); if (ctx.still) settle(); return true; }
    return false;
  }
  function act(name) {
    if (name === 'draw') {
      const i = train.state === 'dwell' ? train.target : Math.min(3, train.target);
      draw(i);
      if (ctx.still) settle();
    }
  }
  function status() {
    if (drawn.st) return lastWord;
    if (train.target < 4) { const lv = LEVELS[train.target]; return `Next stop ${lv.name} · ${lv.words.toLocaleString('en-US')} words`; }
    return 'Back to N5';
  }

  train.s = STOP_AT(0) - 3;
  placeTrain();
  return { scene, camera, resize, update, settle, pointer, status, act, petals, actions: true, shadowLight: rig.sun, ball: rider, land() { ride.y = 0.9; ride.v = 0; } };
}
