// The scene: one tall column of air with a painted cherry at the top of the page and water at its foot.
// The back canvas holds everything behind the words. The front one holds the tree, which grows across
// the name, and the few petals that pass in front.
import { Paint } from './paint.js'
import * as S from './shaders.js'
import { THEMES } from './themes.js'
import { Units } from './tree.js'
import { heroTree, bough } from './plant.js'
import { Wind } from './air.js'
import { Petals } from './petals.js'
import { Swarm } from './swarm.js'
import { clamp, mix, smooth, random, add, cross, sub, rotate, unit, colour } from './util.js'

const EYE = 1150                                  // distance from the reader to the page
const SUN = unit([0.42, -0.72, 0.55])
const plain = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)

// A season as numbers, so that one can melt into the next.
const read = key => {
  const t = THEMES[key]
  return {
    uTop: plain(t.top), uEnd: plain(t.end), uCool: colour(t.cool), uWarm: colour(t.warm), uWilt: colour(t.wilt),
    uPetal: t.petal.flatMap(colour), uLeaf: t.leaf.flatMap(colour), uWood: t.wood.flatMap(colour), uWashes: t.washes.flatMap(plain), shade: plain(t.shade),
    uFar: plain(t.pond[0]), uDeep: plain(t.pond[1]), uBlush: plain(t.pond[2]), uGlint: plain(t.pond[3]), uInk: plain(t.css.ink),
    n: [t.wash, 0, t.wind, t.fall, t.count, key === 'sky' ? 1 : 0, key === 'glass' ? 1 : 0, 520]
  }
}

export class Stage {
  constructor({ back, front, art, seed = 7 }) {
    this.A = new Paint(back, { antialias: false, alpha: false, depth: false })
    this.B = new Paint(front, { antialias: true, alpha: true, depth: true })
    this.A.art({ ...art, temari: null }); this.B.art(art)
    this.seed = seed; this.rnd = random(seed * 31 + 5)
    this.units = new Units(8192)
    this.wind = new Wind(); this.petals = new Petals(190, seed + 4)
    this.time = 0; this.scroll = 0; this.pull = 0; this.gale = 0; this.energy = 0
    this.bend = [0, 0, 0]; this.bendV = [0, 0, 0]
    this.fine = 1; this.panes = []; this.rings = []; this.drawn = 0; this.wet = 1
    this.swarm = new Swarm(this)
    const A = this.A
    this.far = A.pool(200); this.mid = A.pool(200); this.near = this.B.pool(200)
    this.raft = A.pool(64); this.rafts = []
    // How far each flower, petal and leaf has opened, as a row of pixels both canvases can read.
    this.growTex = [A, this.B].map(({ gl }, i) => {
      const t = gl.createTexture(); [A, this.B][i].texture(0, t)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, 1024, 8)
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
      return t
    })
    this.growBytes = new Uint8Array(8192)
    A.prepare('ground', S.fullVert, S.groundFrag); A.prepare('wash', S.washVert, S.washFrag); A.prepare('petalSoft', S.petalVert(), S.petalFrag('#define SOFT\n'))
    this.B.prepare('petalSoft', S.petalVert(), S.petalFrag('#define SOFT\n')); this.B.prepare('wood', S.woodVert(''), S.woodFrag); this.B.prepare('ball', S.ballVert, S.ballFrag)
  }

  // ---- size and planting

  resize({ W, vh, page, hero, name, chart, names, water, dpr }) {
    const over = Math.round(clamp(vh * 0.16, 90, 170)), h = vh + over * 2
    const fine = Math.max(1, Math.min(dpr, 2, Math.sqrt(3.4e6 / (W * h)))) * this.fine
    const spot = [name.ram, name.last].flatMap(r => [r.x, r.y, r.w, r.h]).map(Math.round), fresh = W !== this.W || String(spot) !== String(this.spot)
    Object.assign(this, { W, vh, page, over, dpr: fine })
    for (const p of [this.A, this.B]) {
      const w = Math.round(W * fine), k = Math.round(h * fine), c = p.canvas
      if (c.width !== w || c.height !== k) { c.width = w; c.height = k }
      c.style.height = h + 'px'
    }
    this.canvasH = h
    this.wind.resize(W, vh)
    this.scene = (this.A.drop(this.scene), null)
    if (fresh) { this.heroH = hero; this.spot = spot; this.name = name; this.plant() }
    this.petals.pond = { y: water }
    this.limb(chart, names)
    this.swarm.place(chart, W < 760)
    this.base = W < 760 ? clamp(W * vh / 10500, 22, 34) : clamp(W * vh / 21000, 40, 76)
    if (fresh || !this.rafts.length) this.sow()
  }

  plant() {
    const { A, B, units } = this
    if (this.hero) { B.dropTree(this.hero.gl); A.dropTree(this.hero.back) }
    units.list.length = 0
    const tree = heroTree(units, random(this.seed), this.W, this.vh, this.name)
    this.hero = { tree, gl: B.tree(tree.buffers()), box: tree.box }
    this.size = tree.size; this.heroUnits = units.list.length
    this.gather(tree)
    this.trees = [this.hero]
    if (this.key) this.settle()
  }
  // Where the blossom hangs, as a small soft picture: the first wash is laid around it.
  gather(tree) {
    const { A } = this, gl = A.gl, s = tree.size, b = tree.box, m = s * 9, rect = this.washAt = [b[0] - m, b[1] - m, b[2] + m, b[3] + m]
    const w = 256, k = w / (rect[2] - rect[0]), h = Math.max(8, Math.round((rect[3] - rect[1]) * k)), c = document.createElement('canvas'), pen = c.getContext('2d')
    c.width = w; c.height = h; pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h); pen.globalCompositeOperation = 'lighter'
    for (const f of tree.flowers) for (const [r, tone] of [[s * 3.4, `rgba(255,0,0,${f.bud ? 0.08 : 0.24})`], [s * 9, 'rgba(0,255,0,.055)']]) {
      const x = (f.c[0] - rect[0]) * k, y = (f.c[1] - rect[1]) * k, g = pen.createRadialGradient(x, y, 0, x, y, r * k)
      g.addColorStop(0, tone); g.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)')); pen.fillStyle = g; pen.fillRect(x - r * k, y - r * k, r * k * 2, r * k * 2)
    }
    this.mass ||= gl.createTexture()
    A.texture(10, this.mass)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
  }
  // The bough the chart hangs from follows the layout, so it is regrown whenever that moves.
  limb(chart, names) {
    const { B, units } = this
    this.trees.slice(1).forEach(t => B.dropTree(t.gl))
    this.trees.length = 1; units.list.length = this.heroUnits
    const t = bough(units, this.W, chart, names)
    this.trees.push({ tree: t, gl: B.tree(t.buffers()), box: t.box })
    units.list.forEach((u, i) => { if (i >= this.heroUnits) { u.goal = this.wants(u); units.value[i] = u.goal } })
    this.dirty = true; this.stale = 9
  }

  // The opening: the branch arrives in bud, and the blossom opens along it from the trunk to the tips.
  wake() {
    const { flowers, leaves } = this.hero.tree
    for (const f of [...flowers, ...leaves]) {
      const u = this.units.list[f.unit], x = (f.c || f.base)[0] / this.W
      if (!u.goal) continue
      this.units.value[f.unit] = 0.3 + this.rnd() * 0.22; u.wait = (1 - Math.min(x, 1)) * 0.7 + this.rnd() * 0.3; u.rate = 1.05
    }
    this.dirty = true; this.stale = 9; this.wet = 0
  }

  // What the other seasons need is made ahead, a piece at a time, so that changing season never stutters.
  warm() {
    const { A } = this
    for (const [name, vert, frag] of [['copy', S.fullVert, S.copyFrag], ['glass', S.glassVert, S.glassFrag], ['ink', S.inkVert, S.inkFrag], ['sprite', S.spriteVert, S.spriteFrag], ['cloud', S.fullVert, S.cloudFrag], ['pond', S.pondVert, S.pondFrag]]) A.prepare(name, vert, frag)
    this.ahead = [() => this.clouds || this.paintClouds(), U => this.bokeh || this.paintFar(U), ...[0, 1].map(i => () => this.letters?.[i] && this.engrave(this.letters[i]))]
    this.aheadAt = this.time + 1
  }

  // Everything jumps to where the season wants it.
  settle() {
    this.units.list.forEach((u, i) => { u.goal = this.wants(u); u.wait = 0; this.units.value[i] = u.goal })
    this.dirty = true; this.stale = 9
  }
  wants(u) {
    const t = THEMES[this.key]
    return u.kind === 'flower' ? +(u.rank < t.flowers) : u.kind === 'leaf' ? +(u.rank < t.leaves) : 1
  }

  sow() { // petals resting on the pond
    const r = random(77), n = this.W < 760 ? 26 : 48
    this.rafts = Array.from({ length: n }, () => {
      const z = -Math.pow(r(), 1.5) * 1500 + 300, w = (this.W / 2) * (EYE - z) / EYE * 1.15
      return { x: this.W / 2 + r.range(-w, w), z, w, a: r.range(0, 6.28), s: this.size * r.range(0.8, 1.05), tone: r(), vx: 0, vz: 0, form: [r.range(0.3, 0.8), r.range(-0.2, 0.4), 0.02, r.range(0, 6)] }
    })
  }

  // ---- seasons

  season(key, now = false) {
    const first = !this.key
    this.key = key; this.goal = read(key)
    if (first || now) { this.look = read(key); if (this.hero) this.settle(); return }
    const r = this.rnd, { units } = this, falling = []
    units.list.forEach((u, i) => {
      const goal = this.wants(u)
      if (u.goal !== goal && u.kind !== 'petal') { u.goal = goal; u.wait = goal ? 0.35 + r() * 1.3 : r() * 0.9; u.rate = goal ? 1.1 : 2.2; if (!goal && u.kind === 'flower') falling.push(i) }
    })
    // Blossom that has to go, goes on the wind.
    let spare = 46
    for (const f of this.hero.tree.flowers) if (falling.includes(f.unit) && !f.bud) for (const p of f.petals) {
      if (spare-- <= 0) break
      const from = this.loosen(f, p)
      if (from) this.petals.list.push(Object.assign(this.petals.launch({}, { ...this.env(), shed: null, fall: 0 }, true), from, { vx: -60, vy: -20 }))
    }
    if (key !== 'glass') this.petals.clear()
    this.gale = 1; this.turning = 1.6; this.energy = 1
    this.bendV[0] -= this.size * 5
  }

  melt(dt) {
    const k = 1 - Math.exp(-dt * 3.4)
    for (const name in this.goal) { const a = this.look[name], b = this.goal[name]; for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * k }
  }

  grow(dt) {
    const { list, value } = this.units
    let busy = false
    for (let i = 0; i < list.length; i++) {
      const u = list[i], v = value[i]
      if (v === u.goal) continue
      if (u.wait > 0) { u.wait -= dt; continue }
      value[i] = v < u.goal ? Math.min(u.goal, v + u.rate * dt) : Math.max(u.goal, v - u.rate * dt)
      busy = true
    }
    if (busy) this.dirty = true
    this.stale += busy ? dt * (this.turning > 0 ? 12 : 2) : 0
  }

  // ---- shedding

  move(p, spur, w, ph) { // the same sway as the shaders
    const t = this.uBend[3], a = this.uTwig[3]
    const s = add(p, cross([a * Math.sin(t * 1.9 + ph), a * 0.6 * Math.sin(t * 1.3 + ph * 2), a * Math.cos(t * 1.6 + ph * 1.3)], sub(p, spur)))
    return [0, 1, 2].map(i => s[i] + this.uBend[i] * w * w + this.uTwig[i] * w * [Math.sin(t * 7 + ph), Math.cos(t * 8.3 + ph * 1.7), Math.sin(t * 6.1 + ph * 2.3)][i])
  }
  loosen(f, p) {
    const { list, value } = this.units
    if (value[p.unit] < 0.95) return null
    value[p.unit] = 0; Object.assign(list[p.unit], { goal: 1, wait: this.rnd.range(9, 20), rate: 0.4 })
    this.dirty = true
    const c = add(this.move(p.base, f.spur, f.w, f.phase), rotate(p.q, [0, 0.5 * p.s, 0]))
    return { x: c[0], y: c[1], z: c[2], q: [...p.q], size: p.s, tone: p.tone, form: [...p.form], vx: 0, vy: 4, vz: 0 }
  }
  shed(leaf, near = null) {
    const { tree } = this.hero, { value } = this.units, r = this.rnd, spot = f => f.c || f.base
    let list = leaf ? tree.leaves : tree.flowers
    if (near) list = list.filter(f => Math.hypot(spot(f)[0] - near[0], spot(f)[1] - near[1]) < near[2])
    for (let n = 0; n < 14; n++) {
      const f = r.pick(list)
      if (!f || value[f.unit] < 0.9 || f.bud) continue
      const c = spot(f)
      if (c[1] < this.scroll - 30 || c[1] > this.scroll + this.vh || c[0] > this.W + 20) continue
      const petal = this.loosen(f, leaf ? f : r.pick(f.petals))
      if (petal) return petal
    }
    return null
  }
  // A tap on the branch: it springs, and a handful of petals let go.
  shake(x, y) {
    this.energy = 1.3
    this.bendV[1] += this.size * 7; this.bendV[2] += this.size * 5; this.bendV[0] += (this.rnd() - 0.5) * this.size * 5
    const leafy = this.look.n[3] > 0.7
    for (let k = 0; k < 12; k++) {
      const from = this.shed(leafy ? 1 : 0, [x, y, this.size * 5])
      if (!from || this.petals.list.length > 170) break
      const p = this.petals.launch({}, { ...this.env(), shed: null, fall: leafy ? 1 : 0 }, true)
      this.petals.list.push(Object.assign(p, from, { vx: this.rnd.range(-70, 70), vy: this.rnd.range(-60, 50) }))
    }
  }
  overBranch(x, y) {
    if (y > this.hero.box[3] + 20) return false
    return this.hero.tree.flowers.some(f => Math.hypot(f.c[0] - x, f.c[1] - y) < f.r * 1.1) || this.hero.tree.leaves.some(l => this.units.value[l.unit] > 0.5 && Math.hypot(l.base[0] - x, l.base[1] - y) < l.s)
  }

  // ---- time

  env() {
    const n = this.look.n, inHero = clamp(1 - (this.scroll - this.heroH * 0.55) / (this.heroH * 0.5), 0, 1)
    const branch = this.hero && this.hero.box[3] > this.scroll + 40
    return {
      W: this.W, vh: this.vh, top: this.scroll, eye: this.eye(), size: this.size * 1.22, wind: n[2] - this.gale * 640, fall: n[3], deep: n[7],
      back: mix(0.84, 0.4, inHero), land: mix(0.12, 0.42, inHero), canLand: this.gale < 0.2, turn: this.turning > 0,
      shed: branch && !(this.turning > 0) ? leaf => this.shed(leaf) : null, ring: (x, z, s) => this.ring(x, z, s), inHero, glass: n[6]
    }
  }
  eye() {
    const down = smooth(this.page - this.vh * 1.6, this.page - this.vh, this.scroll)
    const t = this.time * 0.21
    return [this.W / 2 + (this.lean?.[0] || 0) + Math.sin(t) * 9, this.scroll + this.vh * (0.5 + 0.13 * down) + (this.lean?.[1] || 0) + Math.sin(t * 1.3 + 1) * 6, EYE]
  }

  advance(dt) {
    this.time += dt
    if (this.aim) { this.lean ||= [0, 0]; for (const i of [0, 1]) this.lean[i] += (this.aim[i] - this.lean[i]) * Math.min(1, dt * 2.4) }
    this.turning = Math.max(0, (this.turning || 0) - dt)
    this.gale = Math.max(0, this.gale - dt * 1.05); this.energy *= Math.exp(-dt * 1.5)
    this.melt(dt); this.grow(dt); this.wet = Math.min(1, this.wet + dt * 0.62)
    // The branch is one springy limb pushed about by the wind.
    const s = this.size, t = this.time, blow = (this.look.n[2] - this.gale * 320) / 20
    const rest = [blow * s * 0.05, Math.abs(blow) * s * 0.012, 0]
    for (let i = 0; i < 3; i++) { this.bendV[i] += ((rest[i] - this.bend[i]) * 46 - this.bendV[i] * 2.3) * dt; this.bend[i] += this.bendV[i] * dt }
    this.uBend = [this.bend[0] + s * 0.07 * Math.sin(t * 0.62), this.bend[1] + s * 0.04 * Math.sin(t * 0.83 + 1), this.bend[2] + s * 0.12 * Math.sin(t * 0.47 + 2), t]
    this.uTwig = [s * 0.05 * this.energy, s * 0.05 * this.energy, s * 0.05 * this.energy, 0.035 + 0.05 * Math.min(1, this.energy + this.gale)]
    // Scrolling drags a little of the air along with the page.
    if (Math.abs(this.pull) > 30) for (let k = 0; k < 3; k++) this.wind.stir(this.rnd() * this.W, this.rnd() * this.vh, (this.rnd() - 0.5) * this.pull * 0.12, this.pull * 0.12, 90)
    this.wind.step(dt)
    const env = this.env()
    this.petals.crowd(Math.round(this.base * this.look.n[4] * Math.max(env.inHero, 0.36 * smooth(this.page - this.vh * 2, this.page - this.vh * 1.2, this.scroll))), env, !this.petals.list.length)
    this.petals.step(dt, env, this.wind)
    this.rings = this.rings.filter(r => (r[2] += dt) < 5)
    this.floatRafts(dt); this.floatBall(dt)
    this.swarm.step(dt, this.wind)
  }

  ring(x, z, strength) { if (this.rings.length < 10) this.rings.push([x, z, 0, strength]) }
  // Lettering that stands in the water and is mirrored by it, given as pictures with their places on the page.
  stand(lines) {
    const gl = this.A.gl, x0 = Math.min(...lines.map(l => l.x)) - 8, y0 = Math.min(...lines.map(l => l.y)) - 8, x1 = Math.max(...lines.map(l => l.x + l.w)) + 8, y1 = Math.max(...lines.map(l => l.y + l.h)) + 8
    const k = Math.min(1.5, 2048 / (x1 - x0)), c = document.createElement('canvas'), pen = c.getContext('2d')
    c.width = Math.ceil((x1 - x0) * k); c.height = Math.ceil((y1 - y0) * k); pen.scale(k, k)
    for (const l of lines) pen.drawImage(l.image, l.x - x0, l.y - y0, l.w, l.h)
    if (this.words) gl.deleteTexture(this.words.tex)
    this.words = { tex: gl.createTexture(), at: [x0, y0, x1 - x0, y1 - y0] }
    this.A.texture(11, this.words.tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
  }
  // Where a touch meets the water, or null when it is above the horizon.
  onPond(x, y) {
    const e = this.eye(), k = (this.petals.pond.y - e[1]) / (y - e[1])
    if (y < e[1] + 14 || k < 0) return null
    return [e[0] + (x - e[0]) * k, EYE - EYE * k]
  }
  floatRafts(dt) {
    if (this.scroll + this.vh * 1.2 < this.page - this.vh * 0.6) return
    for (const p of this.rafts) {
      for (const r of this.rings) {
        const dx = p.x - r[0], dz = p.z - r[1], d = Math.hypot(dx, dz) || 1, g = Math.exp(-(((d - r[2] * 120) / 40) ** 2)) * r[3] * 60 * dt * Math.exp(-r[2])
        p.vx += (dx / d) * g; p.vz += (dz / d) * g
      }
      p.vx += (this.look.n[2] * 0.16 - p.vx) * dt * 0.7; p.vz += -p.vz * dt * 0.7
      p.x += p.vx * dt; p.z += p.vz * dt; p.a += p.vx * dt * 0.012
      if (p.x < this.W / 2 - p.w) p.x += p.w * 2; else if (p.x > this.W / 2 + p.w) p.x -= p.w * 2
    }
  }

  // The ball, once it has come down as far as the pond. It floats nearer to you than the address does.
  pondBall() {
    const b = this.afloat, y = this.petals.pond.y, z = b?.z ?? this.pondZ(), k = EYE / (EYE - z), e = this.eye(), x = b?.x ?? this.pondX()
    const r = clamp(this.W * 0.019, 13, 27) * k, line = e[1] + (y - e[1]) * k
    return { x: e[0] + (x - e[0]) * k, y: line - r * 0.36 + (b ? b.dip * r : 0), r, line }
  }
  // k: 0 to 1 over the stretch it may drift along, which is clear of the address.
  pondX(k = 0.5) {
    const { W } = this, near = EYE / (EYE - this.pondZ()), r = clamp(W * 0.019, 13, 27) * near, t = this.words?.at
    const lo = W < 760 ? W * 0.79 : Math.max(W * 0.79, t ? t[0] + t[2] + r * 1.5 : 0), hi = Math.max(lo, Math.min(lo + W * 0.1, W - r * 1.4))
    return W / 2 + (mix(lo, hi, k) - W / 2) / near
  }
  pondZ() { return clamp(this.vh * 0.52, 300, 520) }
  launchBall() {
    this.afloat = { x: this.pondX(), z: this.pondZ(), dip: 0.9, v: 0, vx: 0, roll: 0 }
    this.ring(this.afloat.x, this.afloat.z, 1.9)
    const at = this.pondBall()
    for (let i = 0; i < 6; i++) this.wind.puff(at.x, at.y - this.scroll, 260, 90)
  }
  floatBall(dt) {
    const b = this.afloat
    if (!b) return
    b.v += (-b.dip * 38 - b.v * 3.4) * dt; b.dip += b.v * dt
    for (const r of this.rings) { const d = Math.abs(Math.hypot(b.x - r[0], b.z - r[1]) - r[2] * 120); if (d < 14 && r[2] > 0.15) b.v += r[3] * 2.4 * dt }
    b.vx += (this.look.n[2] * 0.05 - b.vx) * dt * 0.4; b.x += b.vx * dt
    const lo = this.pondX(0), hi = this.pondX(1)
    if (b.x < lo || b.x > hi) { b.vx = -b.vx; b.x = clamp(b.x, lo, hi) }
    b.roll += b.vx * dt * 0.02 + b.v * dt * 0.25
  }
  drawBall(U, x, y, r, line, q, ghost = 0) { this.B.full(this.B.program('ball', S.ballVert, S.ballFrag), U, { uBall: [x, y, r, line], uTurn: q, uSkin: 12, uGhost: ghost }) }

  // ---- drawing

  set() {
    const l = this.look
    return {
      uView: [0, this.scroll - this.over, this.W, this.canvasH], uEye: this.eye(), uDpr: this.dpr, uTime: this.time, uGrow: 0,
      uBend: this.uBend || [0, 0, 0, 0], uTwig: this.uTwig || [0, 0, 0, 0.03], uSun: SUN, uCool: l.uCool, uWarm: l.uWarm, uWilt: l.uWilt, uPetal: l.uPetal, uLeaf: l.uLeaf, uWood: l.uWood,
      uPaint: 8, uStrokes: 9, uSink: 0, uLine: this.W < 760 ? 0.7 : 0.9,
      uTop: l.uTop, uEnd: l.uEnd, uPage: this.page
    }
  }

  refresh(U) {
    const { A, B } = this
    A.texture(0, this.growTex[0]); B.texture(0, this.growTex[1])
    if (this.dirty) {
      const v = this.units.value, b = this.growBytes
      for (let i = 0; i < this.units.list.length; i++) b[i] = v[i] * 255
      for (const { gl } of [A, B]) { gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 8, gl.RED, gl.UNSIGNED_BYTE, b) }
      this.dirty = false
    }
    if (this.stale >= 1) {
      this.stale = 0
      for (const t of this.trees) B.lampFor(t.gl, t.box, t === this.hero ? 1024 : 1024, SUN, U)
    }
    const n = this.look.n
    if (n[5] > 0.004 && !this.clouds) this.paintClouds()
    if (n[6] > 0.004 && !this.bokeh) this.paintFar(U)
    if (this.ahead?.length && this.time > this.aheadAt && !this.turning && this.energy < 0.3) { this.ahead.shift()(U); this.aheadAt = this.time + 0.7 }
  }

  paintClouds() {
    const { A } = this, gl = A.gl
    this.clouds = A.target(512, 512, { mips: true })
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.clouds.fbo); gl.viewport(0, 0, 512, 512)
    A.full(A.program('cloud', S.fullVert, S.cloudFrag), {})
    A.finish(this.clouds); this.tile(this.clouds.tex, gl.REPEAT)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  // Gives a line of the name its relief, the first time it is needed.
  engrave(t) {
    if (t.tex) return
    const gl = this.A.gl, r = t.relief()
    t.tex = gl.createTexture(); this.A.texture(7, t.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, r.w, r.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, r.data); gl.generateMipmap(gl.TEXTURE_2D)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  // The view behind the clear-glass season, painted once: the same branch many times over, far out
  // of focus, on a pale sky. It repeats without a seam, so it can scroll for ever.
  paintFar(U) {
    const { A } = this, gl = A.gl, r = random(4), W = 640, H = 1280
    const full = gl.createTexture(), bytes = new Uint8Array(8192)
    this.units.list.forEach((u, i) => { bytes[i] = u.kind !== 'leaf' || u.rank < 0.2 ? 255 : 0 })
    A.texture(7, full); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1024, 8, 0, gl.RED, gl.UNSIGNED_BYTE, bytes)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    A.texture(0, full)
    this.hero.back ||= A.tree(this.hero.tree.buffers())
    const b = this.hero.box, w = b[2] - b[0] + 60, h = b[3] - b[1] + 60, pw = 512, ph = Math.round((512 * h) / w)
    const sharp = A.target(pw, ph, { depth: true }), one = A.target(pw / 2, ph >> 1), two = A.target(pw / 2, ph >> 1), soft = A.target(pw / 2, ph >> 1), out = A.target(W, H, { mips: true })
    gl.bindFramebuffer(gl.FRAMEBUFFER, sharp.draw); gl.viewport(0, 0, pw, ph)
    gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    A.drawTree(this.hero.back, { ...U, uGrow: 0, uView: [b[0] - 30, b[1] - 30, w, h], uEye: [b[0] + w / 2, b[1] + h / 2, 60000], uBend: [0, 0, 0, 0], uTwig: [0, 0, 0, 0] })
    A.finish(sharp); gl.disable(gl.DEPTH_TEST)
    const blur = (from, to, x, y) => {
      A.texture(1, from.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h)
      A.full(A.program('blur', S.fullVert, S.blurFrag), { uTex: 1, uStep: [x / to.w, y / to.h] })
    }
    blur(sharp, one, 0.9, 0); blur(one, two, 0, 0.9)
    blur(two, one, 1.3, 0); blur(one, soft, 0, 1.3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo); gl.viewport(0, 0, W, H)
    gl.clearColor(0.93, 0.945, 0.97, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const prog = A.program('sprite', S.spriteVert, S.spriteFrag)
    const put = (x, y, hw, hh, angle, tint, mode, tex) => {
      if (tex) A.texture(1, tex)
      const reach = Math.hypot(hw, hh)
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
        if (x + ox + reach < 0 || x + ox - reach > W || y + oy + reach < 0 || y + oy - reach > H) continue
        A.full(prog, { uBox: [x + ox, y + oy, hw, hh], uSpin: [Math.cos(angle), Math.sin(angle)], uInto: [W, H], uTex: 1, uTint: tint, uMode: mode })
      }
    }
    const glow = [[0.76, 0.87, 0.96], [1, 1, 1], [0.97, 0.8, 0.86], [1, 1, 1], [0.8, 0.9, 0.97], [0.98, 0.86, 0.9]]
    for (let i = 0; i < 26; i++) { const q = r.range(150, 330); put(r() * W, r() * H, q, q * r.range(0.7, 1.2), 0, [...r.pick(glow), r.range(0.4, 0.85)], 1) }
    // Far to near: small, pale and very soft first.
    for (const [n, size, alpha, tex] of [[7, 170, 0.42, soft], [6, 260, 0.62, soft], [3, 340, 0.85, two]]) for (let i = 0; i < n; i++) {
      const q = size * r.range(0.8, 1.2), flip = r() < 0.4 ? -1 : 1
      put(r() * W, ((i + r()) / n) * H, q * flip, (q * h) / w, r.range(-0.5, 0.5) + Math.PI, [1, 1, 1, alpha], 0, tex.tex)
      if (i === n - 1) A.full(prog, { uBox: [W / 2, H / 2, W, H], uSpin: [1, 0], uInto: [W, H], uTint: [0.97, 0.96, 0.985, 0.2], uMode: 3 })   // a veil of air
    }
    for (let i = 0; i < 34; i++) { const q = Math.pow(r(), 2) * 26 + 5; put(r() * W, r() * H, q, q, 0, [...r.pick([[1, 1, 1], [1, 0.95, 0.97], [1, 0.9, 0.94]]), r.range(0.12, 0.42)], 2) }
    A.finish(out);[sharp, one, two, soft].forEach(t => A.drop(t))
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND)
    this.bokeh = out; this.tile(out.tex, gl.REPEAT)
    gl.deleteTexture(full); A.texture(0, this.growTex[0])
  }
  tile(tex, wrap) {
    const gl = this.A.gl
    this.A.texture(7, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  }

  draw() {
    const { A, B } = this, gl = A.gl, l = this.look
    if (!this.hero || gl.isContextLost()) return
    const U = this.set(), [wash, , , , , clouds, glass] = l.n, W = this.W, view = U.uView
    this.drawn++
    this.refresh(U)
    const [nf, nm, nn] = this.petals.write(this.far.data, this.mid.data, this.near.data, this.size * 2.2)
    A.fill(this.far, nf); A.fill(this.mid, nm); B.fill(this.near, nn)

    if (glass > 0.004 && !this.scene) this.scene = A.target(A.canvas.width, A.canvas.height, { mips: true })
    const T = glass > 0.004 ? this.scene : null
    gl.bindFramebuffer(gl.FRAMEBUFFER, T ? T.draw : null)
    gl.viewport(0, 0, A.canvas.width, A.canvas.height)
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    A.texture(3, this.clouds?.tex || this.growTex[0]); A.texture(4, this.bokeh?.tex || this.growTex[0])
    A.full(A.program('ground', S.fullVert, S.groundFrag), U, { uClouds: 3, uBokeh: 4, uCloudOn: clouds, uBokehOn: glass, uFarSize: [3 * Math.max(500, W * 1.04), 6 * Math.max(500, W * 1.04)] })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const heroOn = view[1] < this.washAt[3] + 60
    if (heroOn && wash > 0.004) A.full(A.program('wash', S.washVert, S.washFrag), U, { uRect: this.washAt, uMass: 10, uWashes: l.uWashes, uWet: smooth(0, 1, this.wet), uStrong: wash })
    A.drawPool(this.far, U)
    A.drawPool(this.mid, U)
    this.swarm.draw(this, U)
    this.pondPass(U)

    if (T) {
      A.finish(T)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND)
      A.texture(5, T.tex)
      A.full(A.program('copy', S.fullVert, S.copyFrag), { uTex: 5 })
      gl.enable(gl.BLEND)
      const prog = A.program('glass', S.glassVert, S.glassFrag)
      for (const p of this.panes) {
        if (p.y > view[1] + view[3] + 40 || p.y + p.h < view[1] - 40) continue
        A.full(prog, U, { uPane: [p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.h / 2], uMargin: 60, uScene: 5, uSize: [A.canvas.width, A.canvas.height], uRadius: p.r, uVeil: p.veil ?? 0.42, uFrost: p.frost ?? 3.4, uOn: glass, uLip: p.lip ?? 26, uPull: p.pull ?? 7, uShadeTone: l.shade })
      }
      for (const t of this.letters || []) {
        if (t.y > view[1] + view[3] || t.y + t.h < view[1]) continue
        this.engrave(t)
        A.texture(6, t.tex)
        A.full(A.program('ink', S.inkVert, S.inkFrag), U, { uRect: [t.x, t.y, t.x + t.w, t.y + t.h], uRelief: 6, uScene: 5, uOn: glass, uPull: t.pull, uStain: [0.62, 2.3, 1.55], uShadeTone: l.shade })
      }
    }

    // In front of the words: the tree, then what drifts closest to the reader.
    const g = B.gl
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, B.canvas.width, B.canvas.height)
    g.depthMask(true); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.disable(g.BLEND); g.enable(g.DEPTH_TEST)
    for (const t of this.trees) if (t.box[3] > view[1] - 60 && t.box[1] < view[1] + view[3] + 60) B.drawTree(t.gl, U)
    g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    if (this.afloat && view[1] + view[3] > this.petals.pond.y - 60) {
      const b = this.pondBall(), h = this.afloat.roll / 2, q = [0.38 * Math.cos(h), 0, Math.sin(h), 0.92 * Math.cos(h)], l = Math.hypot(...q), turn = q.map(v => v / l)
      this.drawBall(U, b.x, b.line + (b.line - b.y) + b.r * 0.42, b.r, b.line, turn, 1)
      this.drawBall(U, b.x, b.y, b.r, b.line, turn)
    }
    if (this.ball) this.drawBall(U, this.ball.x, this.ball.y, this.ball.r, 1e9, this.ball.q)
    B.drawPool(this.near, U)
    const shift = `translate3d(0,${view[1]}px,0)`
    if (shift !== this.shift) { this.shift = shift; A.canvas.style.transform = shift; B.canvas.style.transform = shift }
  }

  pondPass(U) {
    const { A } = this, gl = A.gl, y = this.petals.pond.y, view = U.uView, e = U.uEye, l = this.look
    if (view[1] + view[3] < y - this.vh * 0.7 || e[1] > y - 20) return
    const bottom = view[1] + view[3], rings = new Float32Array(40)
    this.rings.forEach((r, i) => rings.set(r, i * 4))
    // Until the reader reaches the foot of the page the water stays out of sight below.
    const show = smooth(this.page - this.vh * 1.75, this.page - this.vh * 1.12, this.scroll)
    if (show <= 0) return
    if (!this.words) A.texture(11, this.growTex[0])
    A.full(A.program('pond', S.pondVert, S.pondFrag), U, { uRect: [view[0], e[1], view[2], bottom], uPond: y, uFar: l.uFar, uDeep: l.uDeep, uBlush: l.uBlush, uGlint: l.uGlint, uInk: l.uInk, uRings: rings, uShow: show, uText: 11, uTextAt: this.words?.at || [0, 0, 0, 0] })
    const d = this.raft.data
    this.rafts.sort((a, b) => a.z - b.z)
    let n = 0
    for (const p of this.rafts) {
      const o = n++ * 16, c = Math.cos(p.a / 2), s = Math.sin(p.a / 2), h = Math.SQRT1_2
      // Lying flat: turned a quarter about x, then about the vertical by its own angle.
      const q = [c * -h, s * h, s * h * -1, c * h]
      d.set([p.x, y - 1.5 + Math.sin(this.time * 0.9 + p.x * 0.01) * 1.2, p.z, p.s, ...q, ...p.form, p.tone, l.n[3] > 0.7 ? 1 : 0, show * smooth(-1500, -900, p.z), 0.62 + Math.max(0, Math.abs(p.z) - 60) * 0.004], o)
    }
    A.fill(this.raft, n); A.drawPool(this.raft, U)
  }
}
