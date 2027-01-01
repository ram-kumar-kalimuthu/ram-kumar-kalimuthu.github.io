// Where the wood goes: the big branch over the opening, and the bough the chart hangs from.
import { Tree } from './tree.js'
import { columns } from './swarm.js'
import { clamp, mix, random } from './util.js'

// The branch comes in from the right and thins out towards the name, the way it would in an old print:
// the picture on one side, the writing on clear paper on the other. foot: where the first words start.
// quiet: boxes that nothing may cover.
export function heroTree(units, rnd, W, H, { ram, kumar, last, foot, quiet = [] }) {
  const tall = W < 760
  const size = tall ? clamp(W * 0.05, 17, 26) : clamp(Math.min(W * 0.0148, H * 0.0325), 16, 31)   // one petal
  const t = new Tree(units, rnd, size, quiet)
  const at = pts => pts.map(([x, y, z = 0]) => [x, y, z * size]), S = k => size * k
  if (tall) {
    // On a phone it fills the paper between the name and the first words, and a twig looks in beside the first line.
    const y0 = kumar.y + kumar.h, h = foot - y0, x = f => W * f, y = f => y0 + h * f, side = f => mix(ram.y, ram.y + ram.h, f)
    t.branch({ pts: at([[x(1.08), side(0.3), -3], [x(0.93), side(0.42), -3], [x(0.81), side(0.2), -2.8], [x(0.69), side(0.36), -2.6]]), r: [S(0.26), S(0.07)], w: [0.1, 0.8], from: 0.2, every: 2.4, reach: 2.6, lush: 0.95, pale: 0.4 })
    t.branch({
      pts: at([[x(1.12), y(0.66), -1.2], [x(0.99), y(0.53), -0.4], [x(0.86), y(0.46), 0], [x(0.74), y(0.5), 0.5], [x(0.61), y(0.36), 0.2], [x(0.47), y(0.385), -0.3], [x(0.34), y(0.27), 0], [x(0.2), y(0.31), 0.4], [x(0.1), y(0.25), 0.6]]),
      r: [S(0.74), S(0.08)], w: [0.02, 1], from: 0.36, every: 2.9, reach: 3.9, lush: 1.05, bare: 0.3
    })
    t.branch({ pts: at([[x(0.84), y(0.46), 0], [x(0.79), y(0.31), 0.6], [x(0.68), y(0.24), 1], [x(0.65), y(0.12), 1.2]]), r: [S(0.32), S(0.08)], w: [0.15, 0.9], from: 0.35, every: 2.4, reach: 3, lush: 1 })
    t.branch({ pts: at([[x(0.68), y(0.44), 0.4], [x(0.6), y(0.57), 1.1], [x(0.48), y(0.6), 1.5], [x(0.41), y(0.74), 1.9], [x(0.31), y(0.76), 2.1]]), r: [S(0.3), S(0.07)], w: [0.25, 1], from: 0.3, every: 2.4, reach: 3, rise: 0.7, lush: 1 })
    t.branch({ pts: at([[x(1), y(0.55), 0], [x(0.94), y(0.7), 0.8], [x(0.84), y(0.74), 1.4], [x(0.78), y(0.86), 1.7]]), r: [S(0.26), S(0.07)], w: [0.15, 0.9], from: 0.35, every: 2.3, reach: 2.6, rise: 0.8, lush: 0.95 })
  } else {
    const end = ram.x + ram.w, right = last.x + last.w, h = Math.min(H, (foot - size * 1.6) / 0.63), y = f => h * f, x = f => W * f      // its lowest twig stops above the first words
    // Farther off, behind the rest, one that comes in over the corner.
    t.branch({ pts: at([[x(1.06), y(-0.02), -4], [x(0.98), y(0.07), -4], [x(0.92), y(0.065), -4], [x(0.87), y(0.15), -3.6], [x(0.825), y(0.17), -3.4]]), r: [S(0.4), S(0.08)], w: [0.1, 0.8], from: 0.15, every: 2.6, reach: 3.6, lush: 0.95, pale: 0.75 })
    // The bough itself: wherever something forks off, it turns the other way.
    t.branch({
      pts: at([[x(1.06), y(0.56), -1.5], [x(0.97), y(0.455), -0.6], [x(0.885), y(0.4), 0], [x(0.8), y(0.425), 0.6], [x(0.72), y(0.37), 0.4], [x(0.655), y(0.27), 0], [x(0.575), y(0.285), -0.5], [x(0.5), y(0.2), -0.2], [mix(end, right, 0.72), y(0.215), 0.3], [mix(end, right, 0.42), y(0.165), 0.6], [mix(end, right, 0.2), y(0.18), 0.8]]),
      r: [S(0.84), S(0.08)], w: [0.02, 1], from: 0.42, every: 3.1, reach: 4.6, lush: 1, bare: 0.25
    })
    // Up and out of the picture.
    t.branch({ pts: at([[x(0.885), y(0.4), 0], [x(0.845), y(0.27), 0.5], [x(0.79), y(0.2), 0.9], [x(0.765), y(0.07), 1.1], [x(0.72), y(-0.03), 1], [x(0.705), y(-0.14), 1]]), r: [S(0.44), S(0.08)], w: [0.12, 0.9], from: 0.3, every: 2.8, reach: 4.2, lush: 1 })
    // Down over the clear paper beside the second line.
    t.branch({ pts: at([[x(0.735), y(0.385), 0.5], [x(0.685), y(0.45), 1.2], [x(0.63), y(0.44), 1.6], [x(0.575), y(0.525), 2], [x(0.53), y(0.525), 2.3]]), r: [S(0.36), S(0.08)], w: [0.25, 1], from: 0.28, every: 2.6, reach: 3.6, rise: 0.7, lush: 1 })
    // And one low on the right.
    t.branch({ pts: at([[x(0.955), y(0.45), 0], [x(0.92), y(0.545), 0.8], [x(0.875), y(0.56), 1.4], [x(0.85), y(0.63), 1.7]]), r: [S(0.28), S(0.07)], w: [0.15, 0.9], from: 0.35, every: 2.4, reach: 3, rise: 0.8, lush: 0.95 })
  }
  return t.settle()
}

// The bough across the top of the chart. It is the line for a perfect score. On a wide page its few late flowers
// stand up between the names, so that they hide no run. A phone has no room there, and gets two that hang.
export function bough(units, W, box, names = []) {
  const rnd = random(23), tall = W < 760, size = tall ? 18 : clamp(W * 0.015, 18, 28), y = box.y - size * 0.7
  const quiet = tall ? [{ x: -99, y: -1e6, w: W + 198, h: box.y - size * 1.7 + 1e6 }] : [...names, { x: -99, y: box.y + size * 0.75, w: W + 198, h: 1e6 }]
  const t = new Tree(units, rnd, size, quiet), n = tall ? 5 : 9, pts = []
  for (let i = 0; i <= n; i++) pts.push([mix(-size * 2, W + size * 2, i / n), y + (i % 2 ? -1 : 1) * size * rnd.range(0.06, 0.24) - (i === 0 ? size * 0.5 : 0), rnd.range(-0.2, 0.2) * size])
  const l = t.limb({ pts, r: [size * 0.46, size * 0.19], w: [0.02, 0.05], tip: false })
  const put = (x, up, lush) => { const k = l.at(clamp((x + size * 2) / (W + size * 4), 0.01, 0.99)); t.cluster(k, (k.along[0] > 0 ? 1 : -1) * (up ? -1 : 1), lush, 0) }
  if (tall) { const c = columns(box.w, 4); for (const i of [2, 5]) put(box.x + c[i].x - 2, false, 0.6) }
  else {
    const edges = [{ x: 0, w: 0 }, ...names, { x: W, w: 0 }]
    for (let i = 1; i < edges.length; i++) {
      const from = edges[i - 1].x + edges[i - 1].w, room = edges[i].x - from
      if (room < size * 3.6 || i === 3) continue                                    // one gap stays bare, or it would look like a pattern
      put(from + room * rnd.range(0.36, 0.64), true, rnd.range(0.45, 1))
      if (room > size * 7) put(from + room * rnd.pick([0.24, 0.8]), true, rnd.range(0.4, 0.7))
    }
  }
  for (const l of t.leaves) units.list[l.unit].rank = 0.15 + 0.8 * units.list[l.unit].rank
  return t.settle()
}
