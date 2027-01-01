// The page's 3D scenes. One canvas travels with the reader, between the paper and the words, and
// every scene in view is drawn on it at its own place on the page. Each arrives in white clay. Then the
// ball comes down, and the painting spreads from where it lands.
import * as THREE from 'three';
import { createHero } from './hero.js';
import { createFedids } from './fedids.js';
import { createKotoba } from './kotoba.js';
import { createDashboard } from './dashboard.js';
import { createMedical } from './medical.js';
import { Painter, palette } from './paintwork.js';
import { petalPaint } from './scatter.js';
import { cloudPaint } from './grove.js';
import { clamp } from './kit.js';

const MAKE = { field: createHero, fedids: createFedids, kotoba: createKotoba, dash: createDashboard, med: createMedical };
const FLOOD = 2.5;                      // seconds for the paint to cover a scene
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

export class World {
  // stages: [{ el, kind }]. art: the painted sheets, as loaded pictures. frames: how each scene sits in its stage.
  constructor({ canvas, stages, art, images, small, still }) {
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, stencil: false, depth: false, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    Object.assign(this, { canvas, images, small, still, holder: null, flight: null, main: null, pond: null, time: 0, dpr: 0, started: false });
    const sheet = (image, colour, repeat) => { const t = new THREE.Texture(image); if (colour) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };
    palette.uStrokes.value = sheet(art.strokes, false, true);
    petalPaint.uAtlas.value = sheet(art.petals); petalPaint.uAtlas.value.flipY = false;
    this.temari = sheet(art.temari, true, true);
    this.painter = new Painter(renderer, small);
    this.stages = stages.map(({ el, kind }, i) => ({
      el, kind, i, inst: null, labels: [], box: null, wet: still ? 1 : 0, wetting: false, from: null, seed: 0.13 + i * 0.29, said: '', lag: 0,
      status: el.querySelector('[data-status]'), live: el.querySelector('[data-live]'),
    }));
    this.stages.forEach((s) => this.listen(s));
  }

  // ---- building the scenes

  build(s) {
    if (s.inst || s.failed) return !!s.inst;
    const world = this;
    try {
      s.inst = MAKE[s.kind]({
        renderer: this.renderer, small: this.small, el: s.el, temari: this.temari, images: this.images,
        get still() { return world.still; },
        label: (text, cls) => this.label(s, text, cls),
        request: () => this.kick?.(),
        announce: (text) => { if (s.live) s.live.textContent = text; },
        onFront: (i) => s.el.dispatchEvent(new CustomEvent('front', { detail: i })),
      });
    } catch (e) { s.failed = true; console.info('Sakura: a scene is left out.', s.kind, e.message); return false; }
    if (s.inst.ball) s.inst.ball.userData.away = !this.still && s !== this.holder;
    if (s.box) this.frame(s);
    s.inst.petals?.mix(this.share || 0);
    if (this.still) s.inst.settle(); else s.inst.update(0, 0, 0);
    if (s.inst.actions) s.el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => { s.inst.act?.(b.dataset.act, b); this.kick?.(); }));
    return true;
  }
  // Built and compiled ahead, one at a time while the browser is idle, so that no scene stutters as it arrives.
  async warm() {
    const idle = () => new Promise((r) => (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(r, { timeout: 2500 }));
    for (const s of this.stages) {
      await idle();
      if (this.gone || !this.build(s)) continue;
      const { scene, camera } = s.inst;
      try {
        this.painter.dress(scene, 'paint'); this.renderer.setRenderTarget(this.painter.paint);
        const paint = this.renderer.compileAsync(scene, camera);
        this.renderer.setRenderTarget(null); this.painter.dress(scene, 'clay');
        await paint;
        await idle();
        this.renderer.setRenderTarget(this.painter.clay);
        const clay = this.renderer.compileAsync(scene, camera);
        this.renderer.setRenderTarget(null);
        await clay;
      } catch { /* it will compile when it is drawn */ }
    }
  }
  label(s, text, cls = '') {
    if (!s.box3d) { s.box3d = document.createElement('div'); s.box3d.className = 'marks'; s.box3d.setAttribute('aria-hidden', 'true'); s.el.append(s.box3d); }
    const el = document.createElement('span');
    el.className = cls; el.textContent = text; s.box3d.append(el);
    const item = { el, pos: new THREE.Vector3(), show: true, set text(t) { if (el.textContent !== t) el.textContent = t; } };
    s.labels.push(item);
    return item;
  }

  // ---- places: the page says where each stage is, in page pixels

  place(W, vh, layout) {
    this.W = W; this.vh = vh;
    let w = 1, h = 1;
    for (const s of this.stages) {
      const r = s.el.getBoundingClientRect(), box = { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
      s.layout = layout(s.kind, box) || {};
      const same = s.box && s.box.w === box.w && s.box.h === box.h;
      s.box = box;
      s.hidden = box.w < 2 || box.h < 2;
      if (s.hidden) continue;
      w = Math.max(w, box.w); h = Math.max(h, box.h);
      if (s.inst && !same) this.frame(s);
    }
    this.room = [w, h];
    this.dpr = 0;
  }
  frame(s) { s.inst.resize(s.box.w, s.box.h, { wide: !!s.layout.wide, small: this.small, frame: s.layout.frame }); }

  // ---- the seasons: one melts into the next, as it does on the rest of the page

  season(t, now) {
    const p = t.scene, u = this.painter.quad.material.uniforms, sink = [];
    const put = (vec, hex, plain) => { const c = plain ? new THREE.Color(hex).convertLinearToSRGB() : new THREE.Color(hex); sink.push([vec, c.r, c.g, c.b]); };
    put(palette.uCool.value, t.cool); put(palette.uWarm.value, t.warm); put(palette.uDeep.value, p.deep); put(palette.uGlow.value, p.glow);
    put(palette.uLow.value, p.low); put(palette.uMid.value, p.mid); put(palette.uHigh.value, p.high);
    t.petal.forEach((c, i) => put(petalPaint.uPetal.value[i], c)); t.leaf.forEach((c, i) => put(petalPaint.uLeaf.value[i], c));
    put(u.uGround.value, t.css.ground, true);
    this.crown = lin(p.crown); this.crowned = false;
    petalPaint.uLeafy.value = p.leafy; this.share = t.fall;
    this.stages.forEach((s) => s.inst?.petals?.mix(t.fall));
    this.sink = sink;
    if (now) { this.melt(9); this.sink = null; }
  }
  melt(dt) {
    if (!this.sink) return;
    const k = 1 - Math.exp(-dt * 3.4);
    let far = 0;
    for (const [v, r, g, b] of this.sink) {
      const x = v.isColor ? ['r', 'g', 'b'] : ['x', 'y', 'z'], to = [r, g, b];
      x.forEach((n, i) => { v[n] += (to[i] - v[n]) * k; far = Math.max(far, Math.abs(to[i] - v[n])); });
    }
    if (far < 0.002) this.sink = null;
  }

  // ---- touch

  listen(s) {
    const { el } = s, ndc = new THREE.Vector2();
    const at = (e) => { const r = el.getBoundingClientRect(); return ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); };
    const skip = (e) => e.target.closest('a, button, input, label');
    let down = null;
    el.addEventListener('pointerdown', (e) => {
      if (skip(e) || !this.build(s)) return;
      down = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, drag: false };
      if (s.inst.pointer('down', at(e), e)) { down.drag = true; try { el.setPointerCapture(e.pointerId); } catch { /* the finger has gone */ } }
      this.kick?.();
    });
    el.addEventListener('pointermove', (e) => {
      if (!s.inst) return;
      if (down?.drag && e.pointerId === down.id) { s.inst.pointer('drag', at(e), e); this.kick?.(); return; }
      if (e.pointerType === 'mouse' && !skip(e)) s.inst.pointer('hover', at(e), e);
    });
    const end = (e, cancelled) => {
      if (!down || e.pointerId !== down.id || !s.inst) { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (down.drag) s.inst.pointer(cancelled ? 'cancel' : 'up', at(e), e);
      if (!cancelled && moved < 10 && e.timeStamp - down.t < 600 && !this.first?.(e, s.kind)) s.inst.pointer('tap', at(e), e);
      down = null;
      this.kick?.();
    };
    el.addEventListener('pointerup', (e) => end(e, false));
    el.addEventListener('pointercancel', (e) => end(e, true));
    el.addEventListener('pointerleave', () => s.inst?.pointer('leave', ndc));
  }

  // ---- the ball. It lives in one place at a time: a scene, or anything else with spot(), land() and leave().

  // Where a scene's ball is on the page, and how big it looks.
  spot(s, out = {}) {
    if (s.spot) return s.spot();
    const { ball, camera } = s.inst, v = this.v ||= new THREE.Vector3(), r = ball.geometry.parameters.radius * ball.scale.x;
    ball.updateWorldMatrix(true, false); camera.updateMatrixWorld();
    v.setFromMatrixPosition(ball.matrixWorld);
    const far = -v.clone().applyMatrix4(camera.matrixWorldInverse).z;
    v.project(camera);
    out.x = s.box.x + ((v.x + 1) / 2) * s.box.w; out.y = s.box.y + ((1 - v.y) / 2) * s.box.h;
    out.r = (r / (far * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * s.box.h / 2;
    return out;
  }
  // Hands it to a scene, and takes it out of all the others.
  carry(to) {
    if (this.holder && this.holder !== to) this.holder.leave?.();
    for (const s of this.stages) if (s.inst?.ball) s.inst.ball.userData.away = !this.still && s !== to;
    this.holder = to;
  }
  send(to, view) {
    const old = this.holder, end = this.spot(to);
    let from = old && (old.spot || old.inst) ? this.spot(old) : null;
    if (from && (from.y < view.scroll - 80 || from.y > view.scroll + this.vh + 80)) from = null;      // out of sight: it comes in from that side
    if (!from && !this.started && this.origin) from = this.origin;
    const top = view.scroll - 70, bottom = view.scroll + this.vh + 70, falling = !this.last || this.last < end.y;
    const x = from ? from.x : clamp(end.x + (end.x > this.W / 2 ? -0.16 : 0.16) * this.W, 40, this.W - 40), y = from ? from.y : falling ? Math.min(top, end.y - 200) : Math.max(bottom, end.y + 200);
    const q = new THREE.Quaternion();
    if (from && old?.inst) q.copy(old.inst.camera.quaternion).invert().multiply(old.inst.ball.quaternion);
    this.flight = { to, x, y, r: from ? from.r : end.r, t: 0, T: clamp(0.62 + Math.abs(end.y - y) / 2600, 0.7, 1.15), q, spin: new THREE.Vector3(3 + Math.random() * 3, Math.random() * 2, end.x > x ? -5 : 5), px: x, py: y, pr: from ? from.r : end.r };
    this.started = true; this.last = end.y;
    this.carry(null);
  }
  fly(dt) {
    const f = this.flight;
    if (!f) return;
    f.t = Math.min(1, f.t + dt / f.T);
    const e = this.spot(f.to), t = f.t, down = e.y > f.y;
    // Up it is thrown, down it is let go: either way it lands moving fast.
    const hop = clamp(Math.abs(e.y - f.y) * 0.18, 46, 150), k = down ? t * t : 1 - (1 - t) * (1 - t);
    f.px = f.x + (e.x - f.x) * (t * (1.5 - 0.5 * t)); f.py = f.y + (e.y - f.y) * k - hop * 4 * t * (1 - t) * (down ? 1 - t : t);
    f.pr = (f.r + (e.r - f.r) * t) * (1 + 0.22 * Math.sin(Math.PI * t));
    f.turn ||= new THREE.Quaternion();
    const w = f.spin.length();
    f.q.premultiply(f.turn.setFromAxisAngle(f.spin.clone().multiplyScalar(1 / w), w * dt));
    if (t < 1) return;
    this.flight = null;
    const to = f.to;
    this.carry(to);
    if (to.spot) return to.land();
    to.inst.ball.quaternion.copy(to.inst.camera.quaternion).multiply(f.q);
    to.inst.land?.({ x: Math.sign(e.x - f.x) * 1.6 });
    if (to.wet < 1 && !to.wetting) { to.wetting = true; to.from = [e.x - to.box.x, to.box.h - (e.y - to.box.y)]; }
  }

  // ---- motion off

  freeze(on) {
    this.still = on;
    if (on) { this.finish(); this.carry(null); this.stages.forEach((s) => s.inst?.settle()); }
    else if (this.main?.inst) this.carry(this.main);
  }
  finish() { this.flight = null; this.stages.forEach((s) => { s.wet = 1; s.wetting = false; }); }

  // ---- one frame. view: the page's scroll, the slice of the page the canvas covers (top, H, dpr), whether the opening is over, and whether this is the foot of the page

  step(dt, view) {
    this.time += dt;
    this.melt(this.still ? 9 : dt);
    let main = null, most = 0;
    this.seen = [];
    for (const s of this.stages) {
      if (!s.box || s.hidden) { s.vis = 0; continue; }
      s.vis = Math.max(0, Math.min(s.box.y + s.box.h, view.scroll + this.vh) - Math.max(s.box.y, view.scroll));
      if (s.box.y < view.top + view.H && s.box.y + s.box.h > view.top) this.seen.push(s);
      if (s.vis > most) { most = s.vis; main = s; }
    }
    this.seen = this.seen.filter((s) => this.build(s));
    const enough = main && (most > this.vh * (main.i ? 0.46 : 0.12) || most > main.box.h * 0.6);
    if (enough) this.main = main;
    for (const s of this.seen) {
      const p = clamp((s.box.y + s.box.h / 2 - view.scroll - this.vh / 2) / this.vh, -1, 1);
      s.inst.update(this.still ? 0 : Math.min(dt, 0.05), this.time, p);
      if (s.wetting) { s.wet = Math.min(1, s.wet + dt / FLOOD); if (s.wet === 1) s.wetting = false; }
      this.mark(s);
      const t = s.inst.status?.() || '';
      if (s.status && t !== s.said) { s.said = t; s.status.textContent = t; }
    }
    if (!this.still && view.awake) {
      const to = view.end ? this.pond : enough && main.inst ? main : null, going = this.flight ? this.flight.to : this.holder;
      if (to && to !== going && (!this.flight || this.flight.t > 0.5)) this.send(to, view);
    }
    this.fly(dt);
  }
  mark(s) {
    const v = this.v ||= new THREE.Vector3();
    for (const l of s.labels) {
      v.copy(l.pos).project(s.inst.camera);
      const on = l.show && v.z < 1;
      if (on !== l.on) { l.on = on; l.el.style.opacity = on ? 1 : 0; }
      if (on) l.el.style.transform = `translate(${(((v.x + 1) / 2) * s.box.w).toFixed(1)}px,${(((1 - v.y) / 2) * s.box.h).toFixed(1)}px) translate(-50%,-50%)`;
    }
  }

  draw(view) {
    const { renderer, painter } = this, W = this.W, H = view.H;
    if (!this.seen?.length) { if (this.blank) return; this.blank = true; } else this.blank = false;
    if (this.dpr !== view.dpr || this.high !== H || this.wide !== W) {
      this.dpr = view.dpr; this.high = H; this.wide = W;
      renderer.setPixelRatio(view.dpr); renderer.setSize(W, H, false);
      this.canvas.style.height = H + 'px';
      // Large stages are drawn a little coarser than the page: nobody sees it in a wash, and it halves the work.
      const [w, h] = this.room || [W, H];
      painter.fit(w, h, Math.min(view.dpr, Math.sqrt((this.small ? 1.3e6 : 3.2e6) / (w * h))));
    }
    renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setClearColor(0x000000, 0); renderer.clear();
    const crown = cloudPaint();
    if (crown && this.crown && !this.crowned) { this.crowned = true; crown.uniforms.uColour.value.set(...this.crown); }
    for (const s of this.seen) {
      const { box, layout } = s, y = view.top + H - box.y - box.h;
      painter.draw(s.inst, box.w, box.h, { wet: s.wet, margin: layout.margin, seed: s.seed, sheet: layout.sheet, from: s.from }, box.x, y);
    }
  }
}
