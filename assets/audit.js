// Ram Kumar K, portfolio. "Self-check": a physics sketch of the Medical Report Simplifier's
// pipeline for the home page. Canvas 2D, no dependencies.
//
// An illustration, not a recording of the model. A report slides along a rail through the
// app's stations. The audit station stands for the second prompt, which checks the rewrite
// for the three errors the app's auditor prompt names (a flipped negation, a dropped finding,
// invented advice) and sends a failing rewrite back for another pass.
(() => {
  'use strict';
  const fig = document.querySelector('[data-audit]');
  if (!fig) return;
  const canvas = fig.querySelector('canvas');
  const ctx = canvas && canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  fig.classList.add('is-live');

  // Page colours come from the stylesheet. The report cards stay paper-coloured with dark text, so their red is the deep one.
  const css = getComputedStyle(document.documentElement);
  const hex = (n, d) => { const v = css.getPropertyValue(n).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : d; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
  const INK = hex('--ink', '#111111'), INK2 = hex('--ink-2', '#595959'), RULE = hex('--rule-2', '#c2c2c2'), RED = hex('--accent', '#d0140f'), PANEL = hex('--paper-2', '#f2f2f1'), PAGE = hex('--paper', '#ffffff');
  const INKc = rgb(INK), REDc = rgb(RED);
  const PAPER = '#eef0f2', CARD_INK = '#2e3034', CARD_RED = '#d0140f';
  const FONT = '"Schibsted Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const ERRORS = ['Negation flipped', 'Finding dropped', 'Advice invented'];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let still = motion.matches;

  let W = 0, H = 0, dpr = 1, railY = 0, xs = {}, cw = 56, ch = 72, small = false, fontPx = 12;
  let paused = false, visible = false, raf = 0, lastT = 0, clock = 0;
  let forceError = false, count = 0, errIdx = 0, gate = 0;   // gate: 0 = barrier up, 1 = sunk into the rail
  const pile = [];
  const fx = [];
  let card = null;

  function layout() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return false;
    W = r.width; H = r.height;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    small = W < 520;
    fontPx = small ? 11 : 12;
    cw = small ? 38 : 54; ch = Math.round(cw * 1.3);
    railY = Math.round(H - (small ? 80 : 92));
    const x0 = W * (small ? 0.06 : 0.05), x1 = W * (small ? 0.94 : 0.95);
    const span = x1 - x0;
    xs = { start: x0 - cw, extract: x0 + span * 0.14, rewrite: x0 + span * 0.4, audit: x0 + span * 0.66, export: x0 + span * 0.9 };
    pile.length = 0; fx.length = 0; gate = 0;
    newCard(true);
    return true;
  }

  // ------------------------------------------------------------------ the report card
  function lines(dense) {
    return Array.from({ length: 6 }, (_, i) => {
      const jar = dense && (i === 1 || i === 2 || i === 4 || (i === 5 && count % 2));
      return { w: dense ? 0.72 + ((i * 37) % 23) / 100 : 0.42 + ((i * 29) % 37) / 100, tw: 0, c: jar ? 1 : 0, tc: jar ? 1 : 0, flag: 0 };
    }).map((l) => { l.tw = l.w; return l; });
  }
  const gateX = () => xs.audit + cw * 0.5 + 8;
  function newCard(first) {
    count++;
    const err = forceError || count % 2 === 1;
    forceError = false;
    card = {
      x: first ? xs.extract - (W * 0.18) : xs.start, vx: 0, tx: xs.extract, r: -6, vr: 0, y: 0, vy: 0, falling: false,
      stage: 'extract', t: 0, scan: -1, lines: lines(true), err, failed: false, stamp: null, stampA: 0, settle: 0,
    };
  }
  function goTo(stage) { card.stage = stage; card.tx = xs[stage]; card.t = 0; card.settle = 0; }

  function update(dt) {
    const c = card;
    c.t += dt;
    // Drive along the rail: a spring toward the next station, with the card leaning as it accelerates.
    if (!c.falling) {
      const k = c.stage === 'back' ? 26 : 38, d = c.stage === 'back' ? 6.5 : 11;
      const ax = k * (c.tx - c.x) - d * c.vx;
      c.vx += ax * dt; c.x += c.vx * dt;
      c.vr += (180 * ((-ax * 0.004) - c.r) - 16 * c.vr) * dt;
      c.r += c.vr * dt;
      if (Math.abs(c.tx - c.x) < 1.5 && Math.abs(c.vx) < 12) c.settle += dt; else c.settle = 0;
    }
    for (const l of c.lines) {
      l.w += (l.tw - l.w) * (1 - Math.exp(-dt * 10));
      l.c += (l.tc - l.c) * (1 - Math.exp(-dt * 8));
      l.flag = Math.max(0, l.flag - dt * 0.2);
    }
    c.stampA += ((c.stamp ? 1 : 0) - c.stampA) * (1 - Math.exp(-dt * 12));

    switch (c.stage) {
      case 'extract':
        if (c.settle > 0.05 && c.scan < 0) c.scan = 0;
        if (c.scan >= 0) { c.scan += dt / 0.55; if (c.scan >= 1) { c.scan = -1; goTo('rewrite'); } }
        break;
      case 'rewrite':
      case 'back':
        if (c.stage === 'back' && c.settle > 0.08) { c.stage = 'rewrite'; c.t = 0; c.verdict = null; }
        if (c.stage === 'rewrite' && c.settle > 0.06 && !c.rewriting) {
          c.rewriting = true; c.rt = 0;
          fx.push({ type: 'pulse', x: xs.rewrite, t: 0, dur: 0.7 });
        }
        if (c.rewriting) {
          c.rt += dt;
          c.lines.forEach((l, i) => {
            if (c.rt > 0.1 + i * 0.09) {
              l.tc = 0;
              l.tw = 0.38 + ((i * 41) % 43) / 100;
              if (l.flag) l.flag = 0;
            }
          });
          if (c.rt > 0.95) {
            c.rewriting = false; c.stamp = null;
            if (c.err && !c.failed) c.bad = 1 + (errIdx % 4);   // this rewrite slips an error in
            goTo('audit');
          }
        }
        break;
      case 'audit':
        if (c.settle > 0.05 && c.scan < 0 && !c.verdict) c.scan = 0;
        if (c.scan >= 0) {
          c.scan += dt / 0.6;
          if (c.bad && c.scan > 0.5) { const l = c.lines[c.bad]; l.tc = 1; l.flag = 1; }
          if (c.scan >= 1) {
            c.scan = -1;
            if (c.bad) {
              c.verdict = 'fail'; c.stamp = ERRORS[errIdx % ERRORS.length]; errIdx++;
              fx.push({ type: 'kick', x: xs.audit, t: 0, dur: 0.5 });
              c.failed = true; c.bad = 0;
              c.stage = 'back'; c.tx = xs.rewrite; c.settle = 0;
              c.vx = -Math.max(420, W * 0.75); c.vr = 50;
            } else {
              c.verdict = 'pass'; c.stamp = 'Verified safe';
              fx.push({ type: 'pass', x: xs.audit, t: 0, dur: 0.6 });
            }
          }
        }
        if (c.verdict === 'pass' && c.t > 0) { c.passT = (c.passT || 0) + dt; if (c.passT > 0.7) { c.verdict = 'done'; goTo('export'); } }
        break;
      case 'export':
        // The stamp lets go halfway, then the report hops onto the stack of finished ones.
        if (c.stamp && c.x > (xs.audit + xs.export) / 2) c.stamp = null;
        if (c.settle > 0.04 && !c.falling) { c.falling = true; c.vy = -170; c.vr = (Math.random() - 0.5) * 70; }
        if (c.falling) {
          c.vy += 1500 * dt; c.y += c.vy * dt; c.r += c.vr * dt; c.vr *= Math.exp(-dt * 3);
          if (c.y > 0) {
            c.y = 0; c.vy *= -0.3; c.vr *= 0.5;
            if (Math.abs(c.vy) < 50) {
              pile.push({ r: Math.max(-7, Math.min(7, c.r)), dx: c.x - xs.export, lines: c.lines.map((l) => ({ w: l.w, c: 0, flag: 0 })) });
              if (pile.length > 3) pile.shift();
              newCard(false);
            }
          }
        }
        break;
      default:
        break;
    }
    // The gate sinks once a rewrite passes and rises again when the report has cleared it.
    const open = (c.verdict === 'pass' && (c.passT || 0) > 0.15) || (c.verdict === 'done' && c.x - cw / 2 < gateX() + 6);
    gate += ((open ? 1 : 0) - gate) * (1 - Math.exp(-dt * (open ? 14 : 9)));
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > fx[i].dur) fx.splice(i, 1); }
  }

  // ------------------------------------------------------------------ drawing
  function text(str, x, y, align, color, weight, size) {
    ctx.font = `${weight || 500} ${size || fontPx}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = PANEL; ctx.strokeText(str, x, y);
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function mix(a, b, t) {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
  }
  function drawCard(c, x, y, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.rotate(r * Math.PI / 180);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(-cw / 2 + 2, -ch / 2 + 4, cw, ch, 4); ctx.fill();
    ctx.fillStyle = PAPER; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    rrect(-cw / 2, -ch / 2, cw, ch, 4); ctx.fill(); ctx.stroke();
    if (c) {
      const pad = cw * 0.16, lh = (ch - pad * 2) / 6.4;
      c.lines.forEach((l, i) => {
        const ly = -ch / 2 + pad + lh * (i + 0.5);
        ctx.fillStyle = mix(CARD_INK, CARD_RED, Math.max(0, Math.min(1, l.c)));
        rrect(-cw / 2 + pad, ly - 1.4, (cw - pad * 2) * l.w, small ? 2.4 : 2.8, 1.2); ctx.fill();
        if (l.flag > 0.05) { ctx.globalAlpha = alpha * Math.min(1, l.flag * 2); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cw / 2 + 5, ly, 3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = alpha; }
      });
      if (c.scan !== undefined && c.scan >= 0) {
        const sy = -ch / 2 + ch * c.scan;
        const g = ctx.createLinearGradient(0, sy - 10, 0, sy + 2);
        g.addColorStop(0, 'rgba(46,48,52,0)'); g.addColorStop(1, 'rgba(46,48,52,0.18)');
        ctx.fillStyle = g; ctx.fillRect(-cw / 2, sy - 10, cw, 12);
        ctx.fillStyle = c.stage === 'audit' ? CARD_RED : CARD_INK; ctx.fillRect(-cw / 2 - 3, sy, cw + 6, 1.4);
      }
    }
    ctx.restore();
  }
  function stamp(c, x, y) {
    if (!c.stamp || c.stampA < 0.02) return;
    const bad = c.stamp !== 'Verified safe';
    ctx.save();
    ctx.globalAlpha = c.stampA;
    ctx.translate(x, y - ch / 2 - (small ? 16 : 20));
    ctx.font = `600 ${small ? 10.5 : 11.5}px ${FONT}`;
    const w = ctx.measureText(c.stamp).width + 16, h = small ? 20 : 22;
    ctx.fillStyle = bad ? CARD_RED : INK; rrect(-w / 2, -h / 2, w, h, h / 2); ctx.fill();
    ctx.fillStyle = bad ? '#ffffff' : PAGE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(c.stamp, 0, 0.5);
    ctx.restore();
  }
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // The machine boundary: nothing in the pipeline leaves it.
    ctx.save();
    ctx.setLineDash([3, 5]); ctx.strokeStyle = RULE; ctx.lineWidth = 1.2;
    rrect(10, 10, W - 20, H - 20, 12); ctx.stroke();
    ctx.restore();
    text(small ? 'Your machine only' : 'Runs on the reader’s machine: no cloud API', 24, 26, 'left', INK2);

    // Rail and stations.
    ctx.strokeStyle = `rgba(${INKc},0.45)`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(xs.start + cw * 0.6, railY); ctx.lineTo(xs.export + cw, railY); ctx.stroke();
    const labelY = railY + (small ? 26 : 30);
    const st = [
      ['extract', 'Extract', small ? 'PyMuPDF, OCR' : 'PyMuPDF, Tesseract'],
      ['rewrite', 'Rewrite', small ? 'Llama 3.2' : 'Llama 3.2 3B, local'],
      ['audit', 'Audit', small ? '2nd prompt' : 'Second prompt'],
      ['export', 'Export', small ? 'PDF, grade' : 'PDF and reading grade'],
    ];
    for (const [key, name, sub] of st) {
      const x = xs[key];
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, railY, 3.2, 0, Math.PI * 2); ctx.fill();
      text(name, x, labelY, 'center', INK, 600);
      text(sub, x, labelY + (small ? 15 : 17), 'center', INK2, 500, small ? 10.5 : 11.5);
    }
    // The audit gate: a barrier that sinks into the rail on a pass and turns red on a fail.
    const gx = gateX(), gh = (ch + 10) * (1 - gate);
    ctx.fillStyle = INK; ctx.fillRect(gx - 6, railY - 1.5, 12, 3);
    if (gh > 1) {
      ctx.strokeStyle = card && card.verdict === 'fail' ? RED : INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gx, railY - 2); ctx.lineTo(gx, railY - gh); ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // The loop back from the audit to the rewrite.
    const ly = railY - ch - (small ? 48 : 52);
    ctx.save();
    ctx.setLineDash([3, 4]); ctx.strokeStyle = `rgba(${REDc},0.6)`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(xs.audit, ly + 10); ctx.quadraticCurveTo((xs.audit + xs.rewrite) / 2, ly - 12, xs.rewrite + 6, ly + 10); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = `rgba(${REDc},0.85)`;
    ctx.beginPath(); ctx.moveTo(xs.rewrite + 2, ly + 13); ctx.lineTo(xs.rewrite + 12, ly + 9); ctx.lineTo(xs.rewrite + 5, ly + 3); ctx.fill();
    text(small ? 'Fails a check' : 'Fails a check: rewrite again', (xs.audit + xs.rewrite) / 2, ly - 12, 'center', RED, 600, small ? 10.5 : 11.5);

    // Effects.
    for (const f of fx) {
      const t = f.t / f.dur, e = 1 - t;
      if (f.type === 'pulse') {
        ctx.strokeStyle = `rgba(${INKc},${0.35 * e})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(f.x, railY - ch / 2 - 4, ch * 0.45 + 30 * t, 0, Math.PI * 2); ctx.stroke();
      } else if (f.type === 'kick') {
        ctx.strokeStyle = `rgba(${REDc},${0.8 * e})`; ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) { const yy = railY - ch * (0.25 + i * 0.25); ctx.beginPath(); ctx.moveTo(f.x - cw / 2 - 8 - 30 * t, yy); ctx.lineTo(f.x - cw / 2 - 20 - 46 * t, yy); ctx.stroke(); }
      } else if (f.type === 'pass') {
        ctx.strokeStyle = `rgba(${INKc},${0.5 * e})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(f.x, railY - ch / 2 - 4, ch * 0.5 + 24 * t, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // Finished reports stack up at the last station.
    for (const p of pile) drawCard(p, xs.export + p.dx, railY - ch / 2 - 5, p.r, 1);

    if (card) {
      const cy = railY - ch / 2 - 5 + card.y;
      drawCard(card, card.x, cy, card.r, 1);
      stamp(card, card.x, cy);
    }
    if (count > 1 && !still) text(`Report ${count}`, W - 22, 26, 'right', INK2);
  }

  // ------------------------------------------------------------------ still frame for reduced motion
  function renderStill() {
    if (!W) return;
    fx.length = 0; pile.length = 0; gate = 0;
    pile.push({ r: -4, dx: -2, lines: lines(false) }, { r: 3, dx: 1, lines: lines(false) });
    card = {
      x: xs.audit, vx: 0, tx: xs.audit, r: 0, vr: 0, y: 0, vy: 0, falling: false, stage: 'audit', t: 0, scan: -1,
      lines: lines(false), err: true, failed: true, stamp: ERRORS[0], stampA: 1, settle: 0, verdict: 'fail',
    };
    card.lines[2].c = 1; card.lines[2].tc = 1; card.lines[2].flag = 1;
    draw();
  }

  // ------------------------------------------------------------------ loop and controls
  const running = () => !still && !paused && visible && !document.hidden && W > 0;
  function wake() { if (!raf && running()) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if (!running()) return;
    let dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
    lastT = now; clock += dt;
    while (dt > 0) { const h = Math.min(1 / 120, dt); update(h); dt -= h; }
    draw();
    raf = requestAnimationFrame(frame);
  }
  const errBtn = fig.querySelector('[data-audit-error]');
  const pauseBtn = fig.querySelector('[data-audit-pause]');
  const live = fig.querySelector('[data-audit-live]');
  if (errBtn) {
    errBtn.addEventListener('click', () => {
      if (still) { errIdx++; card.stamp = ERRORS[errIdx % ERRORS.length]; draw(); if (live) live.textContent = `The audit flags: ${card.stamp}.`; return; }
      forceError = true;
      if (card && (card.stage === 'extract' || (card.stage === 'rewrite' && !card.rewriting))) { card.err = true; card.failed = false; forceError = false; }
      if (live) live.textContent = 'An error will be slipped into the next rewrite. Watch the audit send it back.';
      wake();
    });
  }
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', String(paused));
      pauseBtn.textContent = paused ? 'Play' : 'Pause';
      wake();
    });
  }
  new ResizeObserver(() => { if (layout()) { if (still) renderStill(); else draw(); } }).observe(canvas);
  new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; wake(); }, { threshold: 0.01 }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  const onMotion = (e) => {
    still = e.matches;
    fig.classList.toggle('is-still', still);
    if (still) { cancelAnimationFrame(raf); raf = 0; renderStill(); } else { layout(); wake(); }
  };
  if (motion.addEventListener) motion.addEventListener('change', onMotion);
  fig.classList.toggle('is-still', still);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (still) renderStill(); else draw(); });
})();
