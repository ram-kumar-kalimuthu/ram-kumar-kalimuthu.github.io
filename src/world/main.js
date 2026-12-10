// The home page's 3D stages. One WebGL renderer serves every scene: its canvas sits
// inside whichever stage fills the most of the screen, and any other stage that is
// partly on screen gets a copy of its own frame, so scrolling between two sections
// keeps both moving. Scenes are built in idle time and only run while visible.
// With reduced motion (or the header's Motion switch off) nothing animates: a scene
// renders once, and a tap jumps it straight to where it would end up.
import * as THREE from 'three';
import { createHero } from './hero.js';
import { createFedids } from './fedids.js';
import { createKotoba } from './kotoba.js';
import { createDashboard } from './dashboard.js';
import { createMedical } from './medical.js';

const FACTORIES = {
  hero: (c) => createHero(c),
  calm: (c) => createHero(c, { calm: true }),
  fedids: createFedids,
  kotoba: createKotoba,
  dash: createDashboard,
  med: createMedical,
};

const root = document.documentElement;
const stageEls = [...document.querySelectorAll('[data-stage]')];

function webgl() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

if (stageEls.length && webgl()) boot();
else root.classList.add('no-webgl');

function boot() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = coarse || Math.min(window.innerWidth, window.innerHeight) < 700;
  let dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no-webgl'); return; }
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0xffffff, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const gl = renderer.domElement;
  gl.className = 'stage-gl';
  gl.setAttribute('aria-hidden', 'true');
  root.classList.add('has-webgl');

  // ---------------------------------------------------------------- motion switch
  const motionBtn = document.querySelector('[data-motion]');
  let userChoice = null;
  try { userChoice = window.localStorage.getItem('motion'); } catch (e) { /* private mode */ }
  let still = userChoice ? userChoice === 'off' : reduce.matches;
  function setStill(v, save) {
    still = v;
    root.classList.toggle('is-still', still);
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', String(!still));
      const label = motionBtn.querySelector('[data-motion-label]');
      if (label) label.textContent = still ? 'Motion off' : 'Motion on';
    }
    if (save) { try { window.localStorage.setItem('motion', still ? 'off' : 'on'); } catch (e) { /* ignore */ } }
    last = performance.now();
    kick();
  }
  if (motionBtn) motionBtn.addEventListener('click', () => setStill(!still, true));
  reduce.addEventListener?.('change', (e) => { if (!userChoice) setStill(e.matches, false); });

  const base = { renderer, small, get still() { return still; } };

  // ---------------------------------------------------------------- stages
  const stages = stageEls.map((el) => ({
    el, kind: el.dataset.stage, inst: null, rect: null, w: 0, h: 0, vis: 0,
    copy: null, copyCtx: null, labelBox: null, labels: [], said: '',
    statusEl: el.querySelector('[data-status]'), live: false, failed: false,
  }));

  function ctxFor(s) {
    const c = Object.create(base);
    c.el = s.el;
    c.label = (text, cls = '') => {
      if (!s.labelBox) {
        s.labelBox = document.createElement('div');
        s.labelBox.className = 'stage-labels';
        s.labelBox.setAttribute('aria-hidden', 'true');
        s.el.appendChild(s.labelBox);
      }
      const el = document.createElement('span');
      el.className = `stage-label ${cls}`.trim();
      el.textContent = text;
      s.labelBox.appendChild(el);
      const item = { el, pos: new THREE.Vector3(), show: true, set text(t) { if (el.textContent !== t) el.textContent = t; } };
      s.labels.push(item);
      return item;
    };
    c.request = kick;
    c.announce = (text) => { const live = s.el.querySelector('[data-live]'); if (live) live.textContent = text; };
    return c;
  }

  // Wide: text sits over the left of the stage, so the scene keeps to the right. Project
  // sections stack (scene, then text) up to 1100 px, the intro and contact up to 860.
  function layoutOf(s) { return { wide: s.w >= (s.el.closest('.show') ? 1101 : 861), small }; }

  function ensure(s) {
    if (s.inst || s.failed) return !!s.inst;
    const make = FACTORIES[s.kind];
    if (!make) { s.failed = true; return false; }
    try {
      s.inst = make(ctxFor(s));
    } catch (e) {
      s.failed = true;
      console.error(`[world] ${s.kind}:`, e);
      return false;
    }
    const r = s.el.getBoundingClientRect();
    s.w = Math.max(1, Math.round(r.width)); s.h = Math.max(1, Math.round(r.height));
    s.inst.resize(s.w, s.h, layoutOf(s));
    s.inst.update(0, 0, 0);
    // Compile its shaders before it is needed, off the main path where the browser allows.
    if (renderer.compileAsync) renderer.compileAsync(s.inst.scene, s.inst.camera).catch(() => {});
    if (s.inst.actions) bindActions(s);
    return true;
  }

  function bindActions(s) {
    s.el.querySelectorAll('[data-act]').forEach((b) => {
      b.addEventListener('click', () => {
        s.inst.act?.(b.dataset.act, b);
        kick();
      });
    });
  }

  // ---------------------------------------------------------------- pointer input
  const ndc = new THREE.Vector2();
  function toNdc(s, e) {
    const r = s.el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    return ndc;
  }
  stages.forEach((s) => {
    let down = null;
    const skip = (e) => e.target.closest('a, button, input, select, label, [data-no-stage]');
    s.el.addEventListener('pointerdown', (e) => {
      if (skip(e) || !ensure(s)) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, drag: false };
      if (s.inst.pointer('down', toNdc(s, e), e)) {
        down.drag = true;
        try { s.el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      kick();
    });
    s.el.addEventListener('pointermove', (e) => {
      if (!s.inst) return;
      if (down && down.drag && e.pointerId === down.id) { s.inst.pointer('drag', toNdc(s, e), e); kick(); return; }
      if (e.pointerType === 'mouse' && !skip(e)) s.inst.pointer('hover', toNdc(s, e), e);
    });
    const end = (e, cancelled) => {
      if (!down || e.pointerId !== down.id || !s.inst) { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const p = toNdc(s, e);
      if (down.drag) s.inst.pointer(cancelled ? 'cancel' : 'up', p, e);
      if (!cancelled && moved < 10 && performance.now() - down.t < 600) s.inst.pointer('tap', p, e);
      down = null;
      kick();
    };
    s.el.addEventListener('pointerup', (e) => end(e, false));
    s.el.addEventListener('pointercancel', (e) => end(e, true));
    s.el.addEventListener('pointerleave', () => { if (s.inst) s.inst.pointer('leave', ndc); });
  });

  // ---------------------------------------------------------------- rendering
  let host = null;
  const bufSize = new THREE.Vector2();
  const proj = new THREE.Vector3();

  // Stacking is set in CSS (poster, copy, live canvas, labels, controls), so order here is free.
  function setHost(s) {
    host = s;
    s.el.prepend(gl);
  }

  function measure(s) {
    const r = s.el.getBoundingClientRect();
    s.rect = r;
    const vh = window.innerHeight;
    s.vis = r.width > 0 ? Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) : 0;
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (s.inst && (w !== s.w || h !== s.h)) { s.w = w; s.h = h; s.inst.resize(w, h, layoutOf(s)); }
    else { s.w = w; s.h = h; }
  }

  function advance(s, dt, now) {
    const vh = window.innerHeight;
    const p = Math.max(-1, Math.min(1, (s.rect.top + s.rect.height / 2 - vh / 2) / vh));
    s.inst.update(still ? 0 : dt, now / 1000, p);
    for (const l of s.labels) {
      if (!l.show) { l.el.style.opacity = '0'; continue; }
      proj.copy(l.pos).project(s.inst.camera);
      if (proj.z > 1) { l.el.style.opacity = '0'; continue; }
      const x = (proj.x + 1) / 2 * s.w, y = (1 - proj.y) / 2 * s.h;
      l.el.style.opacity = '';
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    const t = s.inst.status ? s.inst.status() : '';
    if (s.statusEl && t !== s.said) { s.said = t; s.statusEl.textContent = t; }
  }

  function markLive(s) {
    if (s.live) return;
    s.live = true;
    s.el.classList.add('is-live');
  }

  function drawHost(s) {
    renderer.getSize(bufSize);
    if (bufSize.x !== s.w || bufSize.y !== s.h) renderer.setSize(s.w, s.h, false);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, s.w, s.h);
    renderer.render(s.inst.scene, s.inst.camera);
    markLive(s);
  }

  function drawCopy(s) {
    renderer.getSize(bufSize);
    const k = Math.min(1, bufSize.x / s.w, bufSize.y / s.h);
    const rw = Math.max(1, Math.floor(s.w * k)), rh = Math.max(1, Math.floor(s.h * k));
    renderer.setViewport(0, 0, rw, rh);
    renderer.setScissor(0, 0, rw, rh);
    renderer.setScissorTest(true);
    renderer.render(s.inst.scene, s.inst.camera);
    renderer.setScissorTest(false);
    if (!s.copy) {
      s.copy = document.createElement('canvas');
      s.copy.className = 'stage-copy';
      s.copy.setAttribute('aria-hidden', 'true');
      s.el.insertBefore(s.copy, s.el.firstChild);
      s.copyCtx = s.copy.getContext('2d', { alpha: false });
    }
    const pr = renderer.getPixelRatio();
    const cw = Math.round(s.w * Math.min(pr, 1.5)), ch = Math.round(s.h * Math.min(pr, 1.5));
    if (s.copy.width !== cw || s.copy.height !== ch) { s.copy.width = cw; s.copy.height = ch; }
    const sw = rw * pr, sh = rh * pr;
    s.copyCtx.drawImage(gl, 0, gl.height - sh, sw, sh, 0, 0, cw, ch);
    markLive(s);
  }

  // Frame pacing: if frames run long, lower the resolution, then drop shadows.
  let slow = 0, frames = 0, shadowsOff = false;
  function adapt(ms) {
    frames++;
    if (ms > 26) slow++;
    if (frames < 90) return;
    if (slow > 45) {
      if (dpr > 1.01) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); }
      else if (!shadowsOff) {
        shadowsOff = true;
        renderer.shadowMap.enabled = false;
        stages.forEach((s) => s.inst && s.inst.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }));
      }
    }
    frames = 0; slow = 0;
  }

  let raf = 0, last = performance.now(), tick = 0;
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let best = null;
    for (const s of stages) {
      measure(s);
      if (s.vis > 0 && (!best || s.vis > best.vis)) best = s;
    }
    if (best && host && host !== best && host.vis > 0 && host.vis >= best.vis - 48) best = host;
    if (best) {
      const t0 = performance.now();
      if (best !== host) setHost(best);
      tick++;
      for (const s of stages) {
        if (s === host || s.vis <= 0 || !ensure(s)) continue;
        // A stage that is only partly on screen costs a second render and a copy. Phones
        // refresh it every other frame; its clock keeps the time it missed.
        s.lag = (s.lag || 0) + dt;
        if (small && !still && s.live && (tick & 1)) continue;
        advance(s, Math.min(0.05, s.lag), now);
        s.lag = 0;
        drawCopy(s);
      }
      if (ensure(host)) { host.lag = 0; advance(host, dt, now); drawHost(host); }
      if (!still) adapt(performance.now() - t0 + (dt * 1000 > 40 ? 20 : 0));
    }
    if (!still) kick();
  }

  // Stills need a frame whenever the page moves.
  window.addEventListener('scroll', () => { if (still) kick(); }, { passive: true });
  window.addEventListener('resize', () => kick());

  // Build the remaining scenes while the browser is idle, top to bottom.
  const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 120));
  let next = 0;
  function warm() {
    while (next < stages.length && stages[next].inst) next++;
    if (next >= stages.length) return;
    ensure(stages[next++]);
    idle(warm, { timeout: 1500 });
  }
  setStill(still, false);
  kick();
  idle(warm, { timeout: 1500 });

  // For tests and the poster script.
  // Advance every visible scene by `sec` seconds at 60 steps a second, then draw once:
  // lets a slow test browser see the same picture a real one would.
  function fastForward(sec) {
    const t0 = performance.now();
    for (const s of stages) {
      measure(s);
      if (s.vis <= 0 || !ensure(s)) continue;
      for (let i = 0; i < Math.round(sec * 60); i++) s.inst.update(1 / 60, i / 60, 0);
    }
    const ms = performance.now() - t0;
    kick();
    return ms;
  }
  window.__world = { stages, renderer, get still() { return still; }, setStill, kick, fastForward };
}
