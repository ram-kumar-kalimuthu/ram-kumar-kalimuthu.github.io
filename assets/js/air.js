// Air and what drifts in it: a small fluid for the wind, and petals as thin plates that it carries.
import { clamp, mix } from './util.js'

// A coarse incompressible fluid over the visible part of the page. Pointer and scroll stir it.
export class Wind {
  constructor() { this.nx = 0; this.calm = true; this.busy = 0 }   // busy: the fastest air, in pixels a second

  resize(w, h) {
    const cell = this.cell = Math.max(26, Math.max(w, h) / 34)
    this.nx = Math.ceil(w / cell) + 3; this.ny = Math.ceil(h / cell) + 3
    const n = this.nx * this.ny
    for (const k of ['u', 'v', 'u0', 'v0', 'p', 'd']) this[k] = new Float32Array(n)
    this.calm = true
  }

  // Push the air at x, y (view pixels) with a velocity in pixels a second.
  stir(x, y, dx, dy, radius) {
    const { nx, ny, cell, u, v } = this, gx = x / cell + 1, gy = y / cell + 1, r = radius / cell, R = Math.ceil(r * 2)
    for (let j = Math.max(1, Math.floor(gy - R)); j <= Math.min(ny - 2, gy + R); j++) for (let i = Math.max(1, Math.floor(gx - R)); i <= Math.min(nx - 2, gx + R); i++) {
      const g = Math.exp(-((i - gx) ** 2 + (j - gy) ** 2) / (r * r)), k = j * nx + i
      u[k] += (dx - u[k]) * g * 0.8; v[k] += (dy - v[k]) * g * 0.8
    }
    this.calm = false; this.busy = Math.max(this.busy, Math.hypot(dx, dy))
  }

  // A ring of air pushed outwards, for a tap.
  puff(x, y, speed, radius) {
    const { nx, ny, cell, u, v } = this
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const dx = (i - 1) * cell - x, dy = (j - 1) * cell - y, d = Math.hypot(dx, dy) || 1, g = Math.exp(-((d / radius - 0.6) ** 2) * 4) * speed, k = j * nx + i
      u[k] += (dx / d) * g; v[k] += (dy / d) * g
    }
    this.calm = false; this.busy = Math.max(this.busy, speed)
  }

  step(dt) {
    if (this.calm || !this.nx) return
    const { nx, ny, u, v, u0, v0, p, d, cell } = this
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i
      d[k] = 0.5 * (u[k + 1] - u[k - 1] + v[k + nx] - v[k - nx]); p[k] *= 0.8
    }
    for (let n = 0; n < 14; n++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i
      p[k] = (p[k - 1] + p[k + 1] + p[k - nx] + p[k + nx] - d[k]) * 0.25
    }
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i
      u[k] -= 0.5 * (p[k + 1] - p[k - 1]); v[k] -= 0.5 * (p[k + nx] - p[k - nx])
    }
    const fade = Math.exp(-dt * 0.9), back = dt / cell
    let top = 0
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, x = clamp(i - u[k] * back, 0.5, nx - 1.51), y = clamp(j - v[k] * back, 0.5, ny - 1.51)
      const a = x | 0, b = y | 0, fx = x - a, fy = y - b, q = b * nx + a
      u0[k] = fade * mix(mix(u[q], u[q + 1], fx), mix(u[q + nx], u[q + nx + 1], fx), fy)
      v0[k] = fade * mix(mix(v[q], v[q + 1], fx), mix(v[q + nx], v[q + nx + 1], fx), fy)
      top = Math.max(top, Math.abs(u0[k]) + Math.abs(v0[k]))
    }
    this.u = u0; this.u0 = u; this.v = v0; this.v0 = v
    this.busy = top
    if (top < 1.5) { this.calm = true; this.busy = 0; this.u.fill(0); this.v.fill(0); p.fill(0) }
  }

  at(x, y, out) {
    if (this.calm) { out[0] = out[1] = 0; return out }
    const { nx, ny, cell, u, v } = this
    const gx = clamp(x / cell + 1, 0, nx - 1.01), gy = clamp(y / cell + 1, 0, ny - 1.01), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, k = b * nx + a
    out[0] = mix(mix(u[k], u[k + 1], fx), mix(u[k + nx], u[k + nx + 1], fx), fy)
    out[1] = mix(mix(v[k], v[k + 1], fx), mix(v[k + nx], v[k + nx + 1], fx), fy)
    return out
  }
}

// ---- petals

// How a petal of length L flies. A thin plate meets far more air face-on than edge-on, and the air
// presses ahead of its middle, so it tips, slides, stalls and swings back: that is the flutter.
export const FLIGHT = { fall: 1.5, pull: 5.5, slip: 0.1, lead: 0.3, inertia: 0.22, spinDrag: 0.35, spinLag: 0.28, twist: 0.012 }

const gust = [0, 0]

export function flyStep(p, dt, wx, wy, wz) {
  const F = FLIGHT, L = p.size, g = F.pull * L, kn = g / (F.fall * L) ** 2 * p.light, kt = kn * F.slip
  const [qx, qy, qz, qw] = p.q
  // The petal's normal is the third column of its rotation.
  const nx = 2 * (qx * qz + qw * qy), ny = 2 * (qy * qz - qw * qx), nz = 1 - 2 * (qx * qx + qy * qy)
  const ux = p.vx - wx, uy = p.vy - wy, uz = p.vz - wz
  const un = ux * nx + uy * ny + uz * nz, tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz
  const ut = Math.hypot(tx, ty, tz), speed = Math.hypot(un, ut)
  const fn = kn * speed, ft = kt * (ut + F.fall * L * 0.35)
  // Drag is solved implicitly so a hard gust cannot blow the step up.
  const dn = un * (1 - 1 / (1 + fn * dt)), dk = 1 - 1 / (1 + ft * dt)
  p.vx += -dn * nx - tx * dk; p.vy += g * dt - dn * ny - ty * dk; p.vz += -dn * nz - tz * dk
  // Pressure sits ahead of the middle: torque = r × F along the direction of travel.
  const a = (-F.lead * kn * un) / (F.inertia * L)
  let ax = a * (ty * nz - tz * ny), ay = a * (tz * nx - tx * nz), az = a * (tx * ny - ty * nx)
  const w = Math.hypot(p.wx, p.wy, p.wz), drag = F.spinDrag * w + F.spinLag * (0.4 + speed / (F.fall * L))
  const tw = (p.twist * F.twist * kn * un * Math.abs(un)) / F.inertia
  ax += tw * nx; ay += tw * ny; az += tw * nz
  // A cupped petal rights itself, hollow side up.
  const right = p.cup * 1.6 * speed / L
  ax += right * -nz; az += right * nx
  const k = 1 / (1 + drag * dt)
  p.wx = (p.wx + ax * dt) * k; p.wy = (p.wy + ay * dt) * k; p.wz = (p.wz + az * dt) * k
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
  spin(p.q, p.wx * dt, p.wy * dt, p.wz * dt)
  p.load += ((un * Math.abs(un)) / (F.fall * L) ** 2 - p.load) * Math.min(1, dt * 14)
}

export function spin(q, x, y, z) {
  const [a, b, c, d] = q
  q[0] = a + 0.5 * (x * d + y * c - z * b); q[1] = b + 0.5 * (y * d + z * a - x * c)
  q[2] = c + 0.5 * (z * d + x * b - y * a); q[3] = d - 0.5 * (x * a + y * b + z * c)
  const l = 1 / Math.hypot(q[0], q[1], q[2], q[3])
  q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l
}
