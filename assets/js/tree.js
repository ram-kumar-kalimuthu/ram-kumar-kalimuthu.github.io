// Grows cherry wood: limbs from a few hand-placed points, twigs by rule, then blossoms, buds and leaves.
import { clamp, mix, smooth, add, sub, scale, dot, cross, len, unit, lerp3, perp, rotate, quatBasis, quatFrame, colour } from './util.js'

const DOWN = [0, 1, 0], VIEW = [0, 0, 1], LAMP = unit([0.36, -0.7, 0.6])
const STALK = colour('#a3a862'), STALK_TIP = colour('#a03a50'), BUD_WOOD = colour('#8a4640'), MIST = colour('#f7d9e0')

// One growth unit for everything that can open, shrink or fall off by itself.
export class Units {
  constructor(size) { this.size = size; this.list = []; this.value = new Float32Array(size) }
  add(kind, rank, value = 1) {
    if (this.list.length >= this.size) return 0
    this.list.push({ kind, rank, goal: value, wait: 0, rate: 1 })
    this.value[this.list.length - 1] = value
    return this.list.length - 1
  }
}

// Points along a Catmull-Rom curve, evenly spaced.
function curve(pts, step) {
  const P = [add(pts[0], sub(pts[0], pts[1])), ...pts, add(pts.at(-1), sub(pts.at(-1), pts.at(-2)))]
  const raw = []
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 16; k++) {
    const t = k / 16, a = P[i - 1], b = P[i], c = P[i + 1], d = P[i + 2]
    raw.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)))
  }
  raw.push(pts.at(-1))
  const along = [0]
  for (let i = 1; i < raw.length; i++) along.push(along[i - 1] + len(sub(raw[i], raw[i - 1])))
  const total = along.at(-1), n = Math.max(3, Math.round(total / step)), out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = (i / n) * total
    while (j < along.length - 2 && along[j + 1] < d) j++
    out.push(lerp3(raw[j], raw[j + 1], clamp((d - along[j]) / (along[j + 1] - along[j] || 1), 0, 1)))
  }
  return { pts: out, total }
}

// A line that wanders between -1 and 1 and never repeats.
const drift = rnd => {
  const v = Array.from({ length: 64 }, () => rnd.range(-1, 1)), o = rnd() * 64
  return x => { x += o; const i = Math.floor(x), f = x - i; return mix(v[i & 63], v[(i + 1) & 63], f * f * (3 - 2 * f)) }
}

export class Tree {
  // size: the length of one petal. quiet: boxes of lettering that no blossom may cover.
  constructor(units, rnd, size, quiet = []) {
    this.units = units; this.rnd = rnd; this.size = size
    this.quiet = quiet.map(b => ({ x: b.x - size * 0.4, y: b.y - size * 0.4, w: b.w + size * 0.8, h: b.h + size * 0.8 }))
    this.wood = []; this.index = []
    this.petals = []; this.hearts = []                     // instance records, see `lay`
    this.flowers = []; this.leaves = []
    this.box = [1e9, 1e9, -1e9, -1e9]
  }

  vert(p, n, c, u, v, anchor, unitId, weight, phase) {
    return this.wood.push(...p, ...n, ...c, u, v, ...anchor, unitId, weight, phase) / 17 - 1
  }

  // A tapering tube. `paint(t, r)` gives the colour, `radius(t)` the thickness.
  tube(pts, sides, radius, paint, { weight = () => 0, phase = 0, anchor = [0, 0, 0], unitId = -1 } = {}) {
    let along = unit(sub(pts[1], pts[0])), side = perp(along), prev = null, run = 0
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      if (i) run += len(sub(p, pts[i - 1]))
      along = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]))
      side = unit(sub(side, scale(along, dot(side, along))))
      const other = cross(along, side), ring = [], r = radius(t, run)
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, n = add(scale(side, Math.cos(a)), other, Math.sin(a))
        ring.push(this.vert(add(p, n, r), n, paint(t, r), k / sides, run / 10, anchor, unitId, weight(t), phase))
      }
      if (prev) for (let k = 0; k < sides; k++) this.index.push(prev[k], prev[k + 1], ring[k], ring[k], prev[k + 1], ring[k + 1])
      prev = ring
    })
  }

  // Wood alone. pts: control points. r: [thick, thin]. w: how far each end moves in the wind. pale: how far off it is.
  limb({ pts, r, w, tip = true, pale = 0 }) {
    const { rnd, size } = this, path = curve(pts, clamp(r[0] * 0.3, 2.5, 5)), n = path.pts.length - 1, seed = rnd()
    const thick = t => mix(r[0], r[1], Math.pow(t, 0.8)), knots = [], swell = drift(rnd), sx = drift(rnd), sy = drift(rnd), rough = drift(rnd)
    // It does not run true: it wanders by a part of its own thickness, over stretches of no particular length.
    path.pts.forEach((p, i) => {
      const run = (i / n) * path.total, k = thick(i / n), m = k * 0.62 * Math.min(1, i / 6), q = run / (k * 3.4 + 9), u = run / (k * 1.2 + 5)
      path.pts[i] = [p[0] + m * (sx(q) + 0.3 * sx(u + 40)), p[1] + m * (sy(q) + 0.34 * sy(u + 40)), p[2]]
    })
    for (let d = size * rnd.range(1, 2); d < path.total; d += size * rnd.range(1.4, 4)) knots.push([d, rnd.range(0.05, 0.26)])
    const radius = (t, run) => {
      const base = thick(t); let k = base * (1 + 0.16 * swell(run / (base * 4 + 12)) + 0.1 * rough(run / (base * 0.9 + 4)))
      for (const [d, h] of knots) k *= 1 + h * Math.exp(-(((run - d) / (base * 0.6 + 2.5)) ** 2))
      return tip && t > 0.98 ? k * 0.6 : k
    }
    // The bark shader wants to know how thick the wood is here, which limb this is, and how far off.
    this.tube(path.pts, r[0] > 13 ? 24 : r[0] > 5 ? 14 : 8, radius, (t, k) => [k, seed, pale], { weight: t => mix(w[0], w[1], t), phase: 0 })
    for (const p of path.pts) this.grow(p, r[0])
    return {
      total: path.total,
      at: t => {
        const i = clamp(Math.floor(t * n), 0, n - 1)
        return { p: path.pts[i], along: unit(sub(path.pts[i + 1], path.pts[i])), r: thick(t), w: mix(w[0], w[1], t) }
      }
    }
  }

  // A limb that sprouts twigs along its length, thicker with blossom the thinner the wood gets.
  // from, to: where along it the twigs stand. every: how far apart, in petals. reach: how long they are, in petals.
  // rise: which way they like to grow (-1 up, 1 down). lush: how full the blossom is.
  branch({ pts, r, w, from = 0.2, to = 0.96, every = 3, reach = 5, rise = 0, lush = 1, pale = 0, bare = 0, end = true }) {
    const { rnd, size } = this, l = this.limb({ pts, r, w, pale })
    let side = rnd() < 0.5 ? 1 : -1
    const step = (every * size) / l.total
    for (let t = from + step * rnd.range(0, 0.5); t < to; t += step * rnd.range(0.7, 1.35)) {
      const k = l.at(t)
      side = -side
      this.twig(k, side, size * reach * rnd.range(0.55, 1.15) * mix(1.1, 0.7, t), { rise, lush, pale, r: Math.min(k.r * 0.5, size * 0.13), w: w[1] })
      if (rnd() > bare && k.r < size * 0.34) this.cluster(k, side, lush * 0.75, pale)
    }
    if (end) { const k = l.at(0.999); this.bunch(k.p, k.along, k.w, lush, pale) }
    return l
  }

  // One season's shoot: it leaves at an angle, turns a little at every node, and carries bunches on short spurs.
  twig(from, side, length, { rise, lush, pale, r, w, deep = 0 }) {
    const { rnd, size } = this, flat = unit([-from.along[1] * side, from.along[0] * side, 0]), a = rnd.range(0.55, 1.05)
    lush *= rnd.range(0.62, 1.15)
    let d = unit(add(add(scale(from.along, Math.cos(a)), flat, Math.sin(a)), VIEW, rnd.range(-0.35, 0.5))), p = from.p
    const n = Math.max(2, Math.round(length / (size * 1.5))), pts = [p]
    for (let i = 0; i < n; i++) {
      const kink = (i % 2 ? 1 : -1) * rnd.range(0.05, 0.3)
      d = unit(add(add(d, [d[1], -d[0], 0], kink), [0, rise * 0.22 - 0.05, 0]))
      p = add(p, d, (length / n) * rnd.range(0.85, 1.15)); pts.push(p)
    }
    if (this.blocked(p, size * 1.4)) return
    const l = this.limb({ pts, r: [r, size * 0.05], w: [from.w, w], pale })
    const step = (size * 1.55) / l.total
    for (let t = rnd.range(0.25, 0.45); t < 0.93; t += step * rnd.range(0.75, 1.3)) if (rnd() < 0.55 + 0.4 * lush) this.cluster(l.at(t), rnd() < 0.5 ? 1 : -1, lush * mix(0.6, 1, t), pale)
    if (!deep && length > size * 4.2) this.twig(l.at(rnd.range(0.35, 0.6)), rnd() < 0.5 ? 1 : -1, length * rnd.range(0.4, 0.6), { rise, lush, pale, r: r * 0.7, w, deep: 1 })
    const k = l.at(0.999)
    this.bunch(k.p, k.along, k.w, lush * 1.1, pale)
  }

  // A stubby spur on the side of the wood, and the bunch at its end.
  cluster(k, side, lush, pale) {
    const { rnd, size } = this, flat = [-k.along[1] * side, k.along[0] * side, 0]
    const out = unit(add(add(add(flat, k.along, rnd.range(-0.2, 0.7)), VIEW, rnd.range(-0.5, 0.8)), DOWN, rnd.range(-0.3, 0.35)))
    const foot = add(k.p, out, k.r * 0.6), tip = add(foot, out, size * rnd.range(0.12, 0.3))
    if (this.blocked(tip, size)) return
    this.tube([foot, lerp3(foot, tip, 0.5), tip], 5, t => size * mix(0.07, 0.055, t), () => lerp3(BUD_WOOD, MIST, pale * 0.6), { weight: () => k.w })
    this.bunch(tip, out, k.w, lush, pale)
  }

  // Three to seven flowers on long stalks from one bud, making half a ball. Leaves wait among them for their season.
  bunch(p, out, w, lush, pale) {
    const { rnd, size } = this, phase = rnd.range(0, 6.28), a = perp(out), b = cross(out, a), turn = rnd.range(0, 6.28)
    const leaves = 1 + Math.round(rnd() * 1.6)
    for (let k = 0; k < leaves; k++) this.leaf(p, out, w, phase, pale)
    const n = Math.round(rnd.range(2.4, 5.6) * lush * (pale ? 0.8 : 1))
    for (let k = 0; k < n; k++) {
      const c = 1 - ((k + 0.5) / n) * 1.16, s = Math.sqrt(1 - c * c), f = turn + k * 2.4
      this.blossom(p, unit(add(add(add(add(scale(out, c), a, s * Math.cos(f)), b, s * Math.sin(f)), DOWN, rnd.range(0, 0.45)), VIEW, 0.2)), w, phase, pale)
    }
  }

  blossom(spur, d, w, phase, pale) {
    const { rnd, size } = this, kind = rnd()
    const open = kind < 0.8 ? rnd.range(1.02, 1.42) : kind < 0.89 ? rnd.range(0.5, 0.8) : rnd.range(0.12, 0.2), bud = open < 0.3
    const s = size * mix(1, 0.88, pale), f = { spur, d, w, phase, open, bud, pale, r: s * (bud ? 0.6 : rnd.range(0.86, 1.1)), reach: s * (bud ? rnd.range(0.9, 1.5) : rnd.range(0.95, 1.6)) }
    f.c = add(spur, d, f.reach)
    this.flowers.push(f)
  }

  leaf(spur, out, w, phase, pale = 0) {
    const { rnd, size } = this, rank = rnd(), young = rank < 0.16
    const along = unit(add(add(add(scale(out, 0.7), DOWN, rnd.range(0, 0.9)), VIEW, rnd.range(-0.1, 0.5)), rnd.dir(), 0.7))
    const s = size * (young ? rnd.range(1.1, 1.6) : rnd.range(2, 3)), u = this.units.add('leaf', rank, 0)
    const facing = unit(add(add(VIEW, [0, -1, 0], rnd.range(0.1, 0.9)), rnd.dir(), 0.45))
    const q = quatFrame(along, facing), form = [rnd.range(-0.4, -1.1), rnd.range(-0.5, 0.35), rnd.range(0, 0.05), rnd.range(0, 6.28)], tone = rnd()
    this.leaves.push({ unit: u, base: spur, spur, q, s, form, tone, w, phase })
    this.petals.push([...spur, s, ...q, ...form, tone, 1, 1 - pale * 0.6, 0.15, ...spur, w, phase, u, -1])
    this.grow(add(spur, along, s))
  }

  grow(p, r = 0) {
    const b = this.box
    b[0] = Math.min(b[0], p[0] - r); b[1] = Math.min(b[1], p[1] - r); b[2] = Math.max(b[2], p[0] + r); b[3] = Math.max(b[3], p[1] + r)
  }

  // Would something of this size at p touch the lettering?
  blocked(p, r) { return this.quiet.some(b => p[0] > b.x - r && p[0] < b.x + b.w + r && p[1] > b.y - r && p[1] < b.y + b.h + r) }

  // Blossoms jostle until they no longer sit inside each other, and move out of the way of the lettering.
  settle(extra = []) {
    const { rnd, quiet } = this
    let flowers = this.flowers
    for (let pass = 0; pass < 36; pass++) {
      for (let i = 0; i < flowers.length; i++) for (let j = i + 1; j < flowers.length; j++) {
        const a = flowers[i], b = flowers[j]
        if (Math.abs(a.c[0] - b.c[0]) > 90) continue
        const gap = sub(a.c, b.c), l = len(gap) || 1, need = (a.r + b.r) * (a.bud || b.bud ? 0.42 : 0.6)
        if (l < need) { const k = ((need - l) / l) * 0.5; a.c = add(a.c, gap, k); b.c = add(b.c, gap, -k) }
      }
      for (const f of flowers) {
        const away = sub(f.c, f.spur), l = len(away) || 1
        f.c = add(f.spur, away, mix(1, f.reach / l, 0.35))
        for (const b of quiet) {
          const m = f.r * 1.12, x0 = b.x - m, x1 = b.x + b.w + m, y0 = b.y - m, y1 = b.y + b.h + m, [x, y, z] = f.c
          if (x <= x0 || x >= x1 || y <= y0 || y >= y1) continue
          const d = [x - x0, x1 - x, y - y0, y1 - y], k = d.indexOf(Math.min(...d))
          f.c = [k === 0 ? x0 : k === 1 ? x1 : x, k === 2 ? y0 : k === 3 ? y1 : y, z]
        }
      }
    }
    // Any that could not get out of the way without tearing its stalk was never there.
    this.flowers = flowers = flowers.filter(f => !this.blocked(f.c, f.r * 0.95) && len(sub(f.c, f.spur)) < f.reach * 1.9)
    // A bunch is a round thing: flowers with others between them and the sun sit in its shade.
    for (const f of flowers) {
      let dark = 0
      for (const o of flowers) {
        const d = sub(o.c, f.c), l = len(d)
        if (o !== f && l < this.size * 3.4) dark += (1 - l / (this.size * 3.4)) * Math.max(0, dot(d, LAMP) / l) * (o.bud ? 0.3 : 1)
      }
      f.dark = clamp(dark * 0.52, 0, 1)
    }
    for (const f of [...flowers, ...extra]) this.lay(f)
    return this
  }

  lay(f) {
    const { rnd } = this, pale = f.pale || 0
    f.unit = this.units.add('flower', rnd())
    const away = unit(sub(f.c, f.spur))
    const axis = f.axis || unit(add(add(scale(away, 0.62), VIEW, f.bud ? 0.1 : rnd() < 0.16 ? rnd.range(-0.5, -0.05) : rnd.range(0.2, 1.1)), rnd.dir(), f.bud ? 0.1 : 0.36))
    f.axis = axis
    // The stalk leaves the spur along its own line and arrives behind the flower.
    const foot = add(f.c, axis, -f.r * 0.26), mid = add(lerp3(f.spur, foot, 0.55), add(scale(axis, -0.2), DOWN, -0.12), len(sub(foot, f.spur)) * 0.5)
    const pts = [0, 0.25, 0.5, 0.75, 1].map(t => lerp3(lerp3(f.spur, mid, t), lerp3(mid, foot, t), t))
    this.tube(pts, 4, t => f.r * mix(0.024, 0.038, t), t => lerp3(lerp3(STALK, STALK_TIP, smooth(0.35, 1, t)), MIST, pale * 0.7), { weight: () => f.w, phase: f.phase, anchor: f.spur, unitId: f.unit })
    this.grow(f.c, f.r)

    const u = perp(axis), v = cross(axis, u), spin = rnd.range(0, 6.28), dark = f.dark || 0
    f.q = quatBasis(rotate2(u, v, spin), rotate2(u, v, spin + Math.PI / 2), axis)
    this.hearts.push([...f.c, f.r * (f.bud ? 0.8 : 1), ...f.q, 0, 0, 0, 0, 0, 0, 1 - pale, dark, ...f.spur, f.w, f.phase, f.unit, -1])
    f.petals = []
    for (let k = 0; k < 5; k++) {
      const a = spin + (k / 5) * Math.PI * 2 + rnd.range(-0.07, 0.07), tilt = f.open + rnd.range(-0.1, 0.1)
      const R = rotate2(u, v, a), y = add(scale(R, Math.sin(tilt)), axis, Math.cos(tilt)), z = add(scale(axis, Math.sin(tilt)), R, -Math.cos(tilt))
      const q = quatBasis(cross(y, z), y, z), s = f.r * rnd.range(0.95, 1.05), id = this.units.add('petal', rnd())
      const base = add(add(f.c, R, f.r * 0.045), axis, (k % 2) * f.r * 0.02)
      const form = f.bud ? [1.9, 0.9, 0, 0] : [rnd.range(0.3, 1.05), rnd.range(-0.45, 0.6), rnd.range(0.015, 0.07), rnd.range(0, 6.28)]
      const tone = f.bud ? 1.6 : rnd()
      f.petals.push({ unit: id, base, q, s, form, tone, free: 0 })
      this.petals.push([...base, s, ...q, ...form, tone, 0, 1 - pale * 0.75, dark, ...f.spur, f.w, f.phase, id, f.unit])
    }
  }

  buffers() {
    return {
      wood: new Float32Array(this.wood), index: new Uint32Array(this.index),
      petals: new Float32Array(this.petals.flat()), petalCount: this.petals.length,
      hearts: new Float32Array(this.hearts.flat()), heartCount: this.hearts.length
    }
  }
}

const rotate2 = (u, v, a) => add(scale(u, Math.cos(a)), v, Math.sin(a))
