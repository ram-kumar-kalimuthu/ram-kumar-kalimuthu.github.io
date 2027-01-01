// Turns a line of lettering into a relief: how high the glass stands at every pixel and which way
// its surface leans. The shader then bends light through it.

// Distance from every inside pixel to the edge (Felzenszwalb and Huttenlocher, one axis at a time).
function edt(inside, w, h) {
  const INF = 1e9, d = new Float32Array(w * h)
  for (let i = 0; i < d.length; i++) d[i] = inside[i] > 0.5 ? INF : 0
  const n = Math.max(w, h), f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1)
  const pass = (count, len, at) => {
    for (let c = 0; c < count; c++) {
      for (let q = 0; q < len; q++) f[q] = d[at(c, q)]
      let k = 0
      v[0] = 0; z[0] = -INF; z[1] = INF
      for (let q = 1; q < len; q++) {
        let s
        do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p) } while (s <= z[k] && --k > -1)
        k++; v[k] = q; z[k] = s; z[k + 1] = INF
      }
      k = 0
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[at(c, q)] = (q - p) * (q - p) + f[p] }
    }
  }
  pass(w, h, (c, q) => q * w + c)
  pass(h, w, (c, q) => c * w + q)
  return d.map(Math.sqrt)
}

function soften(a, w, h, r) {
  const b = new Float32Array(a.length), n = r * 2 + 1
  for (let turn = 0; turn < 2; turn++) {
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) b[y * w + x] = s / n } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / n } }
  }
  return a
}

// `ink` is the canvas's alpha, `bevel` the width of the rounded shoulder in the same pixels.
export function relief(ink, w, h, bevel) {
  const a = new Float32Array(w * h)
  for (let i = 0; i < a.length; i++) a[i] = ink[i * 4 + 3] / 255
  const d = edt(a, w, h), top = new Float32Array(w * h)
  for (let i = 0; i < d.length; i++) { const e = 1 - Math.min(1, d[i] / bevel); top[i] = Math.sqrt(Math.max(0, 1 - e * e)) * bevel }
  soften(top, w, h, Math.max(1, Math.round(bevel * 0.16)))
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, gx = (top[y * w + Math.min(w - 1, x + 1)] - top[y * w + Math.max(0, x - 1)]) / 2, gy = (top[Math.min(h - 1, y + 1) * w + x] - top[Math.max(0, y - 1) * w + x]) / 2
    const l = Math.hypot(gx, gy, 1)
    out[i * 4] = Math.min(255, (top[i] / bevel) * 255); out[i * 4 + 1] = 127.5 - (gx / l) * 127; out[i * 4 + 2] = 127.5 - (gy / l) * 127; out[i * 4 + 3] = a[i] * 255
  }
  return { data: out, w, h }
}
