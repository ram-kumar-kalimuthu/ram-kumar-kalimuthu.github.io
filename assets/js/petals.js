// The loose petals: where they come from, how they drift, land, get caught and leave again.
import { clamp, random, rotate, unit, quatAxis, quatFrame, quatToward } from './util.js'
import { flyStep, spin } from './air.js'

const air = [0, 0]

export class Petals {
  constructor(max, seed = 11) {
    this.max = max; this.rnd = random(seed); this.list = []; this.time = 0
    this.ledges = []; this.words = []; this.held = null; this.pond = null
  }

  // Sends a petal off, from the tree if it can spare one, otherwise from just above the view.
  launch(p, env, first = false) {
    const r = this.rnd, leaf = r() < env.fall ? 1 : 0, from = !first && env.shed && r() < 0.86 ? env.shed(leaf) : null
    const lane = r()
    p.kind = leaf
    p.size = env.size * (leaf ? r.range(1.25, 1.6) : r.range(0.82, 1.06))
    // Lanes: far behind the words, close in front of them, or level with them so they can land.
    p.lane = lane < env.back ? 'back' : lane < env.back + env.land ? 'land' : 'near'
    p.zed = p.lane === 'back' ? -r.range(40, env.deep) : p.lane === 'land' ? r.range(12, 34) : r() < 0.25 ? r.range(330, 470) : r.range(70, 260)
    p.light = r.range(0.86, 1.18) * (leaf ? 0.8 : 1); p.twist = r.range(-1, 1); p.cup = leaf ? 0.1 : r.range(0.2, 0.9)
    p.form = leaf ? [r.range(-0.4, -1.1), r.range(-0.3, 0.5), r.range(0, 0.05), r.range(0, 6.28)] : [r.range(0.3, 0.95), r.range(-0.4, 0.5), r.range(0.01, 0.05), r.range(0, 6.28)]
    p.tone = r(); p.age = 0; p.load = 0; p.alpha = 1; p.mode = 'fly'; p.tried = -1; p.near = 0; p.veil = 1
    p.vx = p.vy = p.vz = 0; p.wx = r.range(-1, 1); p.wy = r.range(-1, 1); p.wz = r.range(-1, 1)
    if (from) {
      Object.assign(p, from)
      return p
    }
    const k = (env.eye[2] - p.zed) / env.eye[2], w = (env.W / 2 + 40) * k, h = (env.vh / 2 + 50) * k
    p.x = env.eye[0] + r.range(-w, w); p.z = p.zed
    p.y = first ? env.eye[1] + r.range(-h, h) : env.eye[1] - h + r.range(0, 8)
    p.q = quatAxis(unit(r.dir()), r.range(0, 3)); p.vy = p.size * 1.6
    return p
  }

  // Fills or thins the air to `n` petals.
  crowd(n, env, first) {
    while (this.list.length < Math.min(n, this.max)) this.list.push(this.launch({}, env, first))
    this.want = n
  }

  // The panes are only there to rest on in the clear-glass season.
  clear() { for (const p of this.list) if (p.mode === 'rest' && this.ledges[p.ledge]?.glass) this.release(p, this.rnd.range(-30, 10), -20) }

  release(p, vx = 0, vy = 0) {
    if (p === this.held) this.held = null
    p.mode = 'fly'; p.vx = vx; p.vy = vy; p.vz = 0
    p.wx = this.rnd.range(-2, 2); p.wy = this.rnd.range(-2, 2); p.wz = this.rnd.range(-2, 2)
    p.tried = p.ledge ?? -1
  }

  step(dt, env, wind) {
    this.time += dt
    const { eye, W, vh, top } = env, list = this.list
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      p.age += dt
      if (p.mode === 'held') { p.veil = 1; this.hold(p, dt, env); continue }
      const k = eye[2] / (eye[2] - p.z), sx = eye[0] + (p.x - eye[0]) * k, sy = eye[1] + (p.y - eye[1]) * k - top
      p.veil += ((this.crosses(sx, sy + top, p.size * k * 0.45) ? (p.near ? 0.3 : 0.3 + 0.7 * env.glass) : 1) - p.veil) * Math.min(1, dt * 5)
      wind.at(sx, sy, air)
      const t = this.time, blow = env.wind * (0.75 + 0.5 * Math.sin(t * 0.23 + p.y * 0.0016) + 0.25 * Math.sin(t * 0.71 + p.x * 0.004))
      const wx = blow + air[0], wy = air[1], push = Math.hypot(air[0], air[1])
      if (p.mode === 'rest') { this.rest(p, dt, push, wx, wy); continue }
      if (p.mode === 'float') { this.drift(p, dt, env, wx); continue }
      const fresh = Math.min(1, p.age / 0.7), wz = (p.zed - p.z) * 0.55 * fresh
      const py = p.y
      flyStep(p, dt * 0.5, wx, wy, wz); flyStep(p, dt * 0.5, wx, wy, wz)
      p.near += ((p.lane !== 'back' && p.age > 1.1 ? 1 : 0) - p.near) * 1
      if (p.near && p.lane === 'land' && env.canLand) this.land(p, py, push, env.glass > 0.5)
      if (this.pond && p.y > this.pond.y && py <= this.pond.y + 40) { this.touch(p, env); continue }

      // Leaving the view on one side means coming back on the other, always out of sight.
      const m = (eye[2] - p.z) / eye[2], w = (W / 2 + p.size * 1.6 + 16) * m, h = (vh / 2 + p.size * 1.6 + 16) * m
      if (Math.abs(p.y - eye[1]) > h + vh * 0.4) { if (list.length > this.want) { list.splice(i, 1); continue } this.launch(p, env, true); p.near = p.lane === 'back' ? 0 : 1; continue }   // the page jumped
      if (p.y > eye[1] + h) {
        if (list.length > this.want) { list.splice(i, 1); continue }
        this.launch(p, env)
      } else if (p.y < eye[1] - h - 20 && p.age > 0.5) {
        this.launch(p, { ...env, shed: null }, true); p.y = eye[1] + (vh / 2 + p.size * 1.6 + 16) * (eye[2] - p.z) / eye[2] - 1; p.near = p.lane === 'back' ? 0 : 1
      }
      // In the gust that changes the season, whatever blows out on one side is new on the other.
      if (p.x < eye[0] - w) { if (env.turn) { const y = p.y; this.launch(p, env, true); p.y = y; p.near = p.lane === 'back' ? 0 : 1 } p.x = eye[0] + w } else if (p.x > eye[0] + w) p.x = eye[0] - w
    }
    if (list.length < this.want) this.crowd(this.want, env)
  }

  // Is something you read written here? Petals turn pale behind paragraphs, so the words stay clear.
  crosses(x, y, r) {
    for (const w of this.words) if (y > w.y - r && y < w.y + w.h + r && x > w.x - r && x < w.x + w.w + r) return true
    return false
  }

  land(p, py, push, glass) {
    if (push > 70) return
    for (let n = 0; n < this.ledges.length; n++) {
      const l = this.ledges[n]
      if (n === p.tried || (l.glass && !glass) || p.x < l.x || p.x > l.x + l.w) continue
      const at = i => l.tops ? l.tops[clamp(Math.round((p.x - l.x + i) / l.step), 0, l.tops.length - 1)] : l.y
      const y = at(0), foot = p.size * 0.16
      if (!(y < 1e8) || py + foot > y || p.y + foot < y) continue
      p.tried = n
      const slope = (at(5) - at(-5)) / 10
      if (Math.abs(slope) > 0.75 || this.rnd() > (l.hold ?? 0.7) || list_near(this.list, p, l)) return
      const r = this.rnd, s = r() < 0.5 ? -1 : 1
      p.mode = 'rest'; p.ledge = n; p.stay = r.range(5, 16); p.y = y - foot * 0.7
      p.lie = quatFrame(unit([s, slope * s + r.range(-0.12, 0.12), r.range(-0.1, 0.35)]), unit([slope * 0.7 + r.range(-0.2, 0.2), -0.7, r.range(0.55, 0.95)]))
      return
    }
  }

  rest(p, dt, push, wx, wy) {
    p.q = quatToward(p.q, p.lie, 1 - Math.exp(-dt * 7))
    p.z += (14 - p.z) * Math.min(1, dt * 5); p.load *= 0.94
    spin(p.q, 0, 0, Math.sin(this.time * 2.1 + p.tone * 9) * dt * 0.12)
    p.stay -= dt * (1 + push * 0.02)
    if (p.stay < 0 || push > 90) this.release(p, wx * 0.7, Math.min(-20, wy * 0.6))
  }

  // ---- caught by a finger: the petal flies up, turns its face to you and holds still
  hold(p, dt, env) {
    const k = eyeScale(env.eye, p.hz), hx = env.eye[0] + (p.hx - env.eye[0]) / k, hy = env.eye[1] + (p.hy - env.eye[1]) / k
    const s = 70, d = 2 * Math.sqrt(s) * 0.86
    p.vx += ((hx - p.x) * s - p.vx * d) * dt; p.vy += ((hy - p.y) * s - p.vy * d) * dt; p.vz += ((p.hz - p.z) * s - p.vz * d) * dt
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
    p.size += (p.big - p.size) * Math.min(1, dt * 7)
    const a = Math.sin(this.time * 1.1) * 0.09, b = Math.cos(this.time * 0.9) * 0.1
    p.q = quatToward(p.q, quatFrame([Math.sin(a), -Math.cos(a), b], [b * 1.6, 0.1, 1]), 1 - Math.exp(-dt * 8))
    p.form[0] += (0.42 - p.form[0]) * dt * 4; p.form[1] += (0.12 - p.form[1]) * dt * 4; p.load *= 0.9
  }

  catch(p, x, y, big) {
    if (this.held) this.drop()
    this.held = p
    p.mode = 'held'; p.hx = x; p.hy = y; p.hz = 230; p.big = big; p.small = p.size; p.near = 1
  }

  drop() {
    const p = this.held
    if (!p) return
    this.release(p, this.rnd.range(-40, 10), -30)
    p.shrink = p.small
  }

  // ---- on the pond at the foot of the page
  touch(p, env) {
    p.mode = 'float'; p.y = this.pond.y; p.vy = 0; p.stay = this.rnd.range(9, 26); p.wy = p.wy * 0.2
    env.ring?.(p.x, p.z, 0.8)
  }
  drift(p, dt, env, wx) {
    const flat = quatFrame(rotate(p.q, [0, 1, 0]).map((v, i) => i === 1 ? 0 : v), [0, -1, 0])
    p.q = quatToward(p.q, flat, 1 - Math.exp(-dt * 5))
    p.vx += (wx * 0.35 - p.vx) * dt * 0.8; p.vz += (6 - p.vz) * dt * 0.5
    p.x += p.vx * dt; p.z += p.vz * dt; p.load *= 0.9
    spin(p.q, 0, p.wy * dt, 0)
    p.stay -= dt
    p.alpha = clamp(p.stay / 1.5, 0, 1)
    const w = (env.W / 2 + 60) * (env.eye[2] - p.z) / env.eye[2]
    if (p.stay < 0 || Math.abs(p.x - env.eye[0]) > w) this.launch(p, env)
  }

  // The petal under a finger, if any.
  pick(x, y, reach, eye) {
    let best = null, d = reach
    for (const p of this.list) {
      if (p.mode === 'held' || p.mode === 'float' || p.kind > 1) continue
      const k = eyeScale(eye, p.z), r = Math.hypot(eye[0] + (p.x - eye[0]) * k - x, eye[1] + (p.y - eye[1]) * k - y) - (p.near ? 8 : 0)
      if (r < d) { d = r; best = p }
    }
    return best
  }

  // Writes the visible petals, furthest first, into the pools that will draw them.
  write(far, mid, near, focus) {
    this.list.sort((a, b) => a.z - b.z)
    const n = [0, 0, 0], out = [far, mid, near]
    for (const p of this.list) {
      const i = p.near ? 2 : p.z < -focus ? 0 : 1, d = out[i], o = n[i]++ * 16
      if (p.shrink) { p.size += (p.shrink - p.size) * 0.05; if (Math.abs(p.size - p.shrink) < 0.5) p.shrink = 0 }
      const z = p.z, blur = 0.62 + Math.max(0, Math.abs(z) - 60) * (z > 0 ? 0.0125 : 0.0042)
      d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = p.size
      d[o + 4] = p.q[0]; d[o + 5] = p.q[1]; d[o + 6] = p.q[2]; d[o + 7] = p.q[3]
      d[o + 8] = p.form[0]; d[o + 9] = p.form[1] - clamp(p.load, -1.2, 1.2) * 0.35; d[o + 10] = p.form[2]; d[o + 11] = p.form[3]
      d[o + 12] = p.tone; d[o + 13] = p.kind; d[o + 14] = p.alpha * p.veil; d[o + 15] = p.mode === 'held' ? 0.62 : blur
    }
    return n
  }
}

const eyeScale = (eye, z) => eye[2] / (eye[2] - z)
const list_near = (list, p, l) => {
  let n = 0
  for (const o of list) if (o !== p && o.mode === 'rest') { if (Math.abs(o.x - p.x) < p.size * 0.75 && Math.abs(o.y - p.y) < p.size) return true; n++ }
  return n > (l.room ?? 9)
}
