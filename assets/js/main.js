// Ties the page to the scene: seasons, touch, the runs on the petals, and the few controls in the sections.
import { Stage } from './stage.js'
import { THEMES } from './themes.js'
import { RUNS } from './runs.js'
import { KINDS, describe, writeAttacks, writeRules, writeMeans } from './chart.js'
import { WORDS } from './words.js'
import { relief } from './letters.js'
import { clamp } from './util.js'

const at = path => new URL('../' + path, import.meta.url).href           // pictures live next to this folder, whatever page asks
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement
const memory = {
  get: k => { try { return localStorage.getItem('sakura.' + k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem('sakura.' + k, v) } catch { /* private window */ } }
}
const box = el => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height } }
const text = el => { const r = document.createRange(); r.selectNodeContents(el); return box(r) }
const calm = matchMedia('(prefers-reduced-motion: reduce)')
let stage = null, world = null, art = null, still = calm.matches, season = THEMES[memory.get('season')] ? memory.get('season') : 'bloom', attack = -1

// ---- seasons
$$('[data-seasons]').forEach((el, i) => {
  el.innerHTML = `<fieldset><legend>Season</legend>${Object.entries(THEMES).map(([key, t]) => `<label><input type="radio" name="season-${i}" value="${key}"><span>${t.short}</span></label>`).join('')}</fieldset>`
  el.addEventListener('change', e => setSeason(e.target.value))
})
function setSeason(key, now = false) {
  const t = THEMES[key]
  season = key
  for (const k in t.css) root.style.setProperty('--' + k, t.css[k])
  root.dataset.season = key
  $('meta[name=theme-color]').content = t.top
  $$('[data-seasons] input').forEach(i => { i.checked = i.value === key })
  $$('.bit').forEach(b => { b.textContent = t.fall === 1 ? 'leaf' : 'petal' })   // nothing but leaves in autumn
  label()
  stage?.season(key, now || still); world?.season(t, now || still)
  restart()
  if (stage && stage.fine < 1) { stage.fine = 1; redraw() }          // clear glass costs more to draw than the rest
  if (!now) memory.set('season', key)
  paint()
}

// ---- measuring: the page tells the scene where everything is
const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
const face = el => { const s = getComputedStyle(el); return `${s.fontWeight} ${s.fontSize} ${s.fontFamily}` }
// The box the letters themselves fill, from the top of a capital down to the line they stand on.
function stand(el) {
  const r = text(el)
  pen.font = face(el)
  const m = pen.measureText('K'), base = r.y + m.fontBoundingBoxAscent
  return { x: r.x, y: base - m.actualBoundingBoxAscent, w: r.w, h: m.actualBoundingBoxAscent, base }
}
// Writes an element's letters onto a canvas exactly where the page has them.
function trace(el, k, pad) {
  const r = text(el), c = document.createElement('canvas'), node = el.firstChild, range = document.createRange()
  c.width = Math.ceil((r.w + pad * 2) * k); c.height = Math.ceil((r.h + pad * 2) * k)
  const x = c.getContext('2d', { willReadFrequently: true })
  x.scale(k, k); x.font = face(el)
  const up = x.measureText('K').fontBoundingBoxAscent
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i); range.setEnd(node, i + 1)
    const g = box(range)
    x.fillText(node.data[i], g.x - r.x + pad, g.y - r.y + up + pad)
  }
  return { c, x, at: { x: r.x - pad, y: r.y - pad, w: c.width / k, h: c.height / k } }
}
// Where a petal can come to rest on the lettering, and the lettering as a relief for the clear season.
function lettering(h1) {
  const size = parseFloat(getComputedStyle(h1).fontSize), ledges = [], letters = []
  for (const el of h1.querySelectorAll('span')) {
    const { c, x, at } = trace(el, 1, 4), px = x.getImageData(0, 0, c.width, c.height).data, tops = new Float32Array(c.width).fill(1e9)
    for (let i = 0; i < c.width; i++) for (let j = 0; j < c.height; j++) if (px[(j * c.width + i) * 4 + 3] > 120) { tops[i] = at.y + j; break }
    ledges.push({ x: at.x, w: c.width, step: 1, tops, hold: 0.8 })
    const k = clamp(devicePixelRatio || 1, 1, 2), big = trace(el, k, Math.round(size * 0.16))
    letters.push({ ...big.at, pull: size * 0.2, relief: () => relief(big.x.getImageData(0, 0, big.c.width, big.c.height).data, big.c.width, big.c.height, size * 0.062 * k) })
  }
  return { ledges, letters }
}

let measured = '', sizing = null
function measure() {
  const W = root.clientWidth, vh = Math.max(innerHeight, $('#tall').offsetHeight), page = Math.round(document.body.getBoundingClientRect().height), tall = W < 761
  const plot = box($('#plot')), mail = stand($('#mail span:last-child'))
  const key = [W, vh, page, plot.x, plot.y, plot.w, plot.h, mail.base, !!world].map(Math.round).join()
  if (key === measured) return
  measured = key
  writeRules($('#rules'), attack, plot.w, tall)
  if (!stage) return
  const [ram, kumar, last] = $$('#name span').map(stand)
  const quiet = [ram, kumar, last, ...$$('.top nav, .under > *').map(el => el.matches('nav, p') ? text(el) : box(el))]
  // The names above the chart, whatever number stands under them, so that no flower opens over one.
  const names = tall ? [] : $$('#rules li').map(li => { const t = text(li.firstChild); return { ...t, w: Math.max(t.w, 78), h: t.h * 2 } })
  sizing = { W, vh, page, hero: $('.open').offsetHeight, name: { ram, kumar, last, quiet, foot: box($('.under')).y }, chart: plot, names, water: mail.base, dpr: devicePixelRatio || 1 }
  stage.resize(sizing)
  const name = lettering($('#name')), air = tall ? 10 : 24
  stage.letters?.forEach(t => t.tex && stage.A.gl.deleteTexture(t.tex))
  stage.letters = name.letters
  stage.panes = $$('[data-pane]').map(el => { const b = box(el); return { x: b.x - air, y: b.y - air, w: b.w + air * 2, h: b.h + air * 2, r: tall ? 18 : 28, lip: tall ? 16 : 24 } })
  stage.petals.ledges = name.ledges
  stage.petals.words = $$('.under p, .seasons label, .top a').map(text)
  world?.place(W, vh, sceneLayout)
  stage.stand([...$$('#mail span')].map(el => { const t = trace(el, clamp(devicePixelRatio || 1, 1, 2), 4); return { image: t.c, ...t.at } }))
  paint()
}

// ---- the loop
let last = 0, asked = false, pace = 16, seen = 0, before = 0, cut = 1, tries = 0
const restart = () => { pace = 16; seen = before = tries = 0 }
const redraw = () => { seen = 0; stage.resize(sizing) }
// Late frames for a while: draw fewer pixels rather than fewer frames, and check that it helped.
function adapt(gap) {
  pace += (gap - pace) * 0.06
  if (tries > 2 || ++seen < 50) return
  if (before) {
    const same = pace > before * 0.92
    if (same) { stage.fine /= cut; tries++; redraw() }        // it did not, so the pixels were not to blame, or a heavier scene came by: look again later
    before = 0; seen = same ? -260 : 0
  } else if (pace > 22 && stage.fine > 0.58) {
    before = pace; cut = clamp(Math.sqrt(17 / pace), 0.62, 0.9); stage.fine *= cut; redraw()
  }
}
function tick(now) {
  asked = false
  if (!stage) return
  const gap = now - last
  last = now
  stage.pull += ((scrollY - stage.scroll) / Math.max(gap, 8) * 1000 - stage.pull) * 0.3
  stage.scroll = scrollY
  const dt = clamp(gap / 1000, 0.001, 0.05)
  if (!still) {
    stage.advance(dt)
    if (gap < 200) adapt(gap)
  }
  try { frame(dt) } catch (e) { return without(e) }
  follow()
  if (!still && !document.hidden) paint()
}
// One picture of everything, with the scenes and the ball where they are now.
const view = () => ({ scroll: stage.scroll, top: stage.scroll - stage.over, H: stage.canvasH, dpr: stage.dpr, awake: stage.wet > 0.35, end: stage.scroll > stage.page - stage.vh * 1.42 })
function frame(dt) {
  if (world) {
    try { world.step(dt, view()) } catch (e) { close(e) }
    const f = world?.flight
    stage.ball = f ? { x: f.px, y: f.py, r: f.pr, q: [f.q.x, f.q.y, f.q.z, f.q.w] } : null
  }
  stage.draw()
  if (world) {
    world.draw(view())
    world.canvas.style.transform = `translate3d(0,${stage.scroll - stage.over}px,0)`
  }
}
function paint() { if (stage && !asked && !window.__hold) { asked = true; requestAnimationFrame(tick) } }

// With motion off, the scene is a photograph: let it run a few seconds unseen, then stop.
function rest() { stage.scroll = scrollY; stage.swarm.settle(); for (let i = 0; i < 420; i++) stage.advance(1 / 60); paint() }

function label() { const what = THEMES[season].fall === 1 ? 'leaves' : 'petals'; $('#motion').textContent = still ? `Let the ${what} fall` : `Stop the ${what}` }
function freeze(on) {
  still = on
  root.classList.toggle('still', on)
  if (on && stage) { stage.swarm.settle(); stage.ball = null }
  world?.freeze(on)
  label()
  last = performance.now(); paint()
}

// ---- touch and pointer
function listen() {
  let down = null, x0 = 0, y0 = 0, t0 = 0
  const inside = e => e.target.closest?.('a, button, input, label, .words, .print, .stage')
  addEventListener('pointermove', e => {
    if (!stage) return
    const dt = Math.max(e.timeStamp - t0, 4) / 1000, vx = (e.clientX - x0) / dt, vy = (e.clientY - y0) / dt
    if (t0 && dt < 0.2 && !still) stage.wind.stir(e.clientX, e.clientY, clamp(vx * 0.75, -1100, 1100), clamp(vy * 0.75, -1100, 1100), clamp(root.clientWidth * 0.12, 54, 110))
    x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp
    if (e.pointerType === 'mouse') {
      stage.aim = [(0.5 - e.clientX / innerWidth) * 46, (0.5 - e.clientY / innerHeight) * 26]
      hover = inside(e) ? null : [e.clientX, e.clientY]
      if (still) { point(); paint() }
    }
  }, { passive: true })
  addEventListener('pointerdown', e => { down = inside(e) ? null : [e.clientX, e.clientY, e.timeStamp]; x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp }, { passive: true })
  addEventListener('pointerup', e => {
    if (!stage || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9 || e.timeStamp - down[2] > 500) return
    down = null
    tap(e.clientX, e.clientY + scrollY, e.pointerType === 'mouse' ? 26 : 38)
  }, { passive: true })
}

function tap(x, y, reach) {
  const run = stage.swarm.pick(x, y, reach * 0.8)
  if (run >= 0) return show(run)
  const p = stage.petals.pick(x, y, reach, stage.eye())
  if (p) return hold(p, x, y)
  if (stage.petals.held || shown >= 0) return letGo()
  if (still) return
  const pond = y > stage.page - stage.vh && stage.onPond(x, y)
  if (pond) return stage.ring(pond[0], pond[1], 1.7)
  if (stage.overBranch(x, y)) return stage.shake(x, y)
  stage.wind.puff(x, y - scrollY, 420, 120)
}

// ---- the run behind a petal
const tag = $('#tag')
let timer = 0, shown = -1, hover = null
function write(run, big) {
  tag.hidden = false; tag.classList.remove('on')
  tag.querySelector('b').textContent = run.score.toFixed(3)
  tag.querySelector('p').innerHTML = describe(run)
  tag.classList.toggle('held', !!big)
  void tag.offsetWidth
  tag.classList.add('on')
}
// A petal in the air comes up to the reader, with its score written on it.
function hold(p, x, y) {
  letGo()
  const W = root.clientWidth, H = innerHeight, big = clamp(Math.min(W, H) * 0.32, 116, 168)
  const hx = clamp(x, big * 0.9, W - big * 0.9), hy = clamp(y - 60, scrollY + big * 0.9, scrollY + H - big * 0.62 - 150)
  stage.petals.catch(p, hx, hy, big)
  p.kind = Math.round(p.kind)
  write(RUNS[p.run ??= Math.floor(Math.random() * RUNS.length)], big)
  tag.style.setProperty('--big', big + 'px'); tag.dataset.leaf = p.kind
  const say = tag.querySelector('p'), half = say.offsetWidth / 2 + 16
  say.style.left = clamp(hx, half, W - half) - hx + 'px'
  root.classList.add('holding')
  timer = setTimeout(letGo, 5200)
  if (still) { for (let i = 0; i < 90; i++) stage.petals.hold(p, 1 / 60, { eye: stage.eye() }); paint() }
}
// A petal in the chart is named where it hangs.
function show(i) {
  if (i === shown) return
  letGo()
  shown = i
  stage.swarm.light(i, still)
  write(RUNS[i])
  const [x, y] = stage.swarm.where(i), say = tag.querySelector('p'), W = root.clientWidth, w = say.offsetWidth, right = x + 24 + w < W - 12
  say.style.left = ''
  tag.style.transform = `translate(${clamp(right ? x + 24 : x - 24 - w, 12, Math.max(12, W - w - 12)).toFixed(1)}px,${(y - 26).toFixed(1)}px)`
  if (still) paint()
}
function point() {
  if (!hover || stage.petals.held) return
  const i = stage.swarm.pick(hover[0], hover[1] + scrollY, 14)
  if (i >= 0) show(i); else if (shown >= 0) letGo()
}
function letGo() {
  clearTimeout(timer)
  tag.classList.remove('on'); tag.hidden = true; root.classList.remove('holding')
  if (shown >= 0) { shown = -1; stage?.swarm.light(-1, still) }
  const p = stage?.petals.held
  stage?.petals.drop()
  if (still) { if (p) { p.size = p.small; p.shrink = 0 } paint() }
}
function follow() {
  const p = stage.petals.held
  if (!p) return point()
  const e = stage.eye(), k = e[2] / (e[2] - p.z)
  tag.style.transform = `translate(${(e[0] + (p.x - e[0]) * k).toFixed(1)}px,${(e[1] + (p.y - e[1]) * k).toFixed(1)}px)`
  if (Math.abs(p.hy - scrollY - innerHeight / 2) > innerHeight * 0.75) letGo()
}

// ---- the chart
function choose(code) {
  attack = code
  $('#says').textContent = KINDS.find(k => k[0] === code)[2]
  const plot = $('#plot').offsetWidth
  if (plot) writeRules($('#rules'), code, plot, root.clientWidth < 761)
  if (stage) { letGo(); stage.swarm.filter(code, still); paint() }
}
writeAttacks($('#attacks'), choose)
writeMeans($('#means'))

// ---- the wall of words
const wall = $('#words'), gloss = $('#gloss')
let word = -1, reading = 0
wall.innerHTML = WORDS.map((w, i) => `<span role="option" id="w${i}" aria-selected="false"${i % 30 > 15 ? ' class="more"' : ''}>${w.word}</span>`).join('')
const gone = i => !wall.children[i].offsetParent || wall.children[i].getBoundingClientRect().left < -4
function read(i, yours = true) {
  if (yours) { clearInterval(reading); reading = -1; gloss.setAttribute('aria-live', 'polite') }
  if (i === word) return
  wall.children[word]?.setAttribute('aria-selected', 'false')
  word = i
  const w = WORDS[i], el = wall.children[i]
  el.setAttribute('aria-selected', 'true'); wall.setAttribute('aria-activedescendant', el.id)
  gloss.querySelector('b').textContent = w.word; gloss.querySelector('span').textContent = w.reading
  gloss.querySelector('em').textContent = w.meaning; gloss.querySelector('small').textContent = `JLPT N${w.level}`
}
const over = e => { const el = e.target.closest('[role=option]'); if (el) read([...wall.children].indexOf(el)) }
wall.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') over(e) })
wall.addEventListener('click', over)
wall.addEventListener('keydown', e => {
  const d = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: 1, ArrowRight: -1 }[e.key]
  if (d) { e.preventDefault(); let i = word; do i = (i + d + WORDS.length) % WORDS.length; while (gone(i)); read(i) }
})
// Until you point at one yourself, it reads on by itself, the way a finger moves down a page.
new IntersectionObserver(([e]) => {
  if (reading === -1) return
  clearInterval(reading); reading = 0
  if (e.isIntersecting && !still) reading = setInterval(() => { if (!still) { let i = word; do i = (i + 1) % WORDS.length; while (gone(i)); read(i, false) } }, 1900)
}, { threshold: 0.3 }).observe(wall)

// ---- the dashboard's five screens. The names turn the deck, and the deck tells the names which one is in front.
const SCREENS = [['analytics', 'Analytics'], ['predictor', 'Success predictor'], ['pitch', 'Pitch analyzer'], ['forecast', 'Sector forecast'], ['query', 'Plain-English query']]
const names = $('#screens'), print = $('#print'), deck = $('[data-stage=dash]')
names.innerHTML = SCREENS.map(([, n], i) => `<button type="button" aria-pressed="${!i}">${n}</button>`).join('')
function named(i) { [...names.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); [...print.children].forEach((s, k) => { s.hidden = k !== i }) }
function turnTo(i) { named(i); world?.stages.find(s => s.el === deck).inst?.show(i); paint() }
names.addEventListener('click', e => { const b = e.target.closest('button'); if (b) turnTo([...names.children].indexOf(b)) })
names.addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest('button'); if (b) turnTo([...names.children].indexOf(b)) })
deck.addEventListener('front', e => named(e.detail))
// Without the 3D deck, the same five as flat prints.
function flatten() {
  if (print.children.length) return
  print.innerHTML = SCREENS.map(([f, n], i) => `<div class="sheet"${i ? ' hidden' : ''} style="--sheet:url(${at(`img/ink-${f}.webp`)})"><i></i><img src="${at(`img/sad-${f}-1280.webp`)}" width="1280" height="800" alt="${n} screen of the Startup AI Dashboard" decoding="async" loading="lazy"></div>`).join('')
  print.addEventListener('click', () => print.classList.toggle('lit'))
}

// ---- the auditor's pencil gets to each word as you do, one mark after another
let pencil = 0
const marks = new IntersectionObserver(all => {
  for (const { target, isIntersecting } of all) {
    if (!isIntersecting) continue
    marks.unobserve(target)
    const now = performance.now(), wait = Math.max(250, pencil - now)
    pencil = now + wait + 560
    setTimeout(() => target.classList.add('marked'), wait)
  }
}, { rootMargin: '0px 0px -14% 0px', threshold: 0.6 })
$$('#medical li b').forEach(b => marks.observe(b))

// ---- the address, and stopping the petals
$('#copy').addEventListener('click', async () => {
  let ok = true
  try { await navigator.clipboard.writeText('ramkumartvkr@gmail.com') } catch { ok = false }
  $('#copy').textContent = ok ? 'Copied' : 'Select it by hand'
  $('#said').textContent = ok ? 'Email address copied.' : 'Copying is blocked here. The address is written on the page.'
  setTimeout(() => { $('#copy').textContent = 'Copy email' }, 2200)
})
$('#motion').addEventListener('click', () => freeze(!still))
calm.addEventListener('change', e => freeze(e.matches))
addEventListener('scroll', () => { if (still) paint() }, { passive: true })
document.addEventListener('visibilitychange', () => { last = performance.now(); paint() })

// ---- start
const picture = src => new Promise((yes, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => yes(i); i.onerror = () => no(new Error('no ' + src)); i.src = src })
const build = () => { stage = new Stage({ back: $('#behind'), front: $('#front'), art }) }
// No WebGL, or a graphics chip that refuses the scene: the page reads just as well without it.
function without(e) {
  console.info('Sakura: showing the page without its painted scene.', e.message)
  letGo()
  stage = world = null
  flatten(); root.classList.add('flat'); $$('.air').forEach(a => { a.hidden = true }); $('#motion').hidden = true
}
// Where each scene sits in its stage. `at`: where its middle goes, as fractions of the stage. margin: how far
// the painting stops short of each side: left, right, top, bottom.
function sceneLayout(kind, { w, h }) {
  const phone = w < 761
  if (phone) return {
    field: { frame: { want: 17, elev: 38, x: 3, at: [0.5, 0.6] }, margin: [0, 0, h * 0.16, h * 0.2] },
    fedids: { sheet: true, frame: { at: [0.5, 0.44] }, margin: [0, 0, 0, 0] },
    kotoba: { sheet: true, frame: { at: [0.5, 0.47], fill: 1.1 }, margin: [0, 0, 0, 0] },
    dash: { sheet: true, frame: { at: [0.5, 0.43] }, margin: [0, 0, 0, 0] },
    med: { sheet: true, frame: { at: [0.5, 0.47], fill: 1.1 }, margin: [0, 0, 0, 0] }
  }[kind]
  const r = w / h, near = Math.min(1, r / 1.7, 1.7 / r)          // step closer in a very wide or a squarish window, so the terraces still run off every side
  return { wide: true, ...{
    field: { frame: { want: 33 * near, elev: 28, x: 2, at: [0.5, 0.45] }, margin: [0, 0, h * 0.13, h * 0.18] },
    fedids: { frame: { at: [0.69, 0.46], fill: 1.04 }, margin: [40, 40, 60, 60] },
    kotoba: { frame: { at: [0.63, 0.54], fill: 1.08 }, margin: [60, 60, 60, 60] },
    dash: { frame: { at: [0.7, 0.47], fill: 1.08 }, margin: [40, 40, 50, 60] },
    med: { frame: { at: [0.6, 0.57], azim: -20, fill: 1.06 }, margin: [60, 60, 60, 60] }
  }[kind] }
}
async function open() {
  try {
    const [{ World }, temari] = await Promise.all([import('./world.js'), picture(at('art/temari.webp'))])
    if (!stage) return
    art.temari = temari; stage.B.art({ temari })
    const W = root.clientWidth, touch = matchMedia('(pointer: coarse)').matches
    world = new World({ canvas: $('#scenes'), stages: $$('[data-stage]').map(el => ({ el, kind: el.dataset.stage })), art: { ...art }, images: at('img/'), small: touch || Math.min(W, innerHeight) < 700, still })
    world.kick = paint
    world.first = (e, kind) => {
      if (stage.petals.held || shown >= 0) { letGo(); return true }
      const p = kind === 'field' && stage.petals.pick(e.clientX, e.clientY + scrollY, e.pointerType === 'mouse' ? 18 : 26, stage.eye())
      if (p) hold(p, e.clientX, e.clientY + scrollY)
      return !!p
    }
    world.pond = { spot: () => stage.pondBall(), land: () => stage.launchBall(), leave: () => { stage.afloat = null } }
    world.origin = blossom()
    world.season(THEMES[season], true)
    measure()
    world.warm(); paint()
  } catch (e) { close(e) }
}
// The ball starts out hidden in the tree, behind a flower that is in view.
function blossom() {
  const { W, vh } = stage, f = stage.hero.tree.flowers.filter(f => f.c[0] < W * 0.8 && f.c[1] > vh * 0.25).sort((a, b) => Math.abs(a.c[0] - W * 0.56) - Math.abs(b.c[0] - W * 0.56))[0]
  return f ? { x: f.c[0], y: f.c[1], r: stage.size * 0.5 } : null
}
// The scenes could not be drawn. Everything else goes on without them.
function close(e) {
  console.info('Sakura: showing the page without its 3D scenes.', e?.message)
  world = null; if (stage) stage.ball = null
  flatten(); root.classList.add('plain')
}
async function start() {
  setSeason(season, true); choose(-1); read(0, false)
  try {
    const sheets = Promise.all(['petals', 'strokes'].map(n => picture(at(`art/${n}.webp`))))
    await Promise.race([document.fonts.load('100px "Zen Antique Soft"', 'Ram'), new Promise(r => setTimeout(r, 1800))])
    const [petals, strokes] = await sheets
    art = { petals, strokes }
    build(); stage.season(season, true)
  } catch (e) { without(e) }
  measure()
  // Phones may take the graphics memory away while the page is in the background. Plant everything again when it is back.
  for (const c of $$('.air canvas')) {
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.add('blind'); letGo() })
    c.addEventListener('webglcontextrestored', () => {
      if (!stage || stage.A.gl.isContextLost() || stage.B.gl.isContextLost()) return
      build(); stage.season(season, true); stage.swarm.attack = attack; measured = ''; measure(); stage.swarm.settle(); stage.warm(); root.classList.remove('blind')
      if (still) rest()
    })
  }
  if (stage) { listen(); still ? rest() : stage.wake() }
  freeze(still)
  setTimeout(() => stage?.warm(), 1500)
  new ResizeObserver(() => measure()).observe(document.body)
  addEventListener('resize', measure)
  root.classList.add('ready')
  if (stage) open()
}
start()
// A handle for the console and for tests.
window.sakura = { get stage() { return stage }, get world() { return world }, frame, view, tick, measure, tap, setSeason, freeze, choose, letGo }
