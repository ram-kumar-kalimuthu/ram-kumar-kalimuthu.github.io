// All 2,475 runs as petals. Each one hangs at the score it got, in the cluster of the rule that was
// defending it. The ones that ended up guessing lie in a drift on the ground.
import { RUNS, RULES } from './runs.js'
import { clamp, smooth, random, unit, quatFrame } from './util.js'

const N = RUNS.length, TAU = Math.PI * 2, GONE = 0, FLYING = 1, RESTING = 2, LEAVING = 3
const PALE = 0.24   // how much is left of the others while one petal is read
const air = [0, 0]
const SHARE = RULES.map((_, c) => Math.sqrt(RUNS.filter(r => r.rule === c).length)), WHOLE = SHARE.reduce((a, b) => a + b, 0)

// Where each rule's cluster sits across a chart of width `w`.
export function columns(w, gap) {
  let x = 0
  const room = w - gap * (RULES.length - 1)
  return SHARE.map(s => { const c = { x, w: (s / WHOLE) * room }; x += c.w + gap; return c })
}

export class Swarm {
  constructor(stage) {
    this.stage = stage
    const r = this.rnd = random(31)
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.turn = new Float32Array(N * 4)
    this.goal = new Float32Array(N * 3); this.lie = new Float32Array(N * 4)
    this.wait = new Float32Array(N); this.alpha = new Float32Array(N); this.state = new Uint8Array(N)
    this.seed = Float32Array.from({ length: N }, () => r()); this.other = Float32Array.from({ length: N }, () => r())
    this.order = RUNS.map((_, i) => i)
    this.started = false; this.attack = -1; this.lit = -1; this.dim = 1; this.time = 0; this.awake = 0; this.down = 0
  }

  // The page says where the chart is: `box.y` is a score of 1, `box.y + box.h` a score of 0.
  place(box, tall) {
    const moved = this.box && [box.x - this.box.x, box.y - this.box.y]
    this.box = box; this.tall = tall
    this.size = clamp(box.w / 92, 8.6, 15)
    this.cols = columns(box.w, tall ? 4 : 20).map(c => ({ x: box.x + c.x, w: c.w }))
    if (moved) for (let i = 0; i < N; i++) { this.pos[i * 3] += moved[0]; this.pos[i * 3 + 1] += moved[1] }
    this.arrange()
    if (this.started) this.awake = 1
  }
  at(score) { return this.box.y + (1 - score) * this.box.h }

  // Finds every visible petal a place of its own.
  arrange() {
    const r = random(97), { size: s, goal } = this, cell = s, grid = new Map(), key = (x, y) => Math.floor(x / cell) * 65536 + Math.floor(y / cell)
    const near = (x, y) => {
      let d = 9e9
      const i = Math.floor(x / cell), j = Math.floor(y / cell)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of grid.get((i + a) * 65536 + j + b) || []) d = Math.min(d, (q[0] - x) ** 2 + (q[1] - y) ** 2)
      return d
    }
    const step = s * 0.7
    this.shown = 0
    this.cols.forEach((col, c) => {
      const mine = RUNS.filter(q => q.rule === c && this.shows(q)), fallen = mine.filter(q => Math.abs(q.score - 0.5) < 0.006), hung = mine.filter(q => !fallen.includes(q)), cx = col.x + col.w / 2
      this.shown += mine.length
      const bins = new Float32Array(Math.ceil(this.box.h / step) + 4)
      for (const q of hung) { const b = (1 - q.score) * this.box.h / step + 1, i = Math.floor(b); bins[i] += 1 }
      // How many hang at each height, smoothed, and never so wide that the column gets square shoulders.
      const wide = b => { let n = 0; for (let k = -2; k <= 2; k++) n += (bins[Math.floor(b) + k] || 0) * [1, 0.72, 0.28][Math.abs(k)]; return n }, room = col.w / 2 - s * 0.2, most = Math.max(1, ...bins.map((_, i) => wide(i)))
      for (const q of hung) {
        const y0 = this.at(q.score), n = wide((1 - q.score) * this.box.h / step + 1), half = Math.max(s * 0.5, Math.min(room * Math.pow(n / most, 0.62), n * s * 0.34)) * (0.88 + 0.12 * Math.sin(q.score * 210 + c * 2))
        let best = -1, X = cx, Y = y0
        for (let k = 0; k < 7; k++) {
          const u = r() * 2 - 1, x = cx + half * u, y = y0 + (r() - 0.5) * s * 0.7, d = near(x, y)
          if (d > best) { best = d; X = x; Y = y }
        }
        const id = key(X, Y); if (!grid.has(id)) grid.set(id, []); grid.get(id).push([X, Y])
        this.rest(q.i, X, Y, r, false)
      }
      // A drift as wide as it needs to be, highest in the middle.
      const across = Math.min(col.w * 0.98, s * 2.2 + fallen.length * s * 0.32), tallest = fallen.length * s * s * 0.105 / (across * 0.62)
      for (const q of fallen) {
        const u = clamp((r() + r()) - 1, -1, 1) * 0.5 + (r() - 0.5) * 0.5, top = Math.pow(1 - u * u * 1.02, 0.9) * tallest
        this.rest(q.i, cx + u * across, this.at(0.5) - s * 0.18 - top * Math.pow(r(), 0.85), r, true)
      }
    })
    this.order.sort((a, b) => goal[a * 3 + 2] - goal[b * 3 + 2])
  }
  rest(i, x, y, r, flat) {
    const a = r() * TAU, o = i * 3
    this.goal[o] = x; this.goal[o + 1] = y; this.goal[o + 2] = r.range(-12, 12)
    const q = flat ? quatFrame(unit([Math.cos(a), Math.sin(a) * 0.3, r.range(-0.3, 0.5)]), unit([r.range(-0.35, 0.35), -0.8, r.range(0.4, 0.9)]))
      : quatFrame([Math.cos(a), Math.sin(a), 0], unit([r.range(-0.5, 0.5), r.range(-0.55, 0.45), 1]))
    this.lie.set(q, i * 4)
  }
  shows(run) { return this.attack < 0 || run.attack === this.attack }

  // Sends a petal off from somewhere above what the reader can see.
  drop(i, wait) {
    const r = this.rnd, o = i * 3, s = this.stage, a = unit(r.dir()), h = r.range(0, 3), k = Math.sin(h)
    this.pos[o] = this.goal[o] + r.range(-150, 190) * (this.tall ? 0.5 : 1); this.pos[o + 1] = Math.min(this.box.y - 40, Math.max(s.scroll - 30, this.box.y - s.vh * 0.6)) - r() * s.vh * 0.2; this.pos[o + 2] = r.range(-60, 90)
    this.vel[o] = r.range(-40, 40); this.vel[o + 1] = 160; this.vel[o + 2] = 0
    this.turn.set([a[0] * k, a[1] * k, a[2] * k, Math.cos(h)], i * 4)
    this.wait[i] = wait; this.alpha[i] = 0; this.state[i] = FLYING
  }
  enter() {
    this.started = true; this.awake = 1
    for (const q of RUNS) if (this.shows(q)) this.drop(q.i, this.rnd() * 1.7)
  }
  // Another kind of attack: what does not belong blows away, what does falls in.
  filter(attack, now) {
    this.attack = attack; this.lit = -1
    this.arrange()
    if (now || !this.started) { if (this.started) this.settle(); return }
    for (const q of RUNS) {
      const on = this.shows(q), here = this.state[q.i] === FLYING || this.state[q.i] === RESTING
      if (on && here) { this.state[q.i] = FLYING; this.wait[q.i] = this.seed[q.i] * 0.35 }
      else if (on) this.drop(q.i, 0.25 + this.rnd() * 0.9)
      else if (here) { this.state[q.i] = LEAVING; this.wait[q.i] = this.rnd() * 0.3 }
    }
    this.awake = 1
  }
  settle() {
    this.started = true
    for (const q of RUNS) {
      const on = this.shows(q)
      this.state[q.i] = on ? RESTING : GONE; this.alpha[q.i] = +on
    }
    this.pos.set(this.goal); this.turn.set(this.lie); this.vel.fill(0); this.down = this.shown; this.awake = 0; this.fresh = true
  }

  inView() { const b = this.box, s = this.stage; return b && b.y - s.vh * 0.5 < s.scroll + s.vh && b.y + b.h + 40 > s.scroll }

  step(dt, wind) {
    if (!this.box) return
    const st = this.stage
    if (!this.started && this.box.y < st.scroll + st.vh * 0.74 && this.box.y + this.box.h > st.scroll) this.enter()
    if (!this.started || !this.inView()) return
    const { pos, vel, goal, turn, lie, wait, alpha, state, seed, other } = this, blown = wind.busy > 60
    if (!this.awake && !blown) return
    this.time += dt
    const t = this.time, top = st.scroll
    let busy = 0, down = 0
    for (let i = 0; i < N; i++) {
      const m = state[i]
      if (m === GONE) continue
      const o = i * 3, x = pos[o], y = pos[o + 1]
      let ax = 0, ay = 0
      if (blown && y > top - 40 && y < top + st.vh + 40) {
        wind.at(x, y - top, air)
        const w = Math.hypot(air[0], air[1])
        if (w > 150) { const k = (w - 150) / w; ax = air[0] * k; ay = air[1] * k }
      }
      if (m === RESTING) {
        if (ax || ay) { state[i] = FLYING; wait[i] = 0 } else { down++; continue }
      }
      if (wait[i] > 0) { wait[i] -= dt; busy = 1; if (m === FLYING && alpha[i] > 0.9) down++; continue }
      busy = 1
      const a = seed[i], b = other[i]
      if (m === LEAVING) {
        vel[o] += (-620 - 380 * a - vel[o]) * dt * 3; vel[o + 1] += (-60 + 220 * Math.sin(t * 5 + a * 40) - vel[o + 1]) * dt * 3
        alpha[i] -= dt * 1.9
        if (alpha[i] <= 0) { state[i] = GONE; alpha[i] = 0 }
        this.spin(i, dt, 1, a, b, t)
      } else {
        const dx = goal[o] - x, dy = goal[o + 1] - y, dz = goal[o + 2] - pos[o + 2], far = Math.min(1, Math.hypot(dx, dy) / 130)
        // Falls no faster than a petal does, swinging from side to side until it is nearly there.
        const swing = Math.cos(t * (2.6 + a * 2) + b * TAU) * 150 * far
        const vx = clamp(dx * 3, -260, 260) + swing, vy = clamp(dy * 3.4, -300, 290 + 130 * b) + Math.abs(swing) * -0.35 * far
        const g = Math.min(1, dt * (5 + 6 * (1 - far)))
        vel[o] += (vx - vel[o]) * g + ax * dt * 7; vel[o + 1] += (vy - vel[o + 1]) * g + ay * dt * 7; vel[o + 2] += (dz * 3 - vel[o + 2]) * g + (ax || ay ? 160 * dt : 0)
        alpha[i] = Math.min(1, alpha[i] + dt * 3.2)
        this.spin(i, dt, far, a, b, t)
        if (far < 0.0035 && Math.abs(vel[o]) + Math.abs(vel[o + 1]) < 5 && this.near(i)) {
          state[i] = RESTING; vel[o] = vel[o + 1] = vel[o + 2] = 0; pos[o] = goal[o]; pos[o + 1] = goal[o + 1]; pos[o + 2] = goal[o + 2]
          for (let k = 0; k < 4; k++) turn[i * 4 + k] = lie[i * 4 + k]
          down++; this.fresh = true
          continue
        }
        if (far < 0.12) down++
      }
      pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt
    }
    this.down = down; this.awake = busy; this.fresh = true
  }
  near(i) { const a = this.turn, b = this.lie, o = i * 4; return Math.abs(a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3]) > 0.9995 }

  // Tumbles while there is far to go, then turns to the way it will lie.
  spin(i, dt, far, a, b, t) {
    const q = this.turn, l = this.lie, o = i * 4, h = dt * 0.5 * far * 5.5
    const wx = Math.sin(t * 2.1 + a * 20) * h * 1.3, wy = (b - 0.5) * 2 * h, wz = Math.cos(t * 1.7 + b * 20) * h
    let x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3]
    const nx = x + wx * w + wy * z - wz * y, ny = y - wx * z + wy * w + wz * x, nz = z + wx * y - wy * x + wz * w, nw = w - wx * x - wy * y - wz * z
    const k = (1 - far) * (1 - far) * Math.min(1, dt * 7), s = nx * l[o] + ny * l[o + 1] + nz * l[o + 2] + nw * l[o + 3] < 0 ? -k : k
    x = nx * (1 - k) + l[o] * s; y = ny * (1 - k) + l[o + 1] * s; z = nz * (1 - k) + l[o + 2] * s; w = nw * (1 - k) + l[o + 3] * s
    const n = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1)
    q[o] = x * n; q[o + 1] = y * n; q[o + 2] = z * n; q[o + 3] = w * n
  }

  // The petal under the pointer.
  pick(x, y, reach) {
    let best = -1, d = reach * reach
    if (!this.started) return -1
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== RESTING) continue
      const q = (this.pos[i * 3] - x) ** 2 + (this.pos[i * 3 + 1] - y) ** 2 - (this.pos[i * 3 + 2] + 12) * 0.6
      if (q < d) { d = q; best = i }
    }
    return best
  }
  where(i) { return [this.pos[i * 3], this.pos[i * 3 + 1]] }
  // Point at one petal and the others pale, so it and its label can be read.
  light(i, now) { if (i !== this.lit) { this.lit = i; this.fresh = true } if (now) this.dim = i < 0 ? 1 : PALE }

  draw(stage, U) {
    const { A } = stage
    if (!this.started || !this.inView()) return
    this.pool ||= A.pool(N + 1, 2)
    const fall = stage.look.n[3], dim = this.lit < 0 ? 1 : PALE
    if (this.dim !== dim) { this.dim += (dim - this.dim) * 0.22; if (Math.abs(this.dim - dim) < 0.01) this.dim = dim; this.fresh = true }
    if (this.fresh || this.fallWas !== fall) {
      this.fresh = false; this.fallWas = fall
      const d = this.pool.data, { pos, turn, alpha, state, seed, other, size: s } = this
      let n = 0
      const put = (i, big) => {
        const o = n++ * 16, p = i * 3, q = i * 4, a = seed[i], b = other[i], score = RUNS[i].score, leaf = b < fall ? 1 : 0
        d[o] = pos[p]; d[o + 1] = pos[p + 1]; d[o + 2] = pos[p + 2] + (big ? 30 : 0); d[o + 3] = s * (leaf ? 1.35 : 1) * (0.9 + 0.22 * a) * (big ? 2.1 : 1)
        d[o + 4] = turn[q]; d[o + 5] = turn[q + 1]; d[o + 6] = turn[q + 2]; d[o + 7] = turn[q + 3]
        d[o + 8] = leaf ? -0.5 : 0.35 + 0.4 * b; d[o + 9] = 0.6 * a - 0.2; d[o + 10] = 0.03; d[o + 11] = b * 6
        d[o + 12] = a * 0.98 + (score < 0.88 ? 2.02 + 0.98 * smooth(0.88, 0.56, score) - a * 0.98 : 0); d[o + 13] = leaf; // Pale while it crosses the words above the bough.
        d[o + 14] = big ? 1 : alpha[i] * this.dim * (state[i] === RESTING ? 1 : 1 - 0.68 * smooth(10, 130, this.box.y - pos[p + 1])); d[o + 15] = 0.6
      }
      for (const i of this.order) if (state[i] !== GONE && alpha[i] > 0.004 && i !== this.lit) put(i, false)
      if (this.lit >= 0) put(this.lit, true)
      A.fill(this.pool, n)
    }
    A.drawPool(this.pool, U, { uSink: 1 })
  }
}
