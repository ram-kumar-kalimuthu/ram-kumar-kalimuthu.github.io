// Ram Kumar K, portfolio. "One federated round": a physics sketch of the FedIDS-Bench
// model-poisoning result for the home page. Canvas 2D, no dependencies.
//
// The picture is a two-dimensional toy, not the experiment. Ten clients send an update
// to a shared model each round. Poisoned clients send updates five times larger, pointed
// the wrong way (the paper's attack flips and scales updates by gamma = 5). FedAvg averages
// every update; the trimmed mean first cuts int(0.2 x 10) = 2 values from each end of
// every coordinate, as the paper's code does.
//
// The number in the readout is not computed here. It is the balanced accuracy the paper
// measured for the same rule and attacker share: ten clients, model poisoning with
// gamma = 5, macro average over five datasets and five seeds
// (FedIDS-Bench results/report/tables/sweep_fraction.csv; 0 of 10 from the clean runs).
(() => {
  'use strict';
  const fig = document.querySelector('[data-round]');
  if (!fig) return;
  const canvas = fig.querySelector('canvas');
  const ctx = canvas && canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  fig.classList.add('is-live');

  const PAPER = {
    fedavg: [0.946, 0.770, 0.542, 0.514, 0.512],
    trimmed: [0.945, 0.937, 0.921, 0.601, 0.500],
  };
  const NAME = { fedavg: 'FedAvg', trimmed: 'Trimmed mean' };
  const N = 10;                 // clients, as in the paper's grids
  const TRIM = 2;               // int(0.2 x 10) values cut from each end of each coordinate
  const ETA = 0.6;              // how far one round moves the shared model
  const SIG = 0.12;             // scatter of honest updates
  const PUSH = 5 * 0.71;        // a poisoned update: five times a typical honest one
  const ANG = 25 * Math.PI / 180;
  const DIR = { x: Math.cos(ANG), y: Math.sin(ANG) };
  const ORDER = [2, 7, 4, 9, 0, 5, 1, 6, 3, 8];   // which client the + button poisons next
  // Colours come from the stylesheet, so the sketch follows the page's palette.
  const css = getComputedStyle(document.documentElement);
  const hex = (n, d) => { const v = css.getPropertyValue(n).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : d; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
  const INK = hex('--ink', '#111111'), INK2 = hex('--ink-2', '#595959'), RULE = hex('--rule-2', '#b9b9b9'), RED = hex('--accent', '#d0140f'), PANEL = hex('--paper-2', '#f2f2f1');
  const INKc = rgb(INK), REDc = rgb(RED);
  const BALL_SILVER = ['#ffffff', '#cdd0d5', '#7c8189'], BALL_RED = ['#ffa39b', '#f2483e', '#9e1d17'];
  const FONT = '"Schibsted Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const SEG = 12;               // rope segments per cable

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let still = motion.matches;

  // ---------------------------------------------------------------- state
  const model = { x: 0, y: 0 };           // shared model; 0 = trained, 1 = on the chance ring
  const trail = [];
  let rule = 'fedavg';
  let auto = true;                        // cycle the rule until the reader takes over
  let paused = false;
  let round = 0;
  let seed = 20260;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const gauss = () => { let u = 0; while (u === 0) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); };

  const clients = Array.from({ length: N }, (_, i) => ({
    i, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, ph: i * 1.71,
    poison: i === 2 || i === 7, pop: 0, popV: 0,
    train: -1, trainDur: 0.5, startAt: 0, sent: false, drag: false, tx: 0, ty: 0,
  }));
  const hub = { x: 0, y: 0, vx: 0, vy: 0, s: 0, sv: 0 };
  const ropes = clients.map(() => ({
    x: new Float32Array(SEG + 1), y: new Float32Array(SEG + 1),
    ox: new Float32Array(SEG + 1), oy: new Float32Array(SEG + 1), load: new Float32Array(SEG + 1),
  }));
  const particles = [];
  const fx = [];
  let pending = null;
  let phase = 'rest', phaseT = 0.35, pulseR = -1, ringA = 0, hover = null;

  // ---------------------------------------------------------------- the toy model
  function updates() {
    return clients.map((c) => {
      if (c.poison) { const s = PUSH * (1 + 0.06 * gauss()); return { x: s * DIR.x, y: s * DIR.y, poison: true }; }
      return { x: -model.x + SIG * gauss(), y: -model.y + SIG * gauss(), poison: false };
    });
  }
  function kept(vals) {
    const idx = vals.map((_, i) => i).sort((a, b) => vals[a] - vals[b] || a - b);
    const keep = vals.map(() => true);
    for (let j = 0; j < TRIM; j++) { keep[idx[j]] = false; keep[idx[idx.length - 1 - j]] = false; }
    return keep;
  }
  function aggregate(U, r) {
    if (r === 'fedavg') {
      let sx = 0, sy = 0;
      U.forEach((u) => { sx += u.x; sy += u.y; });
      return { x: sx / U.length, y: sy / U.length };
    }
    const kx = kept(U.map((u) => u.x)), ky = kept(U.map((u) => u.y));
    let sx = 0, sy = 0, nx = 0, ny = 0;
    U.forEach((u, i) => { if (kx[i]) { sx += u.x; nx++; } if (ky[i]) { sy += u.y; ny++; } });
    return { x: sx / nx, y: sy / ny };
  }
  function apply(U) {
    const a = aggregate(U, rule);
    model.x += ETA * a.x; model.y += ETA * a.y;
    const d = Math.hypot(model.x, model.y);
    if (d > 1) { model.x /= d; model.y /= d; }
  }
  function settle() {           // where the toy ends up for the current setting
    const keepSeed = seed; seed = 911;
    model.x = 0; model.y = 0;
    let ax = 0, ay = 0;
    for (let i = 0; i < 70; i++) { apply(updates()); if (i >= 40) { ax += model.x; ay += model.y; } }
    model.x = ax / 30; model.y = ay / 30;
    seed = keepSeed;
  }
  const poisonedCount = () => clients.reduce((n, c) => n + (c.poison ? 1 : 0), 0);

  // ---------------------------------------------------------------- layout
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 1, rx = 1, ry = 1;
  let nodeR = 9, hubR = 14, ringR = 34, fontPx = 12, small = false;
  function layout() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return false;
    W = r.width; H = r.height;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const wide = W >= 600;
    small = W < 480;
    ry = H * 0.37;
    rx = Math.min(W * (wide ? 0.33 : 0.42), ry * 1.75);
    cx = wide ? W - rx - Math.max(40, W * 0.07) : W / 2;
    cy = H / 2;
    R = ry * 0.74;
    nodeR = small ? 8 : 9.5;
    hubR = small ? 12 : 14;
    ringR = hubR + (small ? 16 : 20);
    fontPx = small ? 11.5 : 12;
    clients.forEach((c, i) => {
      const a = -Math.PI / 2 + (i + 0.5) * (2 * Math.PI / N);
      c.ax = cx + Math.cos(a) * rx; c.ay = cy + Math.sin(a) * ry;
      c.x = c.ax; c.y = c.ay; c.vx = 0; c.vy = 0; c.drag = false; c.train = -1;
    });
    hub.x = cx + model.x * R; hub.y = cy + model.y * R; hub.vx = 0; hub.vy = 0;
    resetRopes();
    particles.length = 0; fx.length = 0; pending = null; pulseR = -1;
    phase = 'rest'; phaseT = 0.25;
    return true;
  }
  function resetRopes() {
    ropes.forEach((r, k) => {
      const c = clients[k];
      for (let j = 0; j <= SEG; j++) {
        const t = j / SEG;
        r.x[j] = r.ox[j] = c.x + (hub.x - c.x) * t;
        r.y[j] = r.oy[j] = c.y + (hub.y - c.y) * t;
      }
    });
  }

  // ---------------------------------------------------------------- physics
  function stepBodies(h, time) {
    for (const c of clients) {
      let fx_, fy_;
      if (c.drag) {
        fx_ = 420 * (c.tx - c.x) - 32 * c.vx;
        fy_ = 420 * (c.ty - c.y) - 32 * c.vy;
      } else {
        const bx = c.ax + Math.sin(time * 0.8 + c.ph) * 2.2;
        const by = c.ay + Math.cos(time * 0.63 + c.ph * 1.3) * 2.2;
        fx_ = 60 * (bx - c.x) - 9 * c.vx;
        fy_ = 60 * (by - c.y) - 9 * c.vy;
      }
      c.vx += fx_ * h; c.vy += fy_ * h; c.x += c.vx * h; c.y += c.vy * h;
      c.popV += (-300 * c.pop - 15 * c.popV) * h; c.pop += c.popV * h;
    }
    const mx = cx + model.x * R, my = cy + model.y * R;
    hub.vx += (42 * (mx - hub.x) - 7 * hub.vx) * h;
    hub.vy += (42 * (my - hub.y) - 7 * hub.vy) * h;
    hub.x += hub.vx * h; hub.y += hub.vy * h;
    hub.sv += (-320 * hub.s - 15 * hub.sv) * h; hub.s += hub.sv * h;
  }
  function stepRopes(dt) {
    const g = 520 * dt * dt, damp = 0.986;
    for (let k = 0; k < N; k++) {
      const r = ropes[k], c = clients[k];
      for (let j = 1; j < SEG; j++) {
        const x = r.x[j], y = r.y[j];
        const vx = (x - r.ox[j]) * damp, vy = (y - r.oy[j]) * damp;
        r.ox[j] = x; r.oy[j] = y;
        r.x[j] = x + vx;
        r.y[j] = y + vy + g + r.load[j] * dt * dt;
      }
      r.x[0] = c.x; r.y[0] = c.y; r.x[SEG] = hub.x; r.y[SEG] = hub.y;
      const rest = Math.hypot(hub.x - c.x, hub.y - c.y) * 1.02 / SEG;
      for (let it = 0; it < 6; it++) {
        for (let j = 0; j < SEG; j++) {
          const dx = r.x[j + 1] - r.x[j], dy = r.y[j + 1] - r.y[j];
          const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
          const q = (d - rest) / d;
          if (j === 0) { r.x[1] -= dx * q; r.y[1] -= dy * q; }
          else if (j === SEG - 1) { r.x[j] += dx * q; r.y[j] += dy * q; }
          else { r.x[j] += dx * q * 0.5; r.y[j] += dy * q * 0.5; r.x[j + 1] -= dx * q * 0.5; r.y[j + 1] -= dy * q * 0.5; }
        }
      }
    }
  }
  function ropeAt(k, u) {
    const r = ropes[k];
    const f = Math.min(SEG - 1e-4, Math.max(0, u * SEG));
    const j = Math.floor(f), t = f - j;
    return { x: r.x[j] + (r.x[j + 1] - r.x[j]) * t, y: r.y[j] + (r.y[j + 1] - r.y[j]) * t, j, t };
  }

  // ---------------------------------------------------------------- one round
  function startRound() {
    round++;
    if (auto && round > 1 && (round - 1) % 5 === 0) setRule(rule === 'fedavg' ? 'trimmed' : 'fedavg', false);
    const U = updates();
    const kx = kept(U.map((u) => u.x)), ky = kept(U.map((u) => u.y));
    pending = { U, cut: U.map((u, i) => u.poison && !kx[i] && !ky[i]) };
    pulseR = 0;
    clients.forEach((c) => {
      c.startAt = Math.hypot(c.x - hub.x, (c.y - hub.y) * (rx / ry)) / 520;
      c.trainDur = 0.25 + rand() * 0.35;
      c.train = -1; c.sent = false;
    });
    phase = 'run'; phaseT = 0;
  }
  function launch(k) {
    const u = pending.U[k];
    particles.push({ k, u: 0, t: 0, dur: 0.72 + rand() * 0.14, poison: u.poison, cut: pending.cut[k], free: false, x: 0, y: 0, vx: 0, vy: 0, life: 1, tr: [] });
  }
  function advance(dt) {
    phaseT += dt;
    if (pulseR >= 0) { pulseR += 520 * dt; if (pulseR > Math.max(rx, ry) + 40) pulseR = -1; }
    ringA += ((rule === 'trimmed' ? 1 : 0) - ringA) * (1 - Math.exp(-dt * 7));
    for (const r of ropes) r.load.fill(0);

    if (phase === 'rest' && phaseT >= 0.45) startRound();
    if (phase === 'run') {
      clients.forEach((c, k) => {
        if (c.sent) return;
        if (c.train < 0 && phaseT >= c.startAt) c.train = 0;
        if (c.train >= 0) {
          c.train += dt / c.trainDur;
          if (c.train >= 1) { c.train = -1; c.sent = true; launch(k); }
        }
      });
    }

    for (const p of particles) {
      if (p.done) continue;
      if (p.free) {
        p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt / 0.9;
        if (p.life <= 0 || p.y > H + 20) p.done = true;
      } else {
        p.t += dt;
        const u = Math.min(1, p.t / p.dur);
        p.u = 0.5 - 0.5 * Math.cos(Math.PI * u);
        const at = ropeAt(p.k, p.u);
        p.x = at.x; p.y = at.y;
        const w = p.poison ? 3600 : 800;
        const r = ropes[p.k];
        r.load[at.j] += w * (1 - at.t); r.load[at.j + 1] += w * at.t;
        const dh = Math.hypot(p.x - hub.x, p.y - hub.y);
        if (p.cut && rule === 'trimmed' && dh <= ringR) bounce(p, dh);
        else if (u >= 1) absorb(p);
      }
      p.tr.push(p.x, p.y);
      if (p.tr.length > 12) p.tr.splice(0, 2);
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].done) particles.splice(i, 1);

    if (phase === 'run' && pending && clients.every((c) => c.sent) && !particles.some((p) => !p.free && !p.done)) {
      apply(pending.U);
      trail.push({ x: model.x, y: model.y });
      if (trail.length > 7) trail.shift();
      pending = null; phase = 'rest'; phaseT = 0;
    }
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > fx[i].dur) fx.splice(i, 1); }
  }
  function bounce(p, dh) {
    const nx = (p.x - hub.x) / (dh || 1), ny = (p.y - hub.y) / (dh || 1);
    p.free = true; p.life = 1;
    p.vx = nx * 250 + (rand() - 0.5) * 90;
    p.vy = ny * 250 - 140;
    const a = Math.atan2(ny, nx);
    fx.push({ type: 'arc', a, t: 0, dur: 0.55 });
    fx.push({ type: 'spark', x: hub.x + nx * ringR, y: hub.y + ny * ringR, a, t: 0, dur: 0.4 });
  }
  function absorb(p) {
    p.done = true;
    const r = ropes[p.k];
    let tx = r.x[SEG] - r.x[SEG - 2], ty = r.y[SEG] - r.y[SEG - 2];
    const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
    const imp = p.poison ? 150 : 26;
    hub.vx += tx * imp; hub.vy += ty * imp;
    hub.sv += p.poison ? 4 : 1.1;
    if (p.poison) fx.push({ type: 'ring', t: 0, dur: 0.6 });
  }

  // ---------------------------------------------------------------- pointer play
  function local(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hit(p, slop) {
    let best = null, bd = Infinity;
    for (const c of clients) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = c; } }
    return bd <= nodeR + slop ? best : null;
  }
  function strum(a, b) {
    let vx = b.x - a.x, vy = b.y - a.y;
    const m = Math.hypot(vx, vy);
    if (m < 0.5) return;
    if (m > 10) { vx *= 10 / m; vy *= 10 / m; }
    for (const r of ropes) {
      for (let j = 1; j < SEG; j++) {
        const px = r.x[j], py = r.y[j];
        const t = Math.max(0, Math.min(1, ((px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y)) / (m * m)));
        const qx = a.x + (b.x - a.x) * t, qy = a.y + (b.y - a.y) * t;
        if (Math.hypot(px - qx, py - qy) < 14) { r.ox[j] -= vx * 0.3; r.oy[j] -= vy * 0.3; }
      }
    }
  }
  function shock(p) {
    const RAD = 170;
    for (const r of ropes) {
      for (let j = 1; j < SEG; j++) {
        const dx = r.x[j] - p.x, dy = r.y[j] - p.y, d = Math.hypot(dx, dy);
        if (d < RAD && d > 0.1) { const s = (1 - d / RAD) * 7 / d; r.ox[j] -= dx * s; r.oy[j] -= dy * s; }
      }
    }
    for (const c of clients) {
      const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy);
      if (d < RAD && d > 0.1) { const s = (1 - d / RAD) * 340 / d; c.vx += dx * s; c.vy += dy * s; }
    }
    fx.push({ type: 'shock', x: p.x, y: p.y, t: 0, dur: 0.7 });
  }
  let drag = null, down = null, last = null;
  canvas.addEventListener('pointerdown', (e) => {
    const p = local(e);
    const c = hit(p, e.pointerType === 'touch' ? 16 : 10);
    if (c) {
      down = { x: p.x, y: p.y, t: performance.now(), moved: false };
      drag = c;
      if (!still) { c.drag = true; c.tx = p.x; c.ty = p.y; }
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* not capturable */ }
    } else if (!still) {
      shock(p);
    }
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (drag) {
      drag.tx = Math.max(0, Math.min(W, p.x)); drag.ty = Math.max(0, Math.min(H, p.y));
      if (Math.hypot(p.x - down.x, p.y - down.y) > 6) down.moved = true;
    } else {
      if (last && !still) strum(last, p);
      const h = e.pointerType === 'mouse' ? hit(p, 6) : null;
      if (h !== hover) { hover = h; canvas.style.cursor = h ? 'pointer' : ''; if (still) draw(); }
    }
    last = p;
  });
  const end = (e) => {
    if (!drag) return;
    const tap = e.type === 'pointerup' && down && !down.moved && performance.now() - down.t < 400;
    drag.drag = false;
    if (tap) toggle(drag);
    drag = null; down = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { last = null; if (hover) { hover = null; canvas.style.cursor = ''; if (still) draw(); } });

  // ---------------------------------------------------------------- controls and readout
  const q = (s) => fig.querySelector(s);
  const out = { rule: q('[data-r="rule"]'), k: [...fig.querySelectorAll('[data-r="k"]')], num: q('[data-r="num"]'), unit: q('[data-r="unit"]'), live: q('[data-r="live"]') };
  const ruleBtns = [...fig.querySelectorAll('[data-rule]')];
  const minus = q('[data-step="-1"]'), plus = q('[data-step="1"]'), pauseBtn = q('[data-pause]');
  let shown = null, numAnim = 0;

  function refresh() {
    if (still) renderStill();
    else if (!running()) { ringA = rule === 'trimmed' ? 1 : 0; draw(); }
  }
  function setRule(r, byReader) {
    rule = r;
    readout(byReader);
    if (byReader) refresh();
  }
  function toggle(c) {
    auto = false;
    c.poison = !c.poison;
    c.popV = 5;
    readout(true);
    refresh();
  }
  function stepCount(d) {
    auto = false;
    if (d > 0) { const i = ORDER.find((j) => !clients[j].poison); if (i != null) { clients[i].poison = true; clients[i].popV = 5; } }
    else { const i = [...ORDER].reverse().find((j) => clients[j].poison); if (i != null) { clients[i].poison = false; clients[i].popV = 5; } }
    readout(true);
    refresh();
  }
  function readout(announce) {
    const k = poisonedCount();
    const v = k <= 4 ? PAPER[rule][k] : null;
    if (out.rule) out.rule.textContent = NAME[rule];
    out.k.forEach((el) => { el.textContent = String(k); });
    if (out.unit) out.unit.textContent = v == null ? 'Not measured: the paper stopped at 4 of 10' : 'Balanced accuracy the paper measured';
    ruleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rule === rule)));
    if (minus) minus.disabled = k === 0;
    if (plus) plus.disabled = k === N;
    number(v);
    if (announce && out.live) {
      out.live.textContent = `${NAME[rule]}, ${k} of 10 clients poisoned: ` + (v == null ? 'not measured in the paper.' : `balanced accuracy ${v.toFixed(3)} in the paper.`);
    }
  }
  function number(v) {
    const el = out.num;
    if (!el) return;
    cancelAnimationFrame(numAnim);
    el.classList.toggle('hot', v != null && v < 0.65);
    if (v == null) { el.textContent = '—'; shown = null; return; }
    if (still || shown == null) { el.textContent = v.toFixed(3); shown = v; return; }
    const from = shown, t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - t, 3);
      shown = from + (v - from) * e;
      el.textContent = shown.toFixed(3);
      if (t < 1) numAnim = requestAnimationFrame(tick);
    };
    numAnim = requestAnimationFrame(tick);
  }
  ruleBtns.forEach((b) => b.addEventListener('click', () => { auto = false; setRule(b.dataset.rule, true); }));
  if (minus) minus.addEventListener('click', () => stepCount(-1));
  if (plus) plus.addEventListener('click', () => stepCount(1));
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      pauseBtn.textContent = paused ? 'Play' : 'Pause';
      wake();
    });
  }

  // ---------------------------------------------------------------- drawing
  const shadow = (() => {
    const s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,0.26)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.09)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return s;
  })();
  function text(str, x, y, align, color, weight) {
    ctx.font = `${weight || 500} ${fontPx}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = PANEL;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  // Clients and the model are lit balls: silver for honest, red for poisoned.
  function ball(x, y, r, stops) {
    const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
    g.addColorStop(0, stops[0]); g.addColorStop(0.5, stops[1]); g.addColorStop(1, stops[2]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function disc(x, y, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 1; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Chance ring and the trained model.
    ctx.save();
    ctx.setLineDash([2, 4]); ctx.lineWidth = 1.2; ctx.strokeStyle = RULE;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const la = ANG + Math.PI;
    text('Chance · 0.50', cx + Math.cos(la) * (R + 9), cy + Math.sin(la) * (R + 9), 'right', INK2);
    ctx.strokeStyle = `rgba(${INKc},0.55)`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7); ctx.stroke();
    const away = Math.hypot(hub.x - cx, hub.y - cy);
    const ta = Math.max(0, Math.min(1, (away - ringR - 10) / 22));
    if (ta > 0) { ctx.globalAlpha = ta; text('Trained model', cx, cy - 18, 'center', INK2); ctx.globalAlpha = 1; }

    // Where the shared model has been, one dot per round.
    if (trail.length > 1) {
      ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${INKc},0.14)`;
      ctx.beginPath();
      trail.forEach((p, i) => { const x = cx + p.x * R, y = cy + p.y * R; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      trail.forEach((p, i) => { ctx.globalAlpha = 0.12 + 0.38 * (i / (trail.length - 1)); disc(cx + p.x * R, cy + p.y * R, 2.2, INK); });
      ctx.globalAlpha = 1;
    }

    // The model going out to the clients.
    if (pulseR > 0) {
      const a = Math.max(0, 1 - pulseR / (Math.max(rx, ry) + 40));
      ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${INKc},${0.22 * a})`;
      ctx.beginPath(); ctx.ellipse(hub.x, hub.y, pulseR, pulseR * (ry / rx), 0, 0, Math.PI * 2); ctx.stroke();
    }

    // Cables.
    ropes.forEach((r, k) => {
      const c = clients[k];
      ctx.beginPath(); ctx.moveTo(r.x[0], r.y[0]);
      for (let j = 1; j < SEG; j++) ctx.quadraticCurveTo(r.x[j], r.y[j], (r.x[j] + r.x[j + 1]) / 2, (r.y[j] + r.y[j + 1]) / 2);
      ctx.lineTo(r.x[SEG], r.y[SEG]);
      ctx.lineWidth = c.poison ? 1.3 : 1.1;
      ctx.strokeStyle = c.poison ? `rgba(${REDc},0.5)` : `rgba(${INKc},0.28)`;
      ctx.stroke();
    });

    // Trim ring.
    if (ringA > 0.02) {
      ctx.save();
      ctx.globalAlpha = ringA;
      ctx.setLineDash([3, 4]);
      ctx.lineDashOffset = still ? 0 : -performance.now() / 60;
      ctx.lineWidth = 1.3; ctx.strokeStyle = `rgba(${INKc},0.62)`;
      ctx.beginPath(); ctx.arc(hub.x, hub.y, ringR * (0.85 + 0.15 * ringA), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Effects.
    for (const f of fx) {
      const t = f.t / f.dur, e = 1 - t;
      if (f.type === 'arc') {
        ctx.lineWidth = 2.6; ctx.strokeStyle = `rgba(${REDc},${e})`; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(hub.x, hub.y, ringR, f.a - 0.34, f.a + 0.34); ctx.stroke(); ctx.lineCap = 'butt';
      } else if (f.type === 'spark') {
        ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(${REDc},${e})`;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = f.a + (i - 3) * 0.36, r0 = 3 + 10 * t, r1 = r0 + 5 * e + 2;
          ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0); ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
        }
        ctx.stroke();
      } else if (f.type === 'ring') {
        ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(${REDc},${0.8 * e})`;
        ctx.beginPath(); ctx.arc(hub.x, hub.y, hubR + 4 + 26 * t, 0, Math.PI * 2); ctx.stroke();
      } else if (f.type === 'shock') {
        ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${INKc},${0.3 * e})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, 8 + 150 * t, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // Updates in flight: honest ones small, poisoned ones red with five times the area.
    for (const p of particles) {
      const r = p.poison ? 3.1 * Math.sqrt(5) : 3.1;
      const col = p.poison ? REDc : INKc;
      const life = p.free ? Math.max(0, p.life) : 1;
      if (p.tr.length >= 4) {
        ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(${col},${0.18 * life})`;
        ctx.beginPath(); ctx.moveTo(p.tr[0], p.tr[1]);
        for (let i = 2; i < p.tr.length; i += 2) ctx.lineTo(p.tr[i], p.tr[i + 1]);
        ctx.stroke(); ctx.lineCap = 'butt';
      }
      ctx.globalAlpha = life;
      disc(p.x, p.y, r, p.poison ? RED : INK);
      ctx.globalAlpha = 1;
    }

    // Clients.
    for (const c of clients) {
      const r = nodeR * (1 + c.pop);
      ctx.drawImage(shadow, c.x - r * 1.7, c.y - r * 0.9 + r * 0.75, r * 3.4, r * 1.8 * 1.2);
      const hot = hover === c || c.drag;
      ball(c.x, c.y, r, c.poison ? BALL_RED : BALL_SILVER);
      if (hot) disc(c.x, c.y, r + 1.6, null, c.poison ? RED : INK, 1.4);
      if (c.train >= 0) {
        ctx.lineWidth = 1.6; ctx.strokeStyle = c.poison ? RED : INK2;
        ctx.beginPath(); ctx.arc(c.x, c.y, r + 4.5, -Math.PI / 2, -Math.PI / 2 + c.train * Math.PI * 2); ctx.stroke();
      }
    }

    // The shared model.
    const hr = hubR * (1 + hub.s);
    ctx.drawImage(shadow, hub.x - hr * 1.8, hub.y - hr * 0.2, hr * 3.6, hr * 2.2);
    ball(hub.x, hub.y, hr, BALL_SILVER);
    disc(hub.x, hub.y, hr * 0.42, null, PANEL, 1.5);
    text('Shared model', hub.x - Math.max(hr + 9, ringA * (ringR + 8)), hub.y, 'right', INK, 600);

    if (round > 0 && !still) text(`Round ${round}`, W - 14, H - 14, 'right', INK2);
  }

  // ---------------------------------------------------------------- reduced motion: one still frame
  function renderStill() {
    if (!W) return;
    settle();
    hub.x = cx + model.x * R; hub.y = cy + model.y * R; hub.s = 0;
    clients.forEach((c) => { c.x = c.ax; c.y = c.ay; c.pop = 0; c.train = -1; });
    resetRopes();
    for (const r of ropes) r.load.fill(0);
    for (let i = 0; i < 120; i++) stepRopes(1 / 60);
    ringA = rule === 'trimmed' ? 1 : 0;
    trail.length = 0; fx.length = 0; particles.length = 0;
    const U = updates();
    const kx = kept(U.map((u) => u.x)), ky = kept(U.map((u) => u.y));
    clients.forEach((c, k) => {
      const cut = rule === 'trimmed' && c.poison && !kx[k] && !ky[k];
      let at = ropeAt(k, 0.6);
      if (cut) {
        for (let u = 0.6; u < 1; u += 0.01) { at = ropeAt(k, u); if (Math.hypot(at.x - hub.x, at.y - hub.y) <= ringR + (c.poison ? 6 : 3)) break; }
        fx.push({ type: 'arc', a: Math.atan2(at.y - hub.y, at.x - hub.x), t: 0.12, dur: 0.55 });
      }
      particles.push({ k, x: at.x, y: at.y, poison: c.poison, free: false, life: 1, tr: [] });
    });
    draw();
  }

  // ---------------------------------------------------------------- loop
  let raf = 0, lastT = 0, acc = 0, clock = 0, visible = false;
  const running = () => !still && !paused && visible && !document.hidden && W > 0;
  function wake() { if (!raf && running()) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if (!running()) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    advance(dt);
    acc += dt;
    let n = 0;
    while (acc >= 1 / 120 && n < 8) {
      stepBodies(1 / 120, clock); clock += 1 / 120; acc -= 1 / 120; n++;
      if (n % 2 === 0) stepRopes(1 / 60);
    }
    if (n % 2 === 1) stepRopes(1 / 120);
    draw();
    raf = requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(() => {
    if (!layout()) return;
    if (still) renderStill(); else draw();
  });
  ro.observe(canvas);
  const io = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    wake();
  }, { threshold: 0.01 });
  io.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  const onMotion = (e) => {
    still = e.matches;
    fig.classList.toggle('is-still', still);
    if (still) { cancelAnimationFrame(raf); raf = 0; renderStill(); } else { layout(); wake(); }
  };
  if (motion.addEventListener) motion.addEventListener('change', onMotion);
  fig.classList.toggle('is-still', still);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (still) renderStill(); else draw(); });
  readout(false);
})();
