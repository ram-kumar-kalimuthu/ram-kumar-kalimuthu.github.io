// Petals on the ground: they fall, settle on whatever is below them, get swept aside by the ball and
// tossed when the ground heaves. Each one is a real curled petal, painted like those on the tree.
// And the red thread the ball pays out behind it.
import * as THREE from 'three';
import { palette, painted, PAINT } from './paintwork.js';
import { random, clamp } from './kit.js';

// Half the width of a petal and of a leaf at t along its length, both one unit long: the tree's own shapes.
const petalWidth = (t) => (t < 0.72 ? 0.05 + 0.39 * Math.sin((Math.PI / 2) * (t / 0.72) ** 0.92) : 0.44 * Math.sqrt(1 - ((t - 0.72) / 0.37) ** 2));
const petalTip = (s) => 1 - 0.12 * Math.exp(-Math.abs(s) / 0.16) - 0.13 * Math.abs(s) ** 3;
const leafWidth = (t) => { const k = clamp((t - 0.6) / 0.4, 0, 1); return t < 0.13 ? 0.013 : 0.013 + 0.25 * Math.sin(Math.PI * ((t - 0.13) / 0.87) ** 0.78) ** 0.86 * (1 - 0.32 * k * k * (3 - 2 * k)); };

function petalGeometry(cols, rows) {
  const flat = [], leaf = [], pos = [], nor = [], ix = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const s = (i / cols) * 2 - 1, t = j / rows, x = s * petalWidth(t), y = t * petalTip(s);
    flat.push(x, y, 1 - Math.abs(s), Math.min(t, 1 - t));
    leaf.push(s * leafWidth(t), t);
    pos.push(x, 0.6 * x * x + 0.05 * (y - 0.5) ** 2, y - 0.5); nor.push(0, 1, 0);
    if (i < cols && j < rows) { const a = j * (cols + 1) + i, b = a + cols + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));      // what the shadow is cast by
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFlat', new THREE.Float32BufferAttribute(flat, 4));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 2));
  g.setIndex(ix);
  return g;
}

export const petalPaint = {
  uAtlas: { value: null },
  uPetal: { value: ['#a81f4e', '#e07c9c', '#f7c3d0', '#fff9f6'].map((c) => new THREE.Color(c)) },
  uLeaf: { value: ['#5a3a26', '#93903e', '#dcd795'].map((c) => new THREE.Color(c)) },
};

function petalMaterial() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, lights: true, side: THREE.DoubleSide,
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), palette, petalPaint, { uMist: { value: new THREE.Vector2(1e5, 2e5) } }),
    vertexShader: /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec4 aFlat;
attribute vec2 aLeaf;
attribute vec4 aLook;                   // which painted petal, petal or leaf, cup, bend
varying vec3 vN;
varying vec2 vXY, vRim;
varying vec4 vLook;
varying float vFar;
vec3 shape(vec2 p) {
  float x = p.x, y = p.y - .5;
  return vec3(x * (1. - .22 * aLook.z * aLook.z * x * x), aLook.z * x * x * mix(1., 2., aLook.y) + aLook.w * y * y + .03 * sin(x * 13. + aLook.x * 40.) * p.y * p.y, y);
}
void main() {
  vec2 p = mix(aFlat.xy, aLeaf, aLook.y);
  vec3 a = shape(p), b = shape(p + vec2(.02, 0.)), d = shape(p + vec2(0., .02));
  vec3 objectNormal = normalize(cross(d - a, b - a));
  #include <defaultnormal_vertex>
  vec3 transformed = a;
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vN = transformedNormal; vXY = p; vRim = aFlat.zw; vLook = aLook; vFar = -mvPosition.z;
}`,
    fragmentShader: /* glsl */`
layout(location = 0) out highp vec4 oColour;
layout(location = 1) out highp vec4 oForm;
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vN;
varying vec2 vXY, vRim;
varying vec4 vLook;
varying float vFar;
uniform sampler2D uAtlas;
uniform vec3 uPetal[4], uLeaf[3], uCool, uWarm;
uniform vec2 uMist;
void main() {
  vec3 n = normalize(vN);
  float under = 0.;
  if (!gl_FrontFacing) { n = -n; under = 1.; }
  float id = fract(vLook.x * 7.31), leaf = step(.5, vLook.y), pick = floor(id * 8.), flip = fract(id * 23.) < .5 ? -1. : 1.;
  vec2 cell = leaf > .5 ? vec2(mod(pick, 4.), 2.) : vec2(mod(pick, 4.), floor(pick / 4.));
  vec2 uv = (cell + clamp(vec2(vXY.x * flip + .5, (vXY.y + .03) / 1.06), .006, .994)) / vec2(4., 3.);
  float t = texture(uAtlas, uv).r, hair = t - textureLod(uAtlas, uv, 4.6).r;
  vec3 c;
  if (leaf < .5) {
    t = clamp(t - .07 * under + (fract(id * 61.) - .5) * .16 - .04, 0., 1.);
    c = t < .24 ? mix(uPetal[0], uPetal[1], t / .24) : t < .56 ? mix(uPetal[1], uPetal[2], (t - .24) / .32) : mix(uPetal[2], uPetal[3], (t - .56) / .44);
  } else {
    t += (fract(id * 61.) - .5) * .3;
    c = t < .5 ? mix(uLeaf[0], uLeaf[1], t * 2.) : mix(uLeaf[1], uLeaf[2], t * 2. - 1.);
  }
  float l = .5;
  #if NUM_DIR_LIGHTS > 0
    l = .5 + .5 * dot(n, directionalLights[0].direction);
  #endif
  l = l * mix(.5, 1., getShadowMask()) + hair * 1.3;
  vec3 col = mix(mix(c * uCool, c, smoothstep(.33, .56, l)), mix(c, uWarm, .5), smoothstep(.72, .93, l) * .75);
  float a = 1. - smoothstep(uMist.x, uMist.y, vFar);
  oColour = vec4(pow(clamp(col, 0., 1.), vec3(1. / 2.2)) * a, a);
  oForm = vec4(n.xy * .12 + .5, .37 + .3 * step(.5, id), .3 * a);
}`,
  });
}

const Y = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), ma = new THREE.Matrix4();

export class Scatter {
  // ground(x, z) is the height there; spot(random) picks somewhere to lie; top is how high they fall from.
  constructor(scene, { count, size = 0.55, seed = 9, ground, spot, top = 12, small = false, every = 0.5, wind = [-0.5, 0.15] }) {
    Object.assign(this, { ground, spot, top, every, wind, size });
    this.rnd = random(seed * 7919); this.time = 0; this.wait = 0; this.share = 0;
    const geo = petalGeometry(small ? 4 : 6, small ? 5 : 7);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    geo.setAttribute('aLook', this.look);
    this.mesh = new THREE.InstancedMesh(geo, petalMaterial(), count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.layers.set(PAINT);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.list = Array.from({ length: count }, (_, i) => {
      const p = { i, q: new THREE.Quaternion(), rest: new THREE.Quaternion(), rank: this.rnd(), age: this.rnd() * 20 };
      this.make(p);
      this.lay(p);
      return p;
    });
  }
  make(p) {
    const r = this.rnd, leaf = p.rank < this.share ? 1 : 0;
    p.kind = leaf; p.s = this.size * (0.8 + r() * 0.45) * (leaf ? 1.5 : 1); p.shrink = 0; p.grow = 1; p.v = new THREE.Vector3(); p.spin = new THREE.Vector3();
    this.look.setXYZW(p.i, r(), leaf, 0.25 + r() * 0.75, -0.25 + r() * 0.6);
    this.look.needsUpdate = true;
  }
  lay(p, x, z) {
    const at = x === undefined ? this.spot(this.rnd) : [x, z], r = this.rnd;
    p.x = at[0]; p.z = at[1]; p.y = p.h = this.ground(p.x, p.z); p.mode = 'lie'; p.vh = 0;
    qa.setFromAxisAngle(va.set(r() - 0.5, 0, r() - 0.5).normalize(), (r() - 0.5) * 0.5);
    p.rest.setFromAxisAngle(Y, r() * 6.283).premultiply(qa);
    if (x === undefined) p.q.copy(p.rest);
    p.v.set(0, 0, 0);
  }
  toss(p, vx, vy, vz) {
    const r = this.rnd;
    if (p.mode === 'lie') p.y += 0.06;
    p.mode = 'air'; p.v.set(vx, vy, vz);
    p.spin.set((r() - 0.5) * 9, (r() - 0.5) * 7, (r() - 0.5) * 9);
  }
  drop(p) {
    const at = this.spot(this.rnd);
    this.make(p);
    p.x = at[0] - this.wind[0] * 3; p.z = at[1] - this.wind[1] * 3; p.y = this.top * (0.9 + this.rnd() * 0.3); p.grow = 0;
    p.mode = 'air'; p.v.set(0, -1, 0); p.spin.set((this.rnd() - 0.5) * 3, (this.rnd() - 0.5) * 2, (this.rnd() - 0.5) * 3);
  }
  // Leaves among the petals, from none to all.
  mix(share) { if (share === this.share) return; this.share = share; for (const p of this.list) if ((p.rank < share ? 1 : 0) !== p.kind) { const { v, spin } = p; this.make(p); p.v = v; p.spin = spin; } }

  // ball: { x, z, r, vx, vz, y } or null
  step(dt, ball) {
    this.time += dt; this.wait -= dt;
    if (dt > 0 && this.wait <= 0) {
      this.wait = this.every * (0.6 + this.rnd() * 0.8);
      const p = this.list[Math.floor(this.rnd() * this.list.length)];
      if (p.mode === 'lie' && p.age > 9 && !p.shrink) p.shrink = 0.0001;
    }
    const sp = ball ? Math.hypot(ball.vx, ball.vz) : 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.shrink) { p.shrink += dt; if (p.shrink > 0.7) { this.drop(p); p.age = 0; } }
      p.grow = Math.min(1, p.grow + dt * 3);
      const h = this.ground(p.x, p.z);
      if (p.mode === 'lie') {
        p.y = h;
        if (dt > 0) {
          const v = (h - p.h) / dt;
          if (p.vh > 1.8 && v < p.vh * 0.6) this.toss(p, (this.rnd() - 0.5) * 2, Math.min(p.vh, 6) * 0.95 + 0.6, (this.rnd() - 0.5) * 2);
          p.vh = clamp(v, -9, 9);
          if (ball && sp > 0.7) {
            const dx = p.x - ball.x, dz = p.z - ball.z, d = Math.hypot(dx, dz);
            if (d < ball.r + 0.4) this.toss(p, (dx / (d || 1)) * (0.8 + sp * 0.32) + ball.vx * 0.2, 1.6 + this.rnd() * 1.6 + sp * 0.16, (dz / (d || 1)) * (0.8 + sp * 0.32) + ball.vz * 0.2);
          }
        }
        p.q.slerp(p.rest, 1 - Math.exp(-dt * 8));
      } else {
        const t = this.time + p.i, sway = Math.sin(t * 2.3) * 1.1;
        p.v.y += (-9.8 - 5.6 * p.v.y) * dt;
        p.v.x += (this.wind[0] + sway - p.v.x) * 1.7 * dt; p.v.z += (this.wind[1] + Math.cos(t * 1.9) * 0.7 - p.v.z) * 1.7 * dt;
        p.x += p.v.x * dt; p.y += p.v.y * dt; p.z += p.v.z * dt;
        va.copy(p.spin); const w = va.length();
        if (w > 1e-3) p.q.premultiply(qa.setFromAxisAngle(va.multiplyScalar(1 / w), w * dt)).normalize();
        p.spin.multiplyScalar(Math.exp(-0.5 * dt));
        if (p.v.y < 0 && p.y <= h + 0.03) { p.age = 0; this.lay(p, p.x, p.z); }
      }
      p.h = h;
      const s = p.s * (p.shrink ? Math.max(0, 1 - p.shrink / 0.7) : p.grow);
      ma.compose(va.set(p.x, p.y + 0.035 + (p.i % 7) * 0.004, p.z), p.q, vb.set(s, s, s));
      this.mesh.setMatrixAt(p.i, ma);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// A red silk thread lying along a path. `path` holds x, y, z of each point, newest last.
export class Thread {
  constructor(scene, { points = 160, radius = 0.05, colour = '#c4141a' } = {}) {
    this.n = points; this.r = radius; this.sides = 5;
    const g = new THREE.BufferGeometry(), S = this.sides, ix = [];
    for (let i = 0; i < points - 1; i++) for (let k = 0; k < S; k++) { const a = i * S + k, b = i * S + ((k + 1) % S); ix.push(a, b, a + S, a + S, b, b + S); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * S * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(points * S * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, painted({ colour, kind: 'round', stroke: 0.25, wash: 0.6, line: 0.35, dark: 0.7 }));
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.mesh.layers.set(PAINT);
    scene.add(this.mesh);
  }
  lay(path, count) {
    const { position: P, normal: N } = this.mesh.geometry.attributes, S = this.sides, t = va, u = vb, w = new THREE.Vector3();
    const used = Math.min(count, this.n);
    this.mesh.visible = used > 2;
    this.mesh.geometry.setDrawRange(0, Math.max(0, used - 1) * S * 6);
    for (let i = 0; i < used; i++) {
      const o = i * 3, a = Math.max(0, i - 1) * 3, b = Math.min(used - 1, i + 1) * 3;
      t.set(path[b] - path[a], path[b + 1] - path[a + 1], path[b + 2] - path[a + 2]);
      if (t.lengthSq() < 1e-9) t.set(1, 0, 0);
      t.normalize();
      u.set(0, 1, 0).addScaledVector(t, -t.y); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize();
      w.crossVectors(t, u);
      const r = this.r * Math.min(1, i / 26);
      for (let k = 0; k < S; k++) {
        const an = (k / S) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), x = u.x * c + w.x * s, y = u.y * c + w.y * s, z = u.z * c + w.z * s, j = i * S + k;
        N.setXYZ(j, x, y, z); P.setXYZ(j, path[o] + x * r, path[o + 1] + y * r, path[o + 2] + z * r);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
}
