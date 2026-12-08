/*
  Motion layer.
  Lenis smooths wheel scrolling on GSAP's ticker, ScrollTrigger pins and scrubs the opening scene, and the rest of
  the page logic lives here too (header, reveals, counters, glass edges, compare pills, deep-dive sheet, specs,
  copy email). Without GSAP, Lenis or motion, the page keeps its static layout and every control still works.
*/
(() => {
  'use strict';
  const root = document.documentElement;
  const HDR = 48;
  const K = (window.__keynote = window.__keynote || {});
  K.hero = 0;
  K.keynote = false;
  const gsap = window.gsap;
  const ST = window.ScrollTrigger;
  const hasGsap = !!(gsap && ST);
  if (hasGsap) gsap.registerPlugin(ST);
  const isRM = () => root.classList.contains('rm');
  const desk = window.matchMedia('(min-width: 768px)');
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.prototype.slice.call((el || document).querySelectorAll(sel));
  const refreshed = () => window.dispatchEvent(new CustomEvent('keynote:refresh'));

  /* ---------- Smooth scroll: Lenis on the GSAP ticker ---------- */
  let lenis = null;
  let lenisTick = null;
  function startLenis() {
    if (lenis || !hasGsap || typeof window.Lenis !== 'function') return;
    lenis = new window.Lenis({ autoRaf: false, anchors: false, syncTouch: false, allowNestedScroll: true, lerp: 0.1 });
    lenis.on('scroll', ST.update);
    lenisTick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(lenisTick);
    gsap.ticker.lagSmoothing(0);
    K.lenis = lenis;
  }
  function stopLenis() {
    if (!lenis) return;
    gsap.ticker.remove(lenisTick);
    lenis.destroy();
    lenis = null;
    K.lenis = null;
    gsap.ticker.lagSmoothing(500, 33);
  }
  function scrollToY(y, immediate) {
    if (lenis) lenis.scrollTo(y, { immediate: !!immediate, duration: 1.1, easing: easeOutExpo, force: true });
    else window.scrollTo({ top: y, behavior: immediate || isRM() ? 'auto' : 'smooth' });
  }

  /* Anchors scroll with Lenis, land under the header and move focus for keyboard and screen-reader users. */
  function anchorTarget(hash) {
    if (!hash || hash.length < 2) return null;
    let el = null;
    try { el = document.querySelector(hash); } catch (err) { return null; }
    if (!el) return null;
    const y = hash === '#overview' ? 0 : Math.max(0, el.getBoundingClientRect().top + window.scrollY - HDR);
    return { el, y };
  }
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const hash = a.getAttribute('href');
    const t = anchorTarget(hash);
    if (!t) return;
    e.preventDefault();
    scrollToY(t.y);
    if (location.hash !== hash && window.history && history.pushState) history.pushState(null, '', hash);
    if (!t.el.hasAttribute('tabindex')) t.el.setAttribute('tabindex', '-1');
    t.el.focus({ preventScroll: true });
  });
  function jumpToHash() {
    const t = anchorTarget(location.hash);
    if (t) scrollToY(t.y, true);
  }

  /* ---------- Header: theme follows the chapter under it, scroll spy, hairline progress ---------- */
  const header = $('.hdr');
  const progress = $('.hdr-progress');
  const themeMeta = $('meta[name="theme-color"]');
  const workEl = $('#work');
  const themed = $$('main [data-theme], footer[data-theme]');
  const navLinks = $$('.hdr-link');
  let lightPage = null;
  function updateChrome() {
    let theme = 'dark';
    for (let i = 0; i < themed.length; i++) {
      const r = themed[i].getBoundingClientRect();
      if (r.top <= 24 && r.bottom > 24) { theme = themed[i].getAttribute('data-theme'); break; }
    }
    if (header.getAttribute('data-theme') !== theme) header.setAttribute('data-theme', theme);
    const spyY = window.innerHeight * 0.35;
    let current = null;
    navLinks.forEach((a) => {
      const sec = document.querySelector(a.getAttribute('href'));
      if (!sec) return;
      const r = sec.getBoundingClientRect();
      if (r.top <= spyY && r.bottom > spyY) current = a;
    });
    navLinks.forEach((a) => { if (a === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.transform = 'scaleX(' + (max > 0 ? clamp01(window.scrollY / max) : 0).toFixed(4) + ')';
    const light = workEl.getBoundingClientRect().top < window.innerHeight * 0.5;
    if (light !== lightPage) {
      lightPage = light;
      root.style.backgroundColor = light ? '#F5F5F7' : '';
      if (themeMeta) themeMeta.setAttribute('content', light ? '#F5F5F7' : '#000000');
    }
  }
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; updateChrome(); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { applyMatrix(); onScroll(); });

  /* ---------- Reveals ---------- */
  const revealEls = $$('.reveal');
  const revealAll = () => revealEls.forEach((el) => el.classList.add('in'));
  if ('IntersectionObserver' in window && !isRM()) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealAll();
  }
  const rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onRM = (e) => { root.classList.toggle('rm', e.matches); if (e.matches) revealAll(); };
  if (rmQuery.addEventListener) rmQuery.addEventListener('change', onRM); else if (rmQuery.addListener) rmQuery.addListener(onRM);

  /* ---------- Count-up numbers (the real value stays in the accessibility tree) ---------- */
  function setupCounters() {
    const els = $$('[data-count]');
    const items = [];
    els.forEach((el) => {
      const final = el.textContent.trim();
      const target = parseFloat(final.replace(/,/g, ''));
      if (!isFinite(target)) return;
      el.textContent = '';
      const vis = document.createElement('span');
      vis.className = 'count-vis';
      vis.setAttribute('aria-hidden', 'true');
      vis.textContent = final;
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = final;
      el.appendChild(vis);
      el.appendChild(sr);
      items.push({ el, vis, final, target });
    });
    if (isRM() || !('IntersectionObserver' in window)) return;
    const run = (c) => {
      c.vis.textContent = c.final;
      c.vis.style.minWidth = Math.ceil(c.vis.getBoundingClientRect().width) + 'px';
      c.vis.textContent = '0';
      const dur = 1400 + Math.min(900, c.target * 0.25);
      const t0 = performance.now();
      const tick = (now) => {
        const p = clamp01((now - t0) / dur);
        const e = 1 - Math.pow(1 - p, 4);
        c.vis.textContent = p >= 1 ? c.final : Math.round(c.target * e).toLocaleString('en-US');
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        const c = items.filter((x) => x.el === e.target)[0];
        if (c) run(c);
      });
    }, { threshold: 0.6 });
    items.forEach((c) => { c.vis.textContent = '0'; io.observe(c.el); });
  }
  setupCounters();

  /* ---------- Specular glass edge follows the pointer ---------- */
  if (window.matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', (e) => {
      const g = e.target.closest && e.target.closest('.glass');
      if (!g) return;
      const r = g.getBoundingClientRect();
      g.style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px');
      g.style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px');
    }, { passive: true });
  }

  /* ---------- Compare matrix: three columns on desktop, two pickable columns on mobile ---------- */
  const picks = [$('#pickA'), $('#pickB')];
  const shown = [0, 1];
  function applyMatrix() {
    $$('#matrix [data-p]').forEach((c) => {
      const p = +c.getAttribute('data-p');
      if (desk.matches) { c.hidden = false; c.style.order = ''; }
      else { const k = shown.indexOf(p); c.hidden = k < 0; c.style.order = k < 0 ? '' : String(k); }
    });
  }
  picks.forEach((s, i) => {
    s.addEventListener('change', () => {
      const v = +s.value, other = 1 - i;
      if (shown[other] === v) { shown[other] = shown[i]; picks[other].value = String(shown[other]); }
      shown[i] = v;
      applyMatrix();
    });
  });
  if (desk.addEventListener) desk.addEventListener('change', applyMatrix); else if (desk.addListener) desk.addListener(applyMatrix);

  /* Sliding pill in the sticky name bar marks the column under the pointer or keyboard focus. */
  const names = $('.m-names');
  const pill = names && $('.m-pill', names);
  const nameEls = names ? $$('span:not(.m-pill)', names) : [];
  const matrix = $('#matrix');
  let pillCol = -1;
  function pillTo(i) {
    if (!pill || i === pillCol) return;
    pillCol = i;
    if (i < 0) { names.classList.remove('has-pill'); names.removeAttribute('data-col'); return; }
    const el = nameEls[i];
    const fresh = !names.classList.contains('has-pill');
    if (fresh) pill.style.transition = 'none';
    pill.style.width = el.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + el.offsetLeft + 'px)';
    if (fresh) { void pill.offsetWidth; pill.style.transition = ''; }
    names.classList.add('has-pill');
    names.setAttribute('data-col', String(i));
  }
  if (matrix && pill) {
    matrix.addEventListener('pointermove', (e) => {
      if (!desk.matches || e.pointerType === 'touch') return;
      const r = matrix.getBoundingClientRect();
      pillTo(Math.min(2, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 3))));
    });
    matrix.addEventListener('pointerleave', () => pillTo(-1));
    matrix.addEventListener('focusin', (e) => { const cell = e.target.closest('[data-p]'); if (cell && desk.matches) pillTo(+cell.getAttribute('data-p')); });
    matrix.addEventListener('focusout', (e) => { if (!matrix.contains(e.relatedTarget)) pillTo(-1); });
  }

  /* ---------- Deep dive: a modal sheet with a blurred backdrop and a spring scale-in ---------- */
  const drawer = $('#drawer');
  const sheet = $('.drawer-inner', drawer);
  const panels = $$('.dd-panel', drawer);
  const ddButtons = $$('[data-dd]');
  const pageParts = [$('.skip'), header, $('main'), $('footer')].filter(Boolean);
  document.body.appendChild(drawer);
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('tabindex', '-1');
  sheet.setAttribute('data-lenis-prevent', '');
  let openIdx = -1;
  let lastTrigger = null;
  const spring = { x: 0, v: 0, target: 0, raf: 0, done: null };
  function paintSheet() {
    const x = spring.x;
    drawer.style.setProperty('--bd', clamp01(x).toFixed(3));
    sheet.style.opacity = clamp01(x * 1.5).toFixed(3);
    sheet.style.transform = 'translate3d(0,' + (28 * (1 - x)).toFixed(2) + 'px,0) scale(' + (0.94 + 0.06 * x).toFixed(4) + ')';
  }
  function springTo(target, done) {
    spring.target = target;
    spring.done = done || null;
    if (isRM()) { spring.x = target; spring.v = 0; paintSheet(); spring.done = null; if (done) done(); return; }
    if (spring.raf) return;
    let last = performance.now();
    const step = (now) => {
      let dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const opening = spring.target === 1;
      const k = opening ? 230 : 340, c = opening ? 23 : 36;
      /* fixed 120 Hz sub-steps keep the spring stable and on time even when frames arrive late */
      while (dt > 0) {
        const h = Math.min(dt, 1 / 120);
        spring.v += (k * (spring.target - spring.x) - c * spring.v) * h;
        spring.x += spring.v * h;
        dt -= h;
      }
      if (Math.abs(spring.target - spring.x) < 0.0006 && Math.abs(spring.v) < 0.002) {
        spring.x = spring.target; spring.v = 0; spring.raf = 0; paintSheet();
        const d = spring.done; spring.done = null; if (d) d();
        return;
      }
      paintSheet();
      spring.raf = requestAnimationFrame(step);
    };
    spring.raf = requestAnimationFrame(step);
  }
  function syncDDButtons() {
    ddButtons.forEach((b) => {
      const on = +b.getAttribute('data-dd') === openIdx;
      b.setAttribute('aria-expanded', on ? 'true' : 'false');
      b.querySelector('.dd-txt').textContent = on ? 'Close' : 'Open';
    });
  }
  function openDD(i, trigger) {
    if (openIdx === i) { closeDD(); return; }
    openIdx = i;
    lastTrigger = trigger || null;
    panels.forEach((p, k) => { p.hidden = k !== i; });
    sheet.setAttribute('aria-labelledby', panels[i].getAttribute('aria-labelledby'));
    sheet.scrollTop = 0;
    drawer.classList.add('open');
    drawer.style.pointerEvents = '';
    pageParts.forEach((el) => el.setAttribute('inert', ''));
    if (lenis) lenis.stop(); else root.classList.add('modal-open');
    window.dispatchEvent(new CustomEvent('keynote:modal', { detail: { open: true } }));
    syncDDButtons();
    springTo(1);
    sheet.focus({ preventScroll: true });
  }
  function closeDD() {
    if (openIdx < 0) return;
    const was = openIdx;
    openIdx = -1;
    syncDDButtons();
    drawer.style.pointerEvents = 'none';
    pageParts.forEach((el) => el.removeAttribute('inert'));
    if (lenis) lenis.start(); else root.classList.remove('modal-open');
    window.dispatchEvent(new CustomEvent('keynote:modal', { detail: { open: false } }));
    springTo(0, () => { if (openIdx < 0) { drawer.classList.remove('open'); panels.forEach((p) => { p.hidden = true; }); } });
    const t = lastTrigger && !lastTrigger.closest('[hidden]') ? lastTrigger : ddButtons.filter((b) => +b.getAttribute('data-dd') === was && !b.closest('[hidden]'))[0];
    if (t) t.focus({ preventScroll: true });
  }
  ddButtons.forEach((b) => b.addEventListener('click', () => openDD(+b.getAttribute('data-dd'), b)));
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer || (e.target.closest && e.target.closest('[data-dd-close]'))) closeDD();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openIdx >= 0) closeDD(); });

  /* ---------- Spec drawer ---------- */
  const specBtn = $('#spec-toggle');
  const specMore = $('#spec-more');
  const specInner = $('.drawer-inner', specMore);
  specInner.setAttribute('inert', '');
  specBtn.addEventListener('click', () => {
    const open = specBtn.getAttribute('aria-expanded') !== 'true';
    specBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    specMore.classList.toggle('open', open);
    if (open) specInner.removeAttribute('inert'); else specInner.setAttribute('inert', '');
    specBtn.querySelector('span').textContent = open ? 'Show fewer specs' : 'Show all specs';
    setTimeout(() => { if (hasGsap) ST.refresh(); refreshed(); onScroll(); }, isRM() ? 0 : 850);
  });

  /* ---------- One-click copy email ---------- */
  const copyBtn = $('#copy-email');
  const copyLabel = $('.copy-label', copyBtn);
  const copyStatus = $('#copy-status');
  let copyTimer = null;
  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function copied(ok) {
    copyLabel.textContent = ok ? 'Copied' : 'Select and copy below';
    copyStatus.textContent = ok ? 'Email address copied to clipboard.' : 'Copy failed. The address is shown below.';
    if (!ok) {
      const range = document.createRange();
      range.selectNodeContents($('#email-text'));
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { copyLabel.textContent = 'Copy email'; }, 2200);
  }
  copyBtn.addEventListener('click', () => {
    const email = copyBtn.getAttribute('data-email');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(email).then(() => copied(true), () => copied(legacyCopy(email)));
    } else {
      copied(legacyCopy(email));
    }
  });

  /* ---------- The opening scene: pinned, scrubbed, word by word ---------- */
  const hero = $('.hero');
  const stage = $('.hero-stage', hero);
  const beats = [0, 1, 2].map((i) => $('[data-beat="' + i + '"]', stage));
  const deviceLayer = $('.hero-device', hero);
  const deviceInner = $('.device-wrap', deviceLayer);
  const hint = $('.scroll-hint', stage);
  const eyebrow = $('.hero-eyebrow', beats[0]);
  const title0 = $('.hero-title', beats[0]);
  const subs = beats.map((b) => $('.beat-sub', b));
  let words = [[], [], []];
  let fit = 1;
  let deskMode = false;
  let heroST = null;
  let deviceOn = null;
  let simWanted = true;

  function splitWords(el) {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const parts = node.nodeValue.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const s = document.createElement('span');
        s.className = 'w';
        s.textContent = part;
        frag.appendChild(s);
        out.push(s);
      });
      node.parentNode.replaceChild(frag, node);
    });
    return out;
  }
  function sim() { const el = $('[data-fedids-sim]'); return el && el.__fedids; }
  function setSimActive(on) {
    simWanted = on;
    const s = sim();
    if (s && s.setActive) s.setActive(on);
  }
  /* The simulator module can mount after this script; apply the wanted state once it reports in. */
  window.addEventListener('fedids:statechange', () => { const s = sim(); if (s && s.active !== simWanted && s.setActive) s.setActive(simWanted); });

  function computeFit() {
    if (!deskMode) { fit = 1; return; }
    const h = deviceInner.offsetHeight;
    fit = h > 0 ? Math.min(1, (window.innerHeight - HDR - 32) / h) : 1;
  }
  function onHero(self) {
    K.hero = self.progress;
    if (!deskMode) return;
    const on = self.progress > 0.78;
    if (on !== deviceOn) {
      deviceOn = on;
      deviceLayer.style.pointerEvents = on ? 'auto' : 'none';
      setSimActive(on);
    }
  }
  function buildBeats(tl) {
    if (hint) tl.to(hint, { opacity: 0, duration: 0.4 }, 0);
    tl.to(beats[0], { opacity: 0, scale: 1.06, duration: 1.3, ease: 'power1.in' }, 0.5);
    [1, 2].forEach((i, k) => {
      const at = 1.7 + k * 3.2;
      tl.fromTo(beats[i], { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 1.1, ease: 'power2.out' }, at);
      tl.fromTo(words[i], { opacity: 0.14 }, { opacity: 1, duration: 0.55, stagger: 0.28, ease: 'power1.out' }, at + 0.2);
      if (subs[i]) tl.fromTo(subs[i], { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out' }, at + 0.8);
      tl.to(beats[i], { opacity: 0, scale: 1.06, duration: 1.1, ease: 'power1.in' }, at + 2.2);
    });
  }

  let introPlayed = false;
  function playIntro() {
    if (introPlayed || !K.keynote) return;
    introPlayed = true;
    gsap.fromTo(eyebrow, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out' });
    gsap.fromTo(title0, { scale: 0.94 }, { scale: 1, duration: 1.8, ease: 'power3.out' });
    gsap.fromTo(words[0], { opacity: 0.12 }, { opacity: 1, duration: 0.9, stagger: 0.2, ease: 'power2.out', delay: 0.2 });
  }

  if (hasGsap) {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      startLenis();
      return () => stopLenis();
    });
    const build = (desktop) => () => {
      if (!words[0].length) {
        words = [splitWords(title0), splitWords($('.beat-title', beats[1])), splitWords($('.beat-title', beats[2]))];
        gsap.set(eyebrow, { opacity: 0 });
        gsap.set(title0, { scale: 0.94 });
        gsap.set(words[0], { opacity: 0.12 });
      }
      root.classList.add('kn');
      K.keynote = true;
      deskMode = desktop;
      deviceOn = null;
      computeFit();
      ST.addEventListener('refreshInit', computeFit);
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: desktop ? hero : stage,
          start: 'top top',
          end: '+=220%',
          pin: true,
          scrub: 1,
          invalidateOnRefresh: true,
          onUpdate: onHero,
          onRefresh: onHero
        }
      });
      buildBeats(tl);
      if (desktop) {
        tl.fromTo(deviceLayer, { opacity: 0, y: 18, scale: () => fit * 0.94 }, { opacity: 1, y: 0, scale: () => fit, duration: 1.3, ease: 'power2.out' }, 7.9);
        tl.to({}, { duration: 0.8 });
      } else {
        tl.to({}, { duration: 0.6 });
      }
      heroST = tl.scrollTrigger;
      return () => {
        ST.removeEventListener('refreshInit', computeFit);
        root.classList.remove('kn');
        K.keynote = false;
        K.hero = 0;
        deskMode = false;
        heroST = null;
        deviceLayer.style.pointerEvents = '';
        setSimActive(true);
      };
    };
    mm.add('(prefers-reduced-motion: no-preference) and (min-width: 768px) and (min-height: 700px)', build(true));
    mm.add('(prefers-reduced-motion: no-preference) and (max-width: 767.98px), (prefers-reduced-motion: no-preference) and (max-height: 699.98px)', build(false));
    ST.addEventListener('refresh', refreshed);
  }

  /* Keyboard users tabbing into the simulator before it has faded in get taken to it. */
  deviceLayer.addEventListener('focusin', () => {
    if (!deskMode || !heroST || heroST.progress >= 0.78) return;
    scrollToY(heroST.start + (heroST.end - heroST.start) * 0.9, true);
  });

  applyMatrix();
  updateChrome();

  /* ---------- Show the page once the Tailwind CDN has compiled (or after 2 s) ---------- */
  const probe = $('#tw-probe');
  const t0 = performance.now();
  (function waitForTailwind() {
    if ((probe && probe.offsetWidth === 3) || performance.now() - t0 > 2000) {
      root.classList.add('ready');
      applyMatrix();
      if (hasGsap) ST.refresh();
      updateChrome();
      if (hasGsap) playIntro();
      jumpToHash();
      refreshed();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (hasGsap) ST.refresh(); refreshed(); });
    } else {
      requestAnimationFrame(waitForTailwind);
    }
  })();
})();
