// The meshes that get stamped out many times: one grid that can be a cherry petal or a cherry leaf,
// and the heart of a blossom (sepals and stamens).
import { clamp, random, add, sub, scale, cross, unit, perp, colour } from './util.js'

// Half the width of a petal and of a leaf at t along its length. Both are one unit long.
const petalWidth = t => t < 0.72
  ? 0.05 + 0.39 * Math.sin((Math.PI / 2) * Math.pow(t / 0.72, 0.92))
  : 0.44 * Math.sqrt(1 - ((t - 0.72) / 0.37) ** 2)
// The tip dips in a small notch between two lobes.
const petalTip = s => 1 - 0.12 * Math.exp(-Math.abs(s) / 0.16) - 0.13 * Math.abs(s) ** 3
const leafWidth = t => t < 0.13 ? 0.013 : 0.013 + 0.25 * Math.pow(Math.sin(Math.PI * Math.pow((t - 0.13) / 0.87, 0.78)), 0.86) * (1 - 0.32 * smoothTip(t))
const smoothTip = t => { const x = clamp((t - 0.6) / 0.4, 0, 1); return x * x * (3 - 2 * x) }

const petalPoint = (s, t) => [s * petalWidth(t), t * petalTip(s)]
const leafPoint = (s, t) => [s * leafWidth(t), t]

function outline(point, cols, rows) {
  const loop = []
  for (let i = 0; i <= cols; i++) loop.push([0, i])
  for (let j = 1; j <= rows; j++) loop.push([j, cols])
  for (let i = cols - 1; i >= 0; i--) loop.push([rows, i])
  for (let j = rows - 1; j >= 1; j--) loop.push([j, 0])
  const at = ([j, i]) => point((i / cols) * 2 - 1, j / rows)
  return { loop, pts: loop.map(at) }
}

function normals2d(pts) {
  const n = pts.length
  return pts.map((p, i) => {
    let ax = 0, ay = 0
    for (const [a, b] of [[pts[(i + n - 1) % n], p], [p, pts[(i + 1) % n]]]) {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy)
      if (l > 1e-5) { ax += dy / l; ay -= dx / l }
    }
    const l = Math.hypot(ax, ay) || 1
    return [ax / l, ay / l]
  })
}

function inset(p, pts) {
  let best = 9
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    const ex = b[0] - a[0], ey = b[1] - a[1], d = ex * ex + ey * ey
    const k = d ? clamp(((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / d, 0, 1) : 0
    best = Math.min(best, Math.hypot(p[0] - a[0] - ex * k, p[1] - a[1] - ey * k))
  }
  return best
}

// 14 floats a vertex: petal xy + outline normal, leaf xy + outline normal, s, t, rim, and the
// distance to the outline for both. `skirt` adds a ring that the shader pushes out to soften the edge.
export function petalGrid(cols, rows, skirt) {
  const P = outline(petalPoint, cols, rows), L = outline(leafPoint, cols, rows)
  const pn = normals2d(P.pts), ln = normals2d(L.pts)
  const v = [], ix = [], id = (j, i) => j * (cols + 1) + i
  const edge = new Map(P.loop.map((k, i) => [k.join(), i]))
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const s = (i / cols) * 2 - 1, t = j / rows, p = petalPoint(s, t), l = leafPoint(s, t)
    const e = edge.get([j, i].join())
    const a = e === undefined ? [0, 0] : pn[e], b = e === undefined ? [0, 0] : ln[e]
    v.push(...p, ...a, ...l, ...b, s, t, 0, e === undefined ? inset(p, P.pts) : 0, e === undefined ? inset(l, L.pts) : 0, 0)
    if (i < cols && j < rows) ix.push(id(j, i), id(j, i + 1), id(j + 1, i), id(j + 1, i), id(j, i + 1), id(j + 1, i + 1))
  }
  if (skirt) {
    const start = (rows + 1) * (cols + 1), n = P.loop.length
    P.loop.forEach(([j, i], k) => {
      v.push(...P.pts[k], ...pn[k], ...L.pts[k], ...ln[k], (i / cols) * 2 - 1, j / rows, 1, 0, 0, 0)
      const a = id(j, i), b = id(...P.loop[(k + 1) % n]), c = start + k, d = start + ((k + 1) % n)
      ix.push(a, c, b, b, c, d)
    })
  }
  return { v: new Float32Array(v), i: new Uint16Array(ix), stride: 14 }
}

// Sepals and stamens of one blossom, facing +z, one unit to a petal's length.
// 9 floats a vertex: position, normal, colour (linear).
export function blossomHeart(seed = 5) {
  const rnd = random(seed), v = [], ix = []
  const vert = (p, n, c) => v.push(...p, ...n, ...c) / 9 - 1
  const wine = colour('#8a2a3c'), wineLight = colour('#b4505f'), thread = colour('#fff1ee'), threadBase = colour('#d9668a'), pollen = colour('#f0b43c'), pollenDark = colour('#a8641c')

  // A short cup behind the petals.
  const rings = 7
  const cup = [[0.02, -0.3], [0.055, -0.24], [0.075, -0.12], [0.1, -0.03], [0.085, 0.03]]
  const base = v.length / 9
  cup.forEach(([r, z]) => {
    for (let k = 0; k < rings; k++) {
      const a = (k / rings) * Math.PI * 2, n = [Math.cos(a), Math.sin(a), 0.15]
      vert([r * n[0], r * n[1], z], unit(n), z > 0 ? threadBase : wine)
    }
  })
  for (let j = 0; j < cup.length - 1; j++) for (let k = 0; k < rings; k++) {
    const a = base + j * rings + k, b = base + j * rings + ((k + 1) % rings)
    ix.push(a, b, a + rings, a + rings, b, b + rings)
  }
  // Five sepals show in the gaps between the petals.
  for (let k = 0; k < 5; k++) {
    const a = ((k + 0.5) / 5) * Math.PI * 2, d = [Math.cos(a), Math.sin(a), 0], x = [-d[1], d[0], 0]
    const p = (r, w, z) => add(add(scale(d, r), x, w), [0, 0, 1], z)
    const up = unit(add([0, 0, 1], d, 0.3))
    const i0 = vert(p(0.07, -0.075, -0.05), up, wine), i1 = vert(p(0.07, 0.075, -0.05), up, wine)
    const i2 = vert(p(0.27, -0.055, -0.07), up, wineLight), i3 = vert(p(0.27, 0.055, -0.07), up, wineLight)
    const i4 = vert(p(0.46, 0, -0.14), up, wine)
    ix.push(i0, i1, i2, i2, i1, i3, i2, i3, i4)
  }
  // Stamens: a thread and a grain of pollen each.
  const n = 16
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996 + rnd.range(-0.2, 0.2), tilt = 0.2 + 0.72 * Math.sqrt((k + 0.5) / n) + rnd.range(-0.08, 0.08)
    const d = [Math.cos(a) * Math.sin(tilt), Math.sin(a) * Math.sin(tilt), Math.cos(tilt)]
    const l = rnd.range(0.33, 0.5), foot = scale([d[0], d[1], 0.3], 0.05), tip = add(scale(d, l), [0, 0, 1], 0.05)
    const side = perp(d), other = cross(d, side)
    const ring = (c, r, col) => [0, 1, 2].map(q => {
      const w = (q / 3) * Math.PI * 2, o = add(scale(side, Math.cos(w)), other, Math.sin(w))
      return vert(add(c, o, r), o, col)
    })
    const A = ring(foot, 0.014, threadBase), B = ring(tip, 0.0105, thread)
    for (let q = 0; q < 3; q++) { const w = (q + 1) % 3; ix.push(A[q], A[w], B[q], B[q], A[w], B[w]) }
    const g = rnd.range(0.036, 0.05), c = tip
    const e = [add(c, side, g), add(c, other, g), add(c, side, -g), add(c, other, -g)].map(p => vert(p, unit(sub(p, c)), pollen))
    const top = vert(add(c, d, g * 0.8), d, pollen), bot = vert(add(c, d, -g * 0.8), scale(d, -1), pollenDark)
    for (let q = 0; q < 4; q++) { const w = (q + 1) % 4; ix.push(e[q], e[w], top, e[w], e[q], bot) }
  }
  return { v: new Float32Array(v), i: new Uint16Array(ix), stride: 9 }
}
