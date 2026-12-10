// Ram Kumar K, portfolio. Small progressive enhancements; the pages work without this file.
(() => {
  const root = document.documentElement;
  root.classList.add('js');

  // Hairline under the header once the page scrolls.
  const head = document.querySelector('.site-head');
  if (head) {
    const onScroll = () => head.classList.toggle('is-scrolled', window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Order the parts of each figure, so CSS can bring them in one after another.
  const index = (els) => els.forEach((el, i) => el.style.setProperty('--i', i));
  document.querySelectorAll('.hm').forEach((t) => index(t.querySelectorAll('tbody td')));
  document.querySelectorAll('.bars').forEach((b) => index(b.querySelectorAll('li')));
  document.querySelectorAll('.dg').forEach((d) => index(d.querySelectorAll('.dg-node, .dg-frame-label, .dg-down, .dg-up, .dg-right, .dg-left, .dg-loop-label')));

  // Figures fade up once as they enter, unless the reader prefers less motion.
  const reveals = document.querySelectorAll('.rv, .section-head');
  const motionOK = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  if (motionOK && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.01 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }
  const lede = document.querySelector('.intro-lede');
  if (lede) requestAnimationFrame(() => requestAnimationFrame(() => lede.classList.add('in')));

  // Big numbers count to their value the first time they are read.
  const counters = [];
  document.querySelectorAll('[data-from]').forEach((el) => {
    const final = el.textContent.trim();
    const m = final.match(/^([\u2212-]?)(\d[\d,]*(?:\.(\d+))?)(.*)$/);
    if (!m || !motionOK || !('IntersectionObserver' in window)) return;
    const to = (m[1] ? -1 : 1) * parseFloat(m[2].replace(/,/g, ''));
    const dec = m[3] ? m[3].length : 0;
    const group = m[2].includes(',');
    const from = parseFloat(el.getAttribute('data-from')) || 0;
    const fmt = (v) => {
      let a = Math.abs(v).toFixed(dec);
      if (group) a = Number(a).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      return (v < 0 && parseFloat(a) !== 0 ? '\u2212' : '') + a + m[4];
    };
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    shown.textContent = fmt(from);
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = final;
    el.textContent = '';
    el.append(shown, sr);
    counters.push({ el, shown, final, from, to, fmt, done: false });
  });
  const finish = (c) => { c.done = true; c.shown.textContent = c.final; };
  if (counters.length) {
    const cio = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const c = counters.find((k) => k.el === e.target);
        cio.unobserve(e.target);
        if (!c || c.done) continue;
        const t0 = performance.now(), dur = 1300;
        const tick = (now) => {
          if (c.done) return;
          const t = Math.min(1, (now - t0) / dur), k = 1 - Math.pow(1 - t, 4);
          c.shown.textContent = c.fmt(c.from + (c.to - c.from) * k);
          if (t < 1) requestAnimationFrame(tick); else finish(c);
        };
        setTimeout(() => requestAnimationFrame(tick), 250);
      }
    }, { threshold: 0.6 });
    counters.forEach((c) => cio.observe(c.el));
    window.addEventListener('beforeprint', () => counters.forEach(finish));
  }

  // The phone screenshot drifts a little against the page as it scrolls by.
  const phone = document.querySelector('.shot-pair .shot-phone');
  if (phone && motionOK) {
    const pair = phone.closest('.shot-pair');
    let ticking = false;
    const drift = () => {
      ticking = false;
      const r = pair.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) return;
      const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight));
      phone.style.translate = `0 ${((p - 1) * 11).toFixed(1)}px`;
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(drift); } }, { passive: true });
    drift();
  }

  // One tooltip for every [data-tip] mark: heatmap cells and bars.
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.id = 'tip';
  document.body.append(tip);
  let current = null;
  const place = (x, y) => {
    const r = tip.getBoundingClientRect();
    let left = x + 14;
    let top = y + 16;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  };
  const show = (el, x, y) => {
    current = el;
    tip.textContent = el.getAttribute('data-tip');
    el.setAttribute('aria-describedby', 'tip');
    tip.classList.add('on');
    place(x, y);
  };
  const hide = () => {
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    tip.classList.remove('on');
  };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el && el !== current) show(el, e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', (e) => {
    if (!current) return;
    if (!current.contains(e.target)) { hide(); return; }
    place(e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener('pointerout', (e) => {
    if (current && !current.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) { const r = el.getBoundingClientRect(); show(el, r.left + r.width / 2, r.bottom); }
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', () => { if (current && document.activeElement !== current) hide(); }, { passive: true });

  // Section dots on the home page: mark the section that holds the middle of the screen.
  const dots = [...document.querySelectorAll('[data-dot]')];
  if (dots.length) {
    const targets = dots.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    let ticking = false;
    const mark = () => {
      ticking = false;
      const mid = window.innerHeight * 0.5;
      let on = 0;
      targets.forEach((t, i) => { if (t.getBoundingClientRect().top <= mid) on = i; });
      dots.forEach((a, i) => { if (i === on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(mark); } }, { passive: true });
    window.addEventListener('resize', mark);
    mark();
  }

  // Project cards lean toward the pointer on a spring, then settle back.
  if (motionOK && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.card').forEach((card) => {
      const st = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, run: false };
      let last = 0;
      const step = (now) => {
        const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
        for (const k of ['x', 'y']) {
          const v = 'v' + k, t = 't' + k;
          st[v] += (170 * (st[t] - st[k]) - 15 * st[v]) * dt;
          st[k] += st[v] * dt;
        }
        card.style.transform = `perspective(900px) rotateX(${(-st.y * 7).toFixed(2)}deg) rotateY(${(st.x * 9).toFixed(2)}deg) translateZ(0)`;
        const resting = Math.abs(st.x - st.tx) + Math.abs(st.y - st.ty) + Math.abs(st.vx) + Math.abs(st.vy) < 0.002;
        if (resting && st.tx === 0 && st.ty === 0) { st.run = false; card.style.transform = ''; return; }
        requestAnimationFrame(step);
      };
      const go = () => { if (!st.run) { st.run = true; last = performance.now(); requestAnimationFrame(step); } };
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = card.getBoundingClientRect();
        st.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
        st.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
        go();
      });
      card.addEventListener('pointerleave', () => { st.tx = 0; st.ty = 0; go(); });
    });
  }

  // Copy the email address.
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const label = btn.textContent;
    const status = document.querySelector('[data-copy-status]');
    btn.addEventListener('click', async () => {
      const text = btn.getAttribute('data-copy');
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.append(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
        ta.remove();
      }
      btn.textContent = ok ? 'Copied' : 'Press Ctrl+C to copy';
      if (status) status.textContent = ok ? 'Email address copied.' : '';
      setTimeout(() => { btn.textContent = label; if (status) status.textContent = ''; }, 2200);
    });
  });
})();
