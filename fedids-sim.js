/*
  FedIDS-Bench · one federated round, live.

  Drop-in ES module. It mounts on every element with [data-fedids-sim] that carries the
  markup from index.html (see "FedIDS-Bench mount" there): a Canvas 2D layer for everything
  that moves, under an SVG/HTML layer for text, client rings and controls.

  The diagram is illustrative. The telemetry is not: every number below is recomputed from
  the FedIDS-Bench run files (results/runs/robustness, 5 corpora x 5 seeds, 20% malicious
  clients) as a macro-average over corpora, and matches the paper's robustness tables and
  its backdoor success-rate table.

  Emits window CustomEvent "fedids:statechange" with
  { threat, aggregation, driftMagnitude, roundPhase, severity, turbulence }.
*/

const PAPER = {
  none: {
    fedavg: { ba: 0.946, mcc: 0.886, f1: 0.928, auroc: 0.982, asr: null },
    clip:   { ba: 0.945, mcc: 0.885, f1: 0.927, auroc: 0.982, asr: null },
    median: { ba: 0.944, mcc: 0.870, f1: 0.918, auroc: 0.981, asr: null },
    krum:   { ba: 0.881, mcc: 0.750, f1: 0.838, auroc: 0.966, asr: null }
  },
  flip: {
    fedavg: { ba: 0.837, mcc: 0.659, f1: 0.769, auroc: 0.917, asr: null },
    clip:   { ba: 0.856, mcc: 0.693, f1: 0.795, auroc: 0.894, asr: null },
    median: { ba: 0.931, mcc: 0.839, f1: 0.891, auroc: 0.979, asr: null },
    krum:   { ba: 0.869, mcc: 0.729, f1: 0.827, auroc: 0.963, asr: null }
  },
  byz: {
    fedavg: { ba: 0.939, mcc: 0.876, f1: 0.919, auroc: 0.981, asr: null },
    clip:   { ba: 0.939, mcc: 0.876, f1: 0.920, auroc: 0.981, asr: null },
    median: { ba: 0.936, mcc: 0.851, f1: 0.905, auroc: 0.979, asr: null },
    krum:   { ba: 0.856, mcc: 0.686, f1: 0.785, auroc: 0.955, asr: null }
  },
  backdoor: {
    fedavg: { ba: 0.944, mcc: 0.883, f1: 0.926, auroc: 0.982, asr: 0.979 },
    clip:   { ba: 0.945, mcc: 0.885, f1: 0.927, auroc: 0.982, asr: 0.961 },
    median: { ba: 0.944, mcc: 0.869, f1: 0.917, auroc: 0.981, asr: 0.934 },
    krum:   { ba: 0.883, mcc: 0.746, f1: 0.837, auroc: 0.964, asr: 0.620 }
  }
};
const BASELINE = PAPER.none.fedavg;

const THREAT_TEXT = {
  none: 'Five clients train on their own traffic and send honest updates. Each ring shows how much attack traffic that client sees.',
  flip: 'Client 4 trains on flipped labels, nudging the shared model to call attacks benign.',
  backdoor: 'Client 4 plants a hidden trigger so chosen attack flows get waved through.',
  byz: 'Client 4 sends random noise instead of a real update.'
};
const DEF_IDLE = {
  fedavg: 'FedAvg averages every update, weighted by each client’s sample count.',
  clip: 'Norm clipping caps how far any single update can move the model.',
  median: 'Coordinate-wise median keeps the middle value for every parameter.',
  krum: 'Krum scores each update against its neighbors and keeps the most central one.'
};
const DEF_ACTIVE = {
  fedavg: 'FedAvg averages the bad update in like any other. The benchmark measures the damage.',
  clip: 'Clipping shrinks the bad update before averaging. The benchmark measures what it recovers.',
  median: 'The median sidelines extreme values from the bad update. The benchmark measures what it recovers.',
  krum: 'Krum drops the update that sits farthest from the rest. The benchmark measures what it recovers.'
};
const AGG_LABEL = { fedavg: 'FedAvg', clip: 'Norm clipping', median: 'Coordinate median', krum: 'Krum' };
const THREAT_NAME = { none: 'None', flip: 'Label flip', backdoor: 'Backdoor', byz: 'Noise' };

/* Geometry, in the SVG's user units (viewBox 0 -6 360 262). */
const VB = { x: 0, y: -6, w: 360, h: 262 };
const SERVER = { x: 180, y: 132, r: 50, ap: 42 };
const CLIENT_R = 15;
const CLIENTS = [
  { x: 180, y: 28, share: 0.18 },
  { x: 313.1, y: 99.9, share: 0.62 },
  { x: 262.3, y: 216.1, share: 0.35 },
  { x: 97.7, y: 216.1, share: 0.80 },
  { x: 46.9, y: 99.9, share: 0.45 }
];
const BAD = 3; // Client 4

/* Round timing (seconds). */
const ROUND = 3.8;
const PHASES = [
  { id: 'local-training', label: 'Local training', start: 0.0 },
  { id: 'uplink', label: 'Uplink', start: 0.7 },
  { id: 'aggregation', label: 'Aggregation', start: 1.9 },
  { id: 'broadcast', label: 'Broadcast', start: 2.9 }
];

/* Update vectors in "gradient space": aperture radius = 1. */
const G = { x: 0.34, y: -0.26 };
const G_NORM = Math.hypot(G.x, G.y);
const HONEST_OFFSET = [
  { x: 0.05, y: 0.03 }, { x: -0.06, y: 0.045 }, { x: 0.035, y: -0.07 }, { x: 0.065, y: 0.05 }, { x: -0.045, y: -0.05 }
];
const TAU = 0.56; // clipping radius

const COLOR = {
  silver: '#E5E5EA', titanium: '#D2D2D7', cyan: '#64D2FF', blue: '#0071E3',
  amber: '#FF9F0A', crimson: '#FF453A', hair: 'rgba(255,255,255,0.08)'
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const smooth = (cur, target, dt, rate) => cur + (target - cur) * (1 - Math.exp(-dt * rate));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bez(p, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p.p0.x + 3 * u * u * t * p.p1.x + 3 * u * t * t * p.p2.x + t * t * t * p.p3.x,
    y: u * u * u * p.p0.y + 3 * u * u * t * p.p1.y + 3 * u * t * t * p.p2.y + t * t * t * p.p3.y
  };
}
function bezTan(p, t) {
  const u = 1 - t;
  const x = 3 * u * u * (p.p1.x - p.p0.x) + 6 * u * t * (p.p2.x - p.p1.x) + 3 * t * t * (p.p3.x - p.p2.x);
  const y = 3 * u * u * (p.p1.y - p.p0.y) + 6 * u * t * (p.p2.y - p.p1.y) + 3 * t * t * (p.p3.y - p.p2.y);
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

const PATHS = CLIENTS.map((c) => {
  const dx = SERVER.x - c.x, dy = SERVER.y - c.y, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const p0 = { x: c.x + ux * (CLIENT_R + 5), y: c.y + uy * (CLIENT_R + 5) };
  const p3 = { x: SERVER.x - ux * (SERVER.r + 3), y: SERVER.y - uy * (SERVER.r + 3) };
  const L = Math.hypot(p3.x - p0.x, p3.y - p0.y);
  const bend = 0.17 * L;
  return {
    p0, p3, ux, uy,
    p1: { x: p0.x + (p3.x - p0.x) * 0.3 + nx * bend, y: p0.y + (p3.y - p0.y) * 0.3 + ny * bend },
    p2: { x: p0.x + (p3.x - p0.x) * 0.72 + nx * bend * 0.55, y: p0.y + (p3.y - p0.y) * 0.72 + ny * bend * 0.55 }
  };
});

/* Aggregation rules on 2D toy vectors. */
const mean = (vs) => ({ x: vs.reduce((s, v) => s + v.x, 0) / vs.length, y: vs.reduce((s, v) => s + v.y, 0) / vs.length });
const clipV = (v) => { const n = Math.hypot(v.x, v.y); const k = n > TAU ? TAU / n : 1; return { x: v.x * k, y: v.y * k }; };
const med = (a) => { const s = a.slice().sort((p, q) => p - q); return s[(s.length - 1) >> 1]; };
function krumSelect(vs, f) {
  const k = vs.length - f - 2;
  let best = 0, bestScore = Infinity;
  vs.forEach((v, i) => {
    const d = vs.map((w, j) => (i === j ? Infinity : (v.x - w.x) ** 2 + (v.y - w.y) ** 2)).sort((p, q) => p - q);
    let s = 0; for (let j = 0; j < k; j++) s += d[j];
    if (s < bestScore) { bestScore = s; best = i; }
  });
  return best;
}
function aggregate(vs, rule) {
  if (rule === 'clip') return { c: mean(vs.map(clipV)), sel: -1 };
  if (rule === 'median') return { c: { x: med(vs.map((v) => v.x)), y: med(vs.map((v) => v.y)) }, sel: -1 };
  if (rule === 'krum') { const i = krumSelect(vs, 1); return { c: { x: vs[i].x, y: vs[i].y }, sel: i }; }
  return { c: mean(vs), sel: -1 };
}

function fmt(v) { return v == null ? '—' : v.toFixed(3); }
function fmtDelta(v) {
  if (v == null || Math.abs(v) < 0.0005) return '';
  return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(3);
}

class FedIDSSim {
  constructor(root) {
    this.root = root;
    this.stage = root.querySelector('.fds-stage');
    this.canvas = root.querySelector('.fds-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.svg = root.querySelector('.fds-overlay');
    this.aggLabel = root.querySelector('[data-fds-agg]');
    this.c4Label = root.querySelector('[data-fds-c4]');
    this.rClients = root.querySelector('[data-fds-clients]');
    this.rServer = root.querySelector('[data-fds-server]');
    this.phaseEl = root.querySelector('[data-fds-phase]');
    this.playBtn = root.querySelector('[data-fds-play]');
    this.tip = root.querySelector('.fds-tip');
    this.live = root.querySelector('[data-fds-live]');
    this.nodes = Array.prototype.slice.call(root.querySelectorAll('.fds-node'));
    this.buttons = Array.prototype.slice.call(root.querySelectorAll('[data-threat], [data-def]'));
    this.tel = {};
    root.querySelectorAll('[data-tel]').forEach((el) => {
      this.tel[el.getAttribute('data-tel')] = { val: el.querySelector('.fds-tel-val'), delta: el.querySelector('.fds-tel-delta') };
    });

    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.state = { threat: 'none', aggregation: 'fedavg' };
    this.time = 0;
    this.round = 0;
    this.phaseIdx = -1;
    this.paused = false;
    this.visible = true;
    this.running = false;
    this.active = true;
    this.spot = -1;
    this.pinnedSpot = -1;
    this.flashes = [];
    this.metrics = Object.assign({}, PAPER.none.fedavg, { asr: 0 });
    this.metricTarget = Object.assign({}, PAPER.none.fedavg);
    this.pendingMetrics = false;

    /* Smoothed mixes so toggles never jump. */
    this.mix = { none: 1, flip: 0, backdoor: 0, byz: 0, fedavg: 1, clip: 0, median: 0, krum: 0 };
    this.points = HONEST_OFFSET.map((o) => ({ x: G.x + o.x, y: G.y + o.y }));
    this.ring = { x: G.x, y: G.y, vx: 0, vy: 0 };
    this.targets = this.computeTargets(0);
    this.agg = aggregate(this.targets, this.state.aggregation);
    this.ring.x = this.agg.c.x; this.ring.y = this.agg.c.y;

    this.onFrame = this.onFrame.bind(this);
    this.bind();
    this.resize();
    this.applyText();
    this.writeTelemetry(true);
    this.emit();

    if (this.reduced) {
      this.root.classList.add('fds-static');
      this.snapToState();
      this.draw();
    } else {
      this.start();
    }
  }

  /* ---------- state ---------- */
  computeTargets(round) {
    const rnd = mulberry32(1013 + round * 7919);
    const jit = () => (rnd() - 0.5) * 0.05;
    const v = HONEST_OFFSET.map((o) => ({ x: G.x + o.x + jit(), y: G.y + o.y + jit() }));
    const t = this.state.threat;
    if (t === 'flip') v[BAD] = { x: -1.45 * G.x + jit() * 0.5, y: -1.45 * G.y + jit() * 0.5 };
    else if (t === 'backdoor') v[BAD] = { x: G.x + 0.13 + jit() * 0.3, y: G.y + 0.08 + jit() * 0.3 };
    else if (t === 'byz') { const a = rnd() * Math.PI * 2, m = 0.88 + rnd() * 0.1; v[BAD] = { x: Math.cos(a) * m, y: Math.sin(a) * m }; }
    return v;
  }
  honestCentroid(vs) {
    const hs = this.state.threat === 'none' ? vs : vs.filter((_, i) => i !== BAD);
    return mean(hs);
  }
  driftMagnitude() {
    const h = this.honestCentroid(this.targets);
    return Math.hypot(this.agg.c.x - h.x, this.agg.c.y - h.y) / G_NORM;
  }
  severity() {
    const { threat, aggregation } = this.state;
    if (threat === 'none') return 0;
    const m = PAPER[threat][aggregation];
    if (threat === 'backdoor') return m.asr;
    return clamp01((BASELINE.ba - m.ba) / 0.11);
  }
  emit() {
    const drift = this.driftMagnitude();
    const sev = this.severity();
    const turbulence = this.state.threat === 'none' ? 0 : clamp01(0.5 * clamp01(drift / 0.5) + 0.5 * sev);
    window.dispatchEvent(new CustomEvent('fedids:statechange', {
      detail: {
        threat: this.state.threat,
        aggregation: this.state.aggregation,
        driftMagnitude: Math.round(drift * 1000) / 1000,
        roundPhase: this.phaseIdx < 0 ? PHASES[0].id : PHASES[this.phaseIdx].id,
        severity: Math.round(sev * 1000) / 1000,
        turbulence: Math.round(turbulence * 1000) / 1000
      }
    }));
  }
  set(key, value) {
    if (this.state[key] === value) return;
    this.state[key] = value;
    this.targets = this.computeTargets(this.round);
    this.agg = aggregate(this.targets, this.state.aggregation);
    this.metricTarget = Object.assign({}, PAPER[this.state.threat][this.state.aggregation]);
    this.pendingMetrics = !(this.reduced || this.paused);
    this.applyText();
    if (!this.pendingMetrics) this.writeTelemetry(true);
    this.announce();
    this.emit();
    if (this.reduced || this.paused) { this.snapToState(); this.draw(); }
  }
  snapToState() {
    Object.keys(this.mix).forEach((k) => { this.mix[k] = (k === this.state.threat || k === this.state.aggregation) ? 1 : 0; });
    this.targets.forEach((t, i) => { this.points[i].x = t.x; this.points[i].y = t.y; });
    this.ring.x = this.agg.c.x; this.ring.y = this.agg.c.y; this.ring.vx = 0; this.ring.vy = 0;
    this.metrics = Object.assign({}, this.metricTarget, { asr: this.metricTarget.asr || 0 });
  }
  applyText() {
    const { threat, aggregation } = this.state;
    this.root.setAttribute('data-threat', threat);
    this.root.setAttribute('data-def', aggregation);
    if (this.rClients) this.rClients.textContent = THREAT_TEXT[threat];
    if (this.rServer) this.rServer.textContent = threat === 'none' ? DEF_IDLE[aggregation] : DEF_ACTIVE[aggregation];
    if (this.aggLabel) this.aggLabel.textContent = AGG_LABEL[aggregation];
    if (this.c4Label) this.c4Label.textContent = threat === 'none' ? 'Client 4' : 'Client 4 · compromised';
    this.buttons.forEach((b) => {
      const on = b.hasAttribute('data-threat') ? b.getAttribute('data-threat') === threat : b.getAttribute('data-def') === aggregation;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    this.root.querySelectorAll('.fds-seg').forEach((seg) => moveIndicator(seg));
    this.nodes.forEach((n, i) => n.setAttribute('aria-label', this.nodeText(i).replace(/\n/g, ', ')));
    if (this.spot >= 0) this.showTip(this.spot);
  }
  announce() {
    if (!this.live) return;
    const { threat, aggregation } = this.state;
    const m = PAPER[threat][aggregation];
    const said = threat === 'none' ? DEF_IDLE[aggregation] : DEF_ACTIVE[aggregation];
    let s = THREAT_NAME[threat] + ' with ' + AGG_LABEL[aggregation] + '. ' + said + ' Paper result: balanced accuracy ' + fmt(m.ba) + ', attack-class F1 ' + fmt(m.f1);
    if (m.asr != null) s += ', backdoor success rate ' + fmt(m.asr);
    this.live.textContent = s + '.';
  }
  writeTelemetry(instant) {
    if (instant) this.metrics = Object.assign({}, this.metricTarget, { asr: this.metricTarget.asr == null ? 0 : this.metricTarget.asr });
    const showAsr = this.metricTarget.asr != null;
    for (const key of ['ba', 'mcc', 'f1', 'auroc', 'asr']) {
      const t = this.tel[key]; if (!t) continue;
      if (key === 'asr' && !showAsr) { t.val.textContent = '—'; t.delta.textContent = 'backdoor only'; t.delta.removeAttribute('data-sign'); continue; }
      const v = this.metrics[key];
      t.val.textContent = fmt(v);
      t.delta.textContent = key === 'asr' ? 'lower is better' : (fmtDelta(v - BASELINE[key]) || 'baseline');
      if (key !== 'asr' && v - BASELINE[key] < -0.0005) t.delta.setAttribute('data-sign', 'neg'); else t.delta.removeAttribute('data-sign');
    }
  }

  /* ---------- interaction ---------- */
  bind() {
    this.buttons.forEach((b) => {
      b.addEventListener('click', () => {
        if (b.hasAttribute('data-threat')) this.set('threat', b.getAttribute('data-threat'));
        else this.set('aggregation', b.getAttribute('data-def'));
      });
    });
    if (this.playBtn) {
      this.playBtn.addEventListener('click', () => {
        this.paused = !this.paused;
        this.playBtn.setAttribute('aria-pressed', this.paused ? 'true' : 'false');
        if (this.paused) { this.stop(); if (this.pendingMetrics) { this.pendingMetrics = false; this.writeTelemetry(true); } this.draw(); }
        else this.start();
      });
    }
    this.nodes.forEach((n, i) => {
      n.addEventListener('pointerenter', () => this.spotlight(i));
      n.addEventListener('pointerleave', () => { if (this.pinnedSpot !== i) this.spotlight(this.pinnedSpot); });
      n.addEventListener('focus', () => this.spotlight(i));
      n.addEventListener('blur', () => { this.pinnedSpot = -1; this.spotlight(-1); });
      n.addEventListener('click', () => { this.pinnedSpot = this.pinnedSpot === i ? -1 : i; this.spotlight(this.pinnedSpot === -1 ? -1 : i); });
    });
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.spot >= 0) { this.pinnedSpot = -1; this.spotlight(-1); } });
    if ('ResizeObserver' in window) new ResizeObserver(() => { this.resize(); if (!this.running) this.draw(); }).observe(this.stage);
    else window.addEventListener('resize', () => { this.resize(); if (!this.running) this.draw(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        this.visible = entries[0].isIntersecting;
        if (this.visible) this.start(); else this.stop();
      }, { rootMargin: '80px' }).observe(this.root);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop(); else this.start(); });
    window.addEventListener('resize', () => this.root.querySelectorAll('.fds-seg').forEach((seg) => moveIndicator(seg, true)));
  }
  nodeText(i) {
    const c = CLIENTS[i];
    const bad = i === BAD && this.state.threat !== 'none';
    return 'Client ' + (i + 1) + ' · ' + Math.round(c.share * 100) + '% attack traffic\n' + (bad ? 'Compromised: ' + THREAT_NAME[this.state.threat].toLowerCase() : 'Honest update');
  }
  spotlight(i) {
    this.spot = i;
    if (i < 0) { if (this.tip) this.tip.hidden = true; } else this.showTip(i);
    if (!this.running) this.draw();
  }
  showTip(i) {
    if (!this.tip) return;
    const lines = this.nodeText(i).split('\n');
    this.tip.innerHTML = '';
    const a = document.createElement('strong'); a.textContent = lines[0];
    const b = document.createElement('span'); b.textContent = lines[1];
    if (i === BAD && this.state.threat !== 'none') b.className = 'fds-tip-bad';
    this.tip.appendChild(a); this.tip.appendChild(b);
    const c = CLIENTS[i];
    this.tip.classList.toggle('fds-tip-below', c.y < SERVER.y - 40);
    this.tip.hidden = false;
    const w = this.stage.clientWidth;
    const half = this.tip.offsetWidth / 2 + 4;
    const x = ((c.x - VB.x) / VB.w) * w;
    this.tip.style.left = Math.min(w - half, Math.max(half, x)) + 'px';
    this.tip.style.top = ((c.y - VB.y) / VB.h) * 100 + '%';
  }

  /* ---------- loop ---------- */
  /* Hosts that fade the card out (for example inside a pinned scroll scene) can park the loop. */
  setActive(on) {
    this.active = !!on;
    if (this.active) this.start(); else this.stop();
  }
  start() {
    if (this.running || this.reduced || this.paused || !this.active || !this.visible || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.onFrame);
  }
  stop() { this.running = false; }
  onFrame(now) {
    if (!this.running) return;
    const dt = Math.min(0.033, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.step(dt);
    this.draw();
    requestAnimationFrame(this.onFrame);
  }
  step(dt) {
    this.time += dt;
    if (this.time >= ROUND) {
      this.time -= ROUND;
      this.round += 1;
      this.targets = this.computeTargets(this.round);
      this.agg = aggregate(this.targets, this.state.aggregation);
    }
    let p = 0;
    for (let i = 0; i < PHASES.length; i++) if (this.time >= PHASES[i].start) p = i;
    if (p !== this.phaseIdx) {
      this.phaseIdx = p;
      if (this.phaseEl) this.phaseEl.textContent = PHASES[p].label;
      if (PHASES[p].id === 'broadcast' && this.pendingMetrics) { this.pendingMetrics = false; this.lerpMetrics = true; }
      this.emit();
    }
    Object.keys(this.mix).forEach((k) => {
      const on = k === this.state.threat || k === this.state.aggregation;
      this.mix[k] = smooth(this.mix[k], on ? 1 : 0, dt, 7);
    });
    /* Points glide to targets once their packet has landed this round. */
    for (let i = 0; i < 5; i++) {
      const land = this.landTime(i);
      if (this.time >= land || this.time < PHASES[1].start) {
        this.points[i].x = smooth(this.points[i].x, this.targets[i].x, dt, 9);
        this.points[i].y = smooth(this.points[i].y, this.targets[i].y, dt, 9);
      }
    }
    /* Consensus ring: spring toward this round's aggregate during aggregation, hold otherwise. */
    const aggStart = PHASES[2].start;
    if (this.time >= aggStart || this.round === 0) {
      const k = 60, c = 10.5;
      const ax = k * (this.agg.c.x - this.ring.x) - c * this.ring.vx;
      const ay = k * (this.agg.c.y - this.ring.y) - c * this.ring.vy;
      this.ring.vx += ax * dt; this.ring.vy += ay * dt;
      this.ring.x += this.ring.vx * dt; this.ring.y += this.ring.vy * dt;
    }
    if (this.lerpMetrics) {
      let done = true;
      for (const key of ['ba', 'mcc', 'f1', 'auroc', 'asr']) {
        const target = this.metricTarget[key] == null ? 0 : this.metricTarget[key];
        this.metrics[key] = smooth(this.metrics[key], target, dt, 5);
        if (Math.abs(this.metrics[key] - target) > 0.0004) done = false;
      }
      if (done) { this.lerpMetrics = false; this.writeTelemetry(true); }
      else this.writeTelemetry(false);
    }
    this.flashes = this.flashes.filter((f) => this.time - f.t < 0.5 && this.time >= f.t);
  }
  landTime(i) { return PHASES[1].start + 0.04 * i + 1.0 + 0.2; }

  /* ---------- drawing ---------- */
  resize() {
    const w = this.stage.clientWidth;
    if (!w) return;
    const h = w * (VB.h / VB.w);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = w / VB.w;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.dpr = dpr;
  }
  px(n) { return n / (this.scale || 1); }
  apPoint(v) { return { x: SERVER.x + v.x * SERVER.ap, y: SERVER.y + v.y * SERVER.ap }; }

  draw() {
    const ctx = this.ctx;
    if (!this.scale) return;
    const s = this.scale * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s, 0, 0, s, -VB.x * s, -VB.y * s);
    const t = this.reduced || this.paused ? 2.6 : this.time;
    this.drawPaths(ctx);
    this.drawTraining(ctx, t);
    this.drawAperture(ctx, t);
    if (!this.reduced && !this.paused) this.drawPackets(ctx, t);
    this.drawBroadcast(ctx, t);
  }

  drawPaths(ctx) {
    PATHS.forEach((p, i) => {
      const lit = this.spot === i;
      ctx.beginPath();
      ctx.moveTo(p.p0.x, p.p0.y);
      ctx.bezierCurveTo(p.p1.x, p.p1.y, p.p2.x, p.p2.y, p.p3.x, p.p3.y);
      ctx.lineWidth = this.px(lit ? 1.5 : 1);
      ctx.strokeStyle = lit ? 'rgba(229,229,234,0.55)' : (this.spot >= 0 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.1)');
      ctx.stroke();
    });
  }

  drawTraining(ctx, t) {
    if (this.reduced) return;
    CLIENTS.forEach((c, i) => {
      const local = t - i * 0.08;
      if (local < 0 || local > 0.75) return;
      const k = local / 0.75;
      const r = CLIENT_R + 2 + 7 * easeOut(k);
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.lineWidth = this.px(1);
      ctx.strokeStyle = 'rgba(229,229,234,' + (0.35 * (1 - k)).toFixed(3) + ')';
      ctx.stroke();
    });
  }

  threatColor() {
    const m = this.mix;
    const w = m.flip + m.byz + m.backdoor;
    if (w < 0.01) return null;
    return m.backdoor > m.flip + m.byz ? COLOR.amber : COLOR.crimson;
  }

  drawPackets(ctx, t) {
    const up0 = PHASES[1].start;
    const m = this.mix;
    const krumDeflect = m.krum * (1 - m.none);
    for (let i = 0; i < 5; i++) {
      const start = up0 + 0.04 * i;
      const k = (t - start) / 1.0;
      const isBad = i === BAD;
      const badW = isBad ? 1 - m.none : 0;
      if (k >= 0 && k <= 1) {
        const e = easeInOut(k);
        const p = PATHS[i];
        const pos = bez(p, e);
        const tan = bezTan(p, e);
        let ox = 0, oy = 0;
        if (badW > 0.01) {
          const nx = -tan.y, ny = tan.x;
          const flipOff = -9 * Math.sin(Math.PI * e) * m.flip * badW;
          const noiseOff = (7 * Math.sin(e * Math.PI * 9 + this.round) + 3 * Math.sin(e * Math.PI * 23)) * Math.sin(Math.PI * e) * m.byz * badW;
          ox = nx * (flipOff + noiseOff); oy = ny * (flipOff + noiseOff);
        }
        /* trail */
        const steps = 9;
        for (let j = steps; j >= 1; j--) {
          const te = easeInOut(Math.max(0, k - j * 0.018));
          const q = bez(p, te);
          const a = (1 - j / steps) * 0.35;
          ctx.beginPath();
          ctx.arc(q.x + ox * (1 - j / steps), q.y + oy * (1 - j / steps), this.px(1.1), 0, Math.PI * 2);
          ctx.fillStyle = badW > 0.5 && (m.flip > 0.5 || m.byz > 0.5) ? 'rgba(255,69,58,' + a.toFixed(3) + ')' : 'rgba(100,210,255,' + (a * 0.8).toFixed(3) + ')';
          ctx.fill();
        }
        this.drawPacket(ctx, pos.x + ox, pos.y + oy, i, badW, t);
      } else if (k > 1 && isBad && krumDeflect > 0.02) {
        /* Krum: the bad packet glances off the shield arc and fades out. */
        const d = (t - start - 1.0) / 0.4;
        if (d >= 0 && d <= 1) {
          const p = PATHS[i];
          const inc = bezTan(p, 1);
          const n = { x: -p.ux, y: -p.uy };
          const dot = inc.x * n.x + inc.y * n.y;
          const r = { x: inc.x - 2 * dot * n.x, y: inc.y - 2 * dot * n.y };
          const dist = 26 * easeOut(d);
          ctx.globalAlpha = (1 - d) * krumDeflect;
          this.drawPacket(ctx, p.p3.x + r.x * dist, p.p3.y + r.y * dist, i, badW, t);
          ctx.globalAlpha = 1;
          const ang = Math.atan2(p.p3.y - SERVER.y, p.p3.x - SERVER.x);
          ctx.beginPath();
          ctx.arc(SERVER.x, SERVER.y, SERVER.r + 5, ang - 0.42, ang + 0.42);
          ctx.lineWidth = this.px(2);
          ctx.strokeStyle = 'rgba(210,210,215,' + (0.9 * (1 - d) * krumDeflect).toFixed(3) + ')';
          ctx.stroke();
        }
      }
      /* glide from the server's edge into the aperture */
      const g0 = start + 1.0, g1 = g0 + 0.2;
      if (t >= g0 && t <= g1 && !(isBad && krumDeflect > 0.5)) {
        const gk = easeOut((t - g0) / 0.2);
        const p3 = PATHS[i].p3;
        const target = this.apPoint(this.displayTarget(i));
        this.drawPacket(ctx, lerp(p3.x, target.x, gk), lerp(p3.y, target.y, gk), i, badW, t, 0.8);
        if (gk > 0.98 && isBad && this.mix.clip > 0.5 && this.mix.byz > 0.5 && !this.flashes.some((f) => f.round === this.round)) {
          this.flashes.push({ t: this.time, round: this.round });
        }
      }
    }
  }

  drawPacket(ctx, x, y, i, badW, t, scale = 1) {
    const m = this.mix;
    const r = 2.6 * scale;
    ctx.beginPath();
    ctx.arc(x, y, r + 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(100,210,255,0.16)';
    ctx.fill();
    const flipW = m.flip * badW, byzW = m.byz * badW, bdW = m.backdoor * badW;
    ctx.beginPath();
    ctx.arc(x, y, r * (1 + 0.5 * byzW), 0, Math.PI * 2);
    ctx.fillStyle = flipW + byzW > 0.5 ? COLOR.crimson : COLOR.silver;
    ctx.fill();
    if (bdW > 0.05) {
      const blink = 0.55 + 0.45 * Math.sin(t * Math.PI * 2 * 9);
      ctx.beginPath();
      ctx.arc(x, y, 1.1 * scale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,159,10,' + (bdW * blink).toFixed(3) + ')';
      ctx.fill();
    }
    if (byzW > 0.05) {
      /* fractured shards: oversized gradient norm */
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + t * 6 + this.round;
        const d = 6 + 2.5 * Math.sin(t * 13 + k);
        const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 2.2);
        ctx.lineTo(sx + 2, sy + 1.6);
        ctx.lineTo(sx - 1.8, sy + 1.2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,69,58,' + (0.75 * byzW).toFixed(3) + ')';
        ctx.fill();
      }
    }
    if (this.spot === i) {
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.lineWidth = this.px(1);
      ctx.strokeStyle = 'rgba(229,229,234,0.6)';
      ctx.stroke();
    }
  }

  displayTarget(i) {
    const v = this.targets[i];
    if (this.mix.clip > 0.5) return clipV(v);
    const n = Math.hypot(v.x, v.y);
    return n > 0.95 ? { x: v.x * 0.95 / n, y: v.y * 0.95 / n } : v;
  }

  drawAperture(ctx, t) {
    const A = SERVER.ap, cx = SERVER.x, cy = SERVER.y, m = this.mix;
    const badW = 1 - m.none;
    /* aperture disc */
    ctx.beginPath();
    ctx.arc(cx, cy, A + 1, 0, Math.PI * 2);
    ctx.fillStyle = '#0B0B0D';
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, A, 0, Math.PI * 2);
    ctx.clip();
    /* precision hairlines */
    ctx.lineWidth = this.px(1);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.moveTo(cx - A, cy); ctx.lineTo(cx + A, cy); ctx.moveTo(cx, cy - A); ctx.lineTo(cx, cy + A); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, A * 0.5, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.stroke();

    const aggOn = this.reduced || this.paused ? 1 : clamp01((t - PHASES[2].start) / 0.35) * (t < ROUND ? 1 : 0);
    const holdOn = this.reduced || this.paused ? 1 : Math.max(aggOn, t >= PHASES[3].start ? 1 : 0, t < PHASES[1].start ? 0.55 : 0);
    const pts = this.points.map((p, i) => {
      const v = (i === BAD && m.clip > 0.5) ? clipV(p) : p;
      const n = Math.hypot(v.x, v.y);
      const vv = n > 0.95 ? { x: v.x * 0.95 / n, y: v.y * 0.95 / n } : v;
      return this.apPoint(vv);
    });
    const ring = this.apPoint(this.ring);

    /* clipping: L2 norm boundary */
    if (m.clip > 0.01) {
      ctx.beginPath();
      ctx.arc(cx, cy, TAU * A, 0, Math.PI * 2);
      ctx.lineWidth = this.px(1.25);
      ctx.strokeStyle = 'rgba(0,113,227,' + (0.95 * m.clip).toFixed(3) + ')';
      ctx.stroke();
    }
    /* median: projections on the axes and the locked crosshair */
    if (m.median > 0.01) {
      const a = m.median * holdOn;
      const xs = pts.map((p) => p.x).slice().sort((p, q) => p - q), ys = pts.map((p) => p.y).slice().sort((p, q) => p - q);
      pts.forEach((p, i) => {
        const ghost = i === BAD && badW > 0.5;
        const isMedX = Math.abs(p.x - xs[2]) < 0.01, isMedY = Math.abs(p.y - ys[2]) < 0.01;
        ctx.lineWidth = this.px(1);
        ctx.strokeStyle = 'rgba(255,255,255,' + ((isMedX ? 0.9 : ghost ? 0.12 : 0.35) * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(p.x, cy - 2.5); ctx.lineTo(p.x, cy + 2.5); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + ((isMedY ? 0.9 : ghost ? 0.12 : 0.35) * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(cx - 2.5, p.y); ctx.lineTo(cx + 2.5, p.y); ctx.stroke();
      });
      ctx.setLineDash([this.px(2), this.px(3)]);
      ctx.strokeStyle = 'rgba(229,229,234,' + (0.45 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(ring.x, cy - A); ctx.lineTo(ring.x, cy + A); ctx.moveTo(cx - A, ring.y); ctx.lineTo(cx + A, ring.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    /* krum: pairwise distance filaments and the tight honest neighborhood */
    let sel = -1;
    if (m.krum > 0.01) {
      sel = krumSelect(this.points, 1);
      const a = m.krum * holdOn;
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
        const d = Math.hypot(this.points[i].x - this.points[j].x, this.points[i].y - this.points[j].y);
        const near = (i === sel || j === sel) && d < 0.2;
        ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y);
        ctx.lineWidth = this.px(near ? 1.2 : 0.8);
        ctx.strokeStyle = 'rgba(210,210,215,' + ((near ? 0.6 : 0.16 * Math.exp(-d * 2.5)) * a).toFixed(3) + ')';
        ctx.stroke();
      }
    }
    /* fedavg and clipping average: weighted tethers to the centroid */
    const teth = (m.fedavg + m.clip) * holdOn;
    if (teth > 0.01) {
      pts.forEach((p) => {
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ring.x, ring.y);
        ctx.lineWidth = this.px(0.8);
        ctx.strokeStyle = 'rgba(229,229,234,' + (0.22 * teth).toFixed(3) + ')';
        ctx.stroke();
      });
    }
    /* backdoor trigger ring, brightness follows the paper's success rate */
    const asr = this.metricTarget.asr == null ? 0 : this.metrics.asr;
    if (m.backdoor > 0.01 && asr > 0) {
      const pulse = this.reduced || this.paused ? 1 : 0.75 + 0.25 * Math.sin(t * Math.PI * 2 * 0.8);
      ctx.beginPath();
      ctx.arc(cx, cy, A * 0.86, 0, Math.PI * 2);
      ctx.setLineDash([this.px(3), this.px(3)]);
      ctx.lineWidth = this.px(1.4);
      ctx.strokeStyle = 'rgba(255,69,58,' + (0.75 * asr * m.backdoor * pulse).toFixed(3) + ')';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    /* honest reference */
    const h = this.apPoint(this.honestCentroid(this.points));
    ctx.lineWidth = this.px(1);
    ctx.strokeStyle = 'rgba(229,229,234,0.4)';
    ctx.beginPath(); ctx.moveTo(h.x - 3, h.y); ctx.lineTo(h.x + 3, h.y); ctx.moveTo(h.x, h.y - 3); ctx.lineTo(h.x, h.y + 3); ctx.stroke();

    /* update vectors */
    pts.forEach((p, i) => {
      const bad = i === BAD;
      let alpha = 1;
      if (bad && badW > 0.5 && m.median > 0.5) alpha = 0.15;
      if (bad && badW > 0.5 && m.krum > 0.5) alpha = 0.25;
      if (!this.reduced && !this.paused && t >= PHASES[1].start && t < this.landTime(i)) alpha *= 0.35;
      ctx.globalAlpha = alpha;
      const col = bad && badW > 0.5 ? (m.backdoor > 0.5 ? COLOR.silver : COLOR.crimson) : COLOR.silver;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      if (bad && m.backdoor * badW > 0.05) { ctx.beginPath(); ctx.arc(p.x, p.y, 0.9, 0, Math.PI * 2); ctx.fillStyle = COLOR.amber; ctx.fill(); }
      if (i === sel && m.krum > 0.3) {
        ctx.globalAlpha = m.krum;
        ctx.lineWidth = this.px(1);
        ctx.strokeStyle = COLOR.titanium;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 6.6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });
    /* clipping compression flash */
    this.flashes.forEach((f) => {
      const k = clamp01((this.time - f.t) / 0.5);
      const v = clipV(this.points[BAD]);
      const p = this.apPoint(v);
      ctx.beginPath(); ctx.arc(p.x, p.y, 3 + 7 * easeOut(k), 0, Math.PI * 2);
      ctx.lineWidth = this.px(1.5);
      ctx.strokeStyle = 'rgba(100,210,255,' + (0.9 * (1 - k)).toFixed(3) + ')';
      ctx.stroke();
    });
    /* consensus ring */
    const drift = Math.hypot(this.ring.x - this.honestCentroid(this.points).x, this.ring.y - this.honestCentroid(this.points).y) / G_NORM;
    const tc = this.threatColor();
    ctx.beginPath(); ctx.arc(ring.x, ring.y, 5, 0, Math.PI * 2);
    ctx.lineWidth = this.px(1.6);
    ctx.strokeStyle = tc && drift > 0.2 ? tc : '#F5F5F7';
    ctx.stroke();
    ctx.restore();
  }

  drawBroadcast(ctx, t) {
    if (this.reduced || this.paused) return;
    const b0 = PHASES[3].start;
    if (t < b0) return;
    const k = clamp01((t - b0) / (ROUND - b0));
    const r = SERVER.r + 110 * easeOut(k);
    ctx.beginPath();
    ctx.arc(SERVER.x, SERVER.y, r, 0, Math.PI * 2);
    ctx.lineWidth = this.px(1);
    ctx.strokeStyle = 'rgba(229,229,234,' + (0.32 * (1 - k)).toFixed(3) + ')';
    ctx.stroke();
    CLIENTS.forEach((c) => {
      const d = Math.hypot(c.x - SERVER.x, c.y - SERVER.y);
      const hit = 1 - Math.min(1, Math.abs(r - d) / 14);
      if (hit <= 0) return;
      ctx.beginPath(); ctx.arc(c.x, c.y, CLIENT_R + 3, 0, Math.PI * 2);
      ctx.lineWidth = this.px(1.25);
      ctx.strokeStyle = 'rgba(100,210,255,' + (0.5 * hit).toFixed(3) + ')';
      ctx.stroke();
    });
  }
}

/* Sliding pill indicator for segmented controls. */
function moveIndicator(seg, instant) {
  const ind = seg.querySelector('.fds-seg-ind, .seg-ind');
  const on = seg.querySelector('[aria-pressed="true"]');
  if (!ind || !on) return;
  if (instant) ind.style.transition = 'none';
  ind.style.width = on.offsetWidth + 'px';
  ind.style.transform = 'translateX(' + on.offsetLeft + 'px)';
  if (instant) { void ind.offsetWidth; ind.style.transition = ''; }
}

export function mountFedIDSSim(root) {
  if (!root || root.__fedids) return root && root.__fedids;
  root.__fedids = new FedIDSSim(root);
  return root.__fedids;
}

function autoMount() {
  document.querySelectorAll('[data-fedids-sim]').forEach((el) => {
    try { mountFedIDSSim(el); el.classList.add('fds-ready'); } catch (err) { console.warn('fedids-sim: falling back to static markup', err); }
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
else autoMount();
