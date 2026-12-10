// Ram Kumar K, portfolio. A stack of real app screens to flick through: drag or tap the
// top screen, or use the arrows. Spring physics on CSS transforms, no dependencies.
// Without this script the screens simply stack down the page.
(() => {
  'use strict';
  const decks = document.querySelectorAll('[data-deck]');
  if (!decks.length) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hover = window.matchMedia('(hover: hover) and (pointer: fine)');

  decks.forEach((deck) => {
    const frame = deck.querySelector('.deck-frame');
    const cards = [...deck.querySelectorAll('.deck-card')];
    const n = cards.length;
    if (!frame || n < 2) return;
    deck.classList.add('is-live');
    const nameEl = deck.querySelector('[data-deck-name]');
    const countEl = deck.querySelector('[data-deck-count]');
    const fullEl = deck.querySelector('[data-deck-full]');
    const live = deck.querySelector('[data-deck-live]');
    const prevBtn = deck.querySelector('[data-deck-prev]');
    const nextBtn = deck.querySelector('[data-deck-next]');

    let order = cards.map((_, i) => i);           // order[0] is the card on top
    const lean = cards.map((_, i) => (i % 2 ? 1 : -1) * (0.5 + (i % 3) * 0.35));
    const P = ['x', 'y', 'r', 's', 'rx', 'ry', 'dim', 'op'];
    const st = cards.map(() => {
      const o = { drag: false, tuckAt: 0 };
      P.forEach((p) => { const v = p === 's' || p === 'op' ? 1 : 0; o[p] = v; o['v' + p] = 0; o['t' + p] = v; });
      return o;
    });
    let W = 0, H = 0, raf = 0, last = 0, hinted = false, visible = false;

    function slot(k) {                             // where the card k places from the top rests
      const peek = W < 480 ? 9 : 14;
      if (k === 0) return { x: 0, y: 0, r: 0, s: 1, dim: 0, op: 1 };
      const kk = Math.min(k, 2);
      const s = 1 - 0.045 * kk;
      return { x: 0, y: -(peek * kk + (1 - s) * H / 2), r: lean[order[k]] * kk * 0.6, s, dim: 0.16 * kk + 0.08, op: k > 2 ? 0 : 1 };
    }
    function retarget() {
      order.forEach((ci, k) => {
        const c = st[ci];
        if (c.drag || c.tuckAt) return;
        const t = slot(k);
        c.tx = t.x; c.ty = t.y; c.tr = t.r; c.ts = t.s; c.tdim = t.dim; c.top = t.op;
        if (k !== 0) { c.trx = 0; c.try = 0; }
        cards[ci].style.zIndex = String(n - k);
        cards[ci].classList.toggle('is-top', k === 0);
      });
      label();
    }
    // The bar names the top screen, and the full-size button opens its image.
    function label() {
      const top = cards[order[0]], img = top.querySelector('img');
      if (nameEl) nameEl.textContent = top.getAttribute('data-name') || '';
      if (countEl) countEl.textContent = `${order[0] + 1} / ${n}`;
      if (fullEl && img) fullEl.setAttribute('href', img.getAttribute('src'));
    }
    function announce() {
      if (live) live.textContent = `${cards[order[0]].getAttribute('data-name') || 'Screen'}, ${order[0] + 1} of ${n}`;
    }
    function apply(ci) {
      const c = st[ci], el = cards[ci];
      el.style.transform = `perspective(1400px) translate3d(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px, 0) rotate(${c.r.toFixed(3)}deg) rotateX(${c.rx.toFixed(3)}deg) rotateY(${c.ry.toFixed(3)}deg) scale(${c.s.toFixed(4)})`;
      el.style.setProperty('--dim', Math.max(0, Math.min(1, c.dim)).toFixed(3));
      const away = W ? Math.max(0, Math.min(1, (Math.abs(c.x) - 0.35 * W) / (0.55 * W))) : 0;
      el.style.opacity = (Math.max(0, Math.min(1, c.op)) * (1 - away)).toFixed(3);
    }
    function snap() {
      st.forEach((c, ci) => { P.forEach((p) => { c[p] = c['t' + p]; c['v' + p] = 0; }); apply(ci); });
    }
    function step(h) {
      let moving = false;
      st.forEach((c, ci) => {
        if (!c.drag) {
          for (const p of P) {
            const k = p === 'rx' || p === 'ry' ? 120 : p === 'op' ? 260 : 190;
            const d = p === 'rx' || p === 'ry' ? 16 : p === 'op' ? 32 : 21;
            c['v' + p] += (k * (c['t' + p] - c[p]) - d * c['v' + p]) * h;
            c[p] += c['v' + p] * h;
            if (Math.abs(c['t' + p] - c[p]) > 0.002 || Math.abs(c['v' + p]) > 0.01) moving = true;
          }
        }
        if (c.tuckAt && performance.now() >= c.tuckAt) {       // flung card goes to the back
          c.tuckAt = 0;
          retarget();
          if (order.indexOf(ci) > 2) { c.op = 0; c.vop = 0; }
          moving = true;
        }
      });
      return moving;
    }
    function frameLoop(now) {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let moving = false;
      if (reduce.matches) {
        if (st.some((c) => c.tuckAt)) { st.forEach((c) => { c.tuckAt = 0; }); retarget(); }
        snap();
      }
      else {
        let acc = dt;
        while (acc > 0) { const h = Math.min(1 / 120, acc); moving = step(h) || moving; acc -= h; }
        st.forEach((_, ci) => apply(ci));
      }
      if (moving || st.some((c) => c.drag || c.tuckAt)) raf = requestAnimationFrame(frameLoop);
    }
    function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frameLoop); } }

    function fling(dir, speed) {
      const ci = order[0], c = st[ci];
      c.drag = false;
      c.tx = dir * W * 1.12; c.ty = -H * 0.03; c.tr = dir * 14; c.trx = 0; c.try = 0;
      c.vx = dir * Math.max(Math.abs(speed || 0), 1600);
      order = order.slice(1).concat(ci);
      c.tuckAt = performance.now() + (reduce.matches ? 0 : 240);
      // Everything else moves up a place now; the flung card joins the back when it is out.
      order.forEach((cj, k) => {
        if (cj === ci) return;
        const t = slot(k), o = st[cj];
        o.tx = t.x; o.ty = t.y; o.tr = t.r; o.ts = t.s; o.tdim = t.dim; o.top = t.op;
        cards[cj].style.zIndex = String(n - k + 1);
        cards[cj].classList.toggle('is-top', k === 0);
      });
      cards[ci].style.zIndex = String(n + 2);
      cards[ci].classList.remove('is-top');
      label();
      announce();
      wake();
    }
    function back() {
      const ci = order[n - 1], c = st[ci];
      order = [ci].concat(order.slice(0, n - 1));
      c.tuckAt = 0; c.drag = false;
      c.x = -W * 1.12; c.y = -H * 0.03; c.r = -14; c.vx = 0; c.vy = 0; c.vr = 0; c.dim = 0; c.op = 1;
      retarget();
      announce();
      wake();
    }
    const next = () => fling(-1, 0);

    // Dragging and tapping the top card.
    let down = null;
    frame.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.deck-card');
      if (!el || el !== cards[order[0]] || e.button > 0) return;
      const ci = order[0];
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, lt: performance.now(), vx: 0, moved: false, ci };
      st[ci].drag = true; st[ci].vx = 0;
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* fine without capture */ }
      deck.classList.add('is-dragging');
      wake();
    });
    frame.addEventListener('pointermove', (e) => {
      const top = cards[order[0]];
      if (down && e.pointerId === down.id) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y, now = performance.now();
        if (Math.hypot(dx, dy) > 5) down.moved = true;
        const dtm = Math.max(1, now - down.lt);
        down.vx = 0.7 * down.vx + 0.3 * ((e.clientX - down.lx) / dtm * 1000);
        down.lx = e.clientX; down.lt = now;
        const c = st[down.ci];
        c.x = dx; c.y = dy * 0.25; c.r = (dx / Math.max(W, 1)) * 12; c.rx = 0; c.ry = 0;
        apply(down.ci);
        return;
      }
      if (!hover.matches || reduce.matches || !top.contains(e.target)) return;
      const b = top.getBoundingClientRect();
      const nx = (e.clientX - b.left) / b.width - 0.5, ny = (e.clientY - b.top) / b.height - 0.5;
      const c = st[order[0]];
      c.try = nx * 7; c.trx = -ny * 5;
      top.style.setProperty('--mx', `${((nx + 0.5) * 100).toFixed(1)}%`);
      top.style.setProperty('--my', `${((ny + 0.5) * 100).toFixed(1)}%`);
      top.classList.add('is-lit');
      wake();
    });
    frame.addEventListener('pointerleave', () => {
      if (down) return;
      const c = st[order[0]];
      c.trx = 0; c.try = 0;
      cards[order[0]].classList.remove('is-lit');
      wake();
    });
    const release = (e) => {
      if (!down || e.pointerId !== down.id) return;
      const d = down; down = null;
      deck.classList.remove('is-dragging');
      const c = st[d.ci];
      const dx = e.clientX - d.x;
      c.drag = false;
      if (e.type === 'pointerup' && !d.moved && performance.now() - d.t < 400) { next(); return; }
      if (e.type === 'pointerup' && (Math.abs(dx) > W * 0.2 || Math.abs(d.vx) > 650)) { fling(Math.sign(dx || d.vx) || -1, d.vx); return; }
      c.vx = d.vx * 0.6;
      retarget();
      wake();
    };
    frame.addEventListener('pointerup', release);
    frame.addEventListener('pointercancel', release);
    frame.addEventListener('dragstart', (e) => e.preventDefault());

    if (prevBtn) prevBtn.addEventListener('click', back);
    if (nextBtn) nextBtn.addEventListener('click', next);
    deck.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    });

    // Size, first placement and a small nudge the first time it comes into view.
    const measure = () => {
      const r = frame.getBoundingClientRect();
      W = r.width; H = r.height;
      retarget();
      if (reduce.matches) snap(); else wake();
    };
    new ResizeObserver(measure).observe(frame);
    measure();
    snap();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible && !hinted && !reduce.matches) {
          hinted = true;
          setTimeout(() => { const c = st[order[0]]; if (!c.drag) { c.vx -= 320; c.vr -= 9; wake(); } }, 900);
        }
      }, { threshold: 0.6 }).observe(frame);
    }
  });
})();
