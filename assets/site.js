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

  // Figures fade up once as they enter, unless the reader prefers less motion.
  const reveals = document.querySelectorAll('.rv');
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
