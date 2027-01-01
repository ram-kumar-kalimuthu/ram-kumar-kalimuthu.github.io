// A thin layer over WebGL2: programs, vertex arrays, instancing and offscreen targets.
import * as S from './shaders.js'
import { petalGrid, blossomHeart } from './shapes.js'
import { cross, unit } from './util.js'

export const INSTANCE = [[4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 3]]     // 23 floats, matches tree.js
const SPARE = 7   // texture unit used while creating things, so live bindings stay put
const PETAL = [[0, 4], [1, 4], [2, 4], [3, 2]]
const HEART = [[0, 3], [1, 3], [2, 3]]
const WOOD = [[0, 3], [1, 3], [2, 3], [3, 2], [4, 4], [5, 2]]
export const FREE = [[4, 4], [5, 4], [6, 4], [7, 4]]                         // 16 floats, matches air.js

export class Paint {
  constructor(canvas, options) {
    const gl = this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, powerPreference: 'high-performance', ...options })
    if (!gl) throw new Error('no webgl2')
    this.canvas = canvas
    this.programs = {}
    this.quad = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]))
    this.quadVao = this.vao([[this.quad, [[0, 2]], 0]])
  }

  buffer(data, target = this.gl.ARRAY_BUFFER, usage = this.gl.STATIC_DRAW) {
    const gl = this.gl, b = gl.createBuffer()
    gl.bindVertexArray(null)   // binding an index buffer while a vertex array is bound would swap that array's indices
    gl.bindBuffer(target, b); gl.bufferData(target, data, usage)
    return b
  }

  vao(sources, index) {
    const gl = this.gl, vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    for (const [buffer, layout, divisor] of sources) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      const stride = layout.reduce((a, l) => a + l[1], 0) * 4
      let at = 0
      for (const [loc, size, skip = 0] of layout) {
        if (!skip) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, at); gl.vertexAttribDivisor(loc, divisor) }
        at += size * 4
      }
    }
    if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index)
    gl.bindVertexArray(null)
    return vao
  }

  // Starts building a program and does not wait for it. The browser can work on several at once.
  prepare(name, vert, frag) {
    if (this.programs[name]) return
    const gl = this.gl, p = gl.createProgram()
    const parts = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].map(([type, src]) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s)
      return s
    })
    gl.linkProgram(p)
    this.programs[name] = { p, parts }
  }
  // The finished program, waiting for it if need be.
  program(name, vert, frag) {
    this.prepare(name, vert, frag)
    const gl = this.gl, prog = this.programs[name], p = prog.p
    if (prog.at) return prog
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error([name, ...prog.parts.map(s => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].join(' '))
    prog.at = {}
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); prog.at[u.name.replace('[0]', '')] = [gl.getUniformLocation(p, u.name), u.type, u.size] }
    return prog
  }

  // Sets every uniform the program knows by name.
  use(prog, ...sets) {
    const gl = this.gl
    gl.useProgram(prog.p)
    for (const set of sets) for (const k in set) {
      const u = prog.at[k]; if (!u) continue
      const [loc, type] = u, v = set[k]
      if (type === gl.FLOAT) typeof v === 'number' ? gl.uniform1f(loc, v) : gl.uniform1fv(loc, v)
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v)
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v)
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, v)
      else gl.uniform1i(loc, v)
    }
  }

  texture(unit, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex) }

  target(w, h, { samples = 0, depth = false, mips = false } = {}) {
    const gl = this.gl, t = { w, h, tex: gl.createTexture(), fbo: gl.createFramebuffer(), mips }
    this.texture(SPARE, t.tex)
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
    t.draw = t.fbo; t.bits = []
    if (samples || depth) {
      const n = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES))
      t.draw = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.draw)
      const rb = (format, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); t.bits.push(r) }
      rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return t
  }
  finish(t) {
    const gl = this.gl
    if (t.draw !== t.fbo) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.draw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fbo)
      gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    }
    if (t.mips) { this.texture(SPARE, t.tex); gl.generateMipmap(gl.TEXTURE_2D) }
  }
  drop(t) {
    if (!t) return
    const gl = this.gl
    gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo)
    if (t.draw !== t.fbo) gl.deleteFramebuffer(t.draw)
    t.bits.forEach(r => gl.deleteRenderbuffer(r))
  }

  // The painted sheets. Each stays bound to its own unit for good.
  art({ petals, strokes, temari }) {
    const gl = this.gl
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    for (const [unit, image, inner, format, wrap] of [[8, petals, gl.R8, gl.RED, gl.CLAMP_TO_EDGE], [9, strokes, gl.RGB8, gl.RGB, gl.REPEAT], [12, temari, gl.RGB8, gl.RGB, gl.REPEAT]]) {
      if (!image) continue
      this.texture(unit, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, format, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap)
    }
  }

  // ---- shared geometry
  petalMesh(detail) {
    const key = 'mesh' + detail
    if (!this[key]) {
      const m = detail === 2 ? petalGrid(4, 5, true) : detail ? petalGrid(8, 11, true) : petalGrid(6, 7, false), gl = this.gl
      this[key] = { v: this.buffer(m.v), i: this.buffer(m.i, gl.ELEMENT_ARRAY_BUFFER), n: m.i.length }
    }
    return this[key]
  }
  heartMesh() {
    if (!this.heart) {
      const m = blossomHeart(), gl = this.gl
      this.heart = { v: this.buffer(m.v), i: this.buffer(m.i, gl.ELEMENT_ARRAY_BUFFER), n: m.i.length }
    }
    return this.heart
  }

  // Uploads a grown tree.
  tree(b) {
    const gl = this.gl, lo = this.petalMesh(0), heart = this.heartMesh()
    const petals = this.buffer(b.petals), hearts = this.buffer(b.hearts)
    const wood = this.buffer(b.wood), index = this.buffer(b.index, gl.ELEMENT_ARRAY_BUFFER)
    return {
      wood: this.vao([[wood, WOOD, 0]], index), woodCount: b.index.length,
      petals: this.vao([[lo.v, PETAL, 0], [petals, INSTANCE, 1]], lo.i), petalCount: b.petalCount, petalIndex: lo.n,
      hearts: this.vao([[heart.v, HEART, 0], [hearts, INSTANCE, 1]], heart.i), heartCount: b.heartCount, heartIndex: heart.n,
      buffers: [petals, hearts, wood, index]
    }
  }
  dropTree(t) {
    if (!t) return
    const gl = this.gl
    t.buffers.forEach(b => gl.deleteBuffer(b));[t.wood, t.petals, t.hearts].forEach(v => gl.deleteVertexArray(v))
    if (t.lamp) { gl.deleteTexture(t.lamp.tex); gl.deleteFramebuffer(t.lamp.fbo) }
  }

  // Draws a tree, or its depth as the sun sees it when `lamp` is set.
  drawTree(t, set, lamp = false, wood = true) {
    const gl = this.gl, tag = lamp ? 'Lamp' : '', defs = lamp ? '#define GROWS\n#define LAMPPASS\n' : '#define GROWS\n'
    const sets = [set, t.lamp ? t.lamp.set : { uShadeOn: 0 }, { uShade: 2, uPivot: [0, 0] }]
    if (!lamp) this.texture(2, t.lamp ? t.lamp.tex : this.noShade())
    if (t.woodCount && wood) {
      this.use(this.program('wood' + tag, S.woodVert(lamp ? '#define LAMPPASS\n' : ''), lamp ? S.nothing : S.woodFrag), ...sets)
      gl.bindVertexArray(t.wood); gl.drawElements(gl.TRIANGLES, t.woodCount, gl.UNSIGNED_INT, 0)
    }
    if (t.heartCount) {
      this.use(this.program('heart' + tag, S.heartVert(defs), lamp ? S.nothing : S.heartFrag(defs)), ...sets)
      gl.bindVertexArray(t.hearts); gl.drawElementsInstanced(gl.TRIANGLES, t.heartIndex, gl.UNSIGNED_SHORT, 0, t.heartCount)
    }
    this.use(this.program('petal' + tag, S.petalVert(defs), lamp ? S.nothing : S.petalFrag(defs)), ...sets)
    gl.bindVertexArray(t.petals); gl.drawElementsInstanced(gl.TRIANGLES, t.petalIndex, gl.UNSIGNED_SHORT, 0, t.petalCount)
  }

  // The shadow map: one picture of the tree's depth from the sun, redrawn only when it grows.
  lampFor(t, box, size, sun, set) {
    const gl = this.gl
    if (!t.lamp) {
      const tex = gl.createTexture(), fbo = gl.createFramebuffer()
      this.texture(SPARE, tex)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size)
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0)
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)
      t.lamp = { tex, fbo, size }
    }
    const x = unit(cross(sun, [0, 1, 0])), y = cross(x, sun)
    const c = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, 0], r = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2 + 20
    t.lamp.set = { uLampX: x, uLampY: y, uLamp: [...c, r], uShadeOn: 1 }
    this.texture(2, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.lamp.fbo); gl.viewport(0, 0, size, size)
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT)
    this.drawTree(t, set, true)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  // A pool of loose petals whose records change every frame.
  pool(max, detail = 1) {
    const gl = this.gl, m = this.petalMesh(detail), data = new Float32Array(max * 16)
    const b = this.buffer(data, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW)
    return { data, b, vao: this.vao([[m.v, PETAL, 0], [b, FREE, 1]], m.i), n: 0, index: m.n }
  }
  fill(pool, n) { const gl = this.gl; pool.n = n; if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, pool.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pool.data, 0, n * 16) }
  drawPool(pool, ...sets) {
    if (!pool.n) return
    const gl = this.gl
    this.use(this.program('petalSoft', S.petalVert(), S.petalFrag('#define SOFT\n')), ...sets, { uPivot: [0, 0.5] })
    gl.bindVertexArray(pool.vao); gl.drawElementsInstanced(gl.TRIANGLES, pool.index, gl.UNSIGNED_SHORT, 0, pool.n)
  }
  shadePool(pool, ...sets) {
    if (!pool.n) return
    const gl = this.gl
    pool.blobs ||= this.vao([[this.quad, [[0, 2]], 0], [pool.b, FREE, 1]])
    this.use(this.program('blob', S.blobVert, S.blobFrag), ...sets)
    gl.bindVertexArray(pool.blobs); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pool.n)
  }
  // Wood that is rebuilt every frame, such as a bending stalk.
  loose(name, wood, index, ...sets) {
    const gl = this.gl, k = 'loose-' + name
    if (!this[k]) {
      const v = this.buffer(new Float32Array(wood), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), i = this.buffer(new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER)
      this[k] = { v, vao: this.vao([[v, WOOD, 0]], i), n: index.length }
    } else { gl.bindBuffer(gl.ARRAY_BUFFER, this[k].v); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(wood)) }
    this.texture(2, this.noShade())
    this.use(this.program('wood', S.woodVert(), S.woodFrag), ...sets, { uShade: 2, uShadeOn: 0, uLamp: [0, 0, 0, 1] })
    gl.bindVertexArray(this[k].vao); gl.drawElements(gl.TRIANGLES, this[k].n, gl.UNSIGNED_SHORT, 0)
  }
  // Something of the right type has to be bound even when no shadow map is read.
  noShade() {
    const gl = this.gl
    if (!this.blank) {
      this.blank = gl.createTexture(); this.texture(SPARE, this.blank)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1)
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    }
    return this.blank
  }
  // Loose blossom hearts, for the flowers that are not part of a tree.
  drawHearts(pool, ...sets) {
    if (!pool.n) return
    const gl = this.gl, m = this.heartMesh()
    pool.hearts ||= this.vao([[m.v, HEART, 0], [pool.b, FREE, 1]], m.i)
    this.use(this.program('heartFree', S.heartVert(), S.heartFrag()), ...sets)
    gl.bindVertexArray(pool.hearts); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, pool.n)
  }
  card(tex, rect, z, tint, mode, ...sets) {
    const gl = this.gl
    this.texture(1, tex)
    this.use(this.program('card', S.cardVert, S.cardFrag), ...sets, { uTex: 1, uRect: rect, uZ: z, uTint: tint, uMode: mode })
    gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  full(prog, ...sets) {
    const gl = this.gl
    this.use(prog, ...sets); gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}
