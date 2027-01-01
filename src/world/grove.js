// Small cherry trees for the scenes: a bent trunk with a crown of real five-petalled blossoms,
// each petal painted like the ones on the big tree. They are only in the painting.
import * as THREE from 'three';
import { painted, palette, PAINT } from './paintwork.js';
import { petalPaint } from './scatter.js';
import { random } from './kit.js';

// One blossom: five petals round a dark heart, facing +y, one unit across.
function blossomGeometry() {
  const pos = [], nor = [], xy = [], ix = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), base = pos.length / 3;
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= 2; i++) {
      const t = [0.02, 0.42, 0.78, 0.97][j], w = [0.05, 0.31, 0.42, 0.26][j], u = i - 1, x = u * w * 0.62, y = t * 0.55, lift = 0.1 * t + 0.1 * u * u * t;
      pos.push(c * y - s * x, lift, s * y + c * x); nor.push(c * -0.35, 0.93, s * -0.35); xy.push(u * w, t);
      if (i < 2 && j < 3) { const p = base + j * 3 + i; ix.push(p, p + 1, p + 3, p + 3, p + 1, p + 4); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aXY', new THREE.Float32BufferAttribute(xy, 2));
  g.setIndex(ix);
  return g;
}

const crown = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, lights: true, side: THREE.DoubleSide,
  uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), palette, petalPaint),
  vertexShader: /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec2 aXY;
attribute vec2 aMood;                    // which painted petals, how deep inside the crown
varying vec3 vN;
varying vec2 vXY;
varying vec2 vMood;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vN = transformedNormal; vXY = aXY; vMood = aMood;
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
varying vec2 vXY, vMood;
uniform sampler2D uAtlas;
uniform vec3 uPetal[4], uLeaf[3], uCool, uWarm, uDeep;
uniform float uLeafy;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float leaf = step(vMood.x, uLeafy), pick = floor(vMood.x * 8.);
  vec2 uv = (vec2(mod(pick, 4.), leaf > .5 ? 2. : floor(pick / 4.)) + clamp(vec2(vXY.x + .5, (vXY.y + .03) / 1.06), .006, .994)) / vec2(4., 3.);
  float t = clamp(texture(uAtlas, uv).r + (fract(vMood.x * 61.) - .5) * .2, 0., 1.);
  vec3 c = leaf > .5 ? (t < .5 ? mix(uLeaf[0], uLeaf[1], t * 2.) : mix(uLeaf[1], uLeaf[2], t * 2. - 1.))
    : t < .24 ? mix(uPetal[0], uPetal[1], t / .24) : t < .56 ? mix(uPetal[1], uPetal[2], (t - .24) / .32) : mix(uPetal[2], uPetal[3], (t - .56) / .44);
  float l = .5;
  #if NUM_DIR_LIGHTS > 0
    l = .5 + .5 * dot(n, directionalLights[0].direction);
  #endif
  l = l * mix(.62, 1., getShadowMask()) - vMood.y * .2;
  vec3 low = c * mix(uCool, vec3(1.), .25), col = mix(mix(low * mix(uCool, uDeep, .12), low, smoothstep(.1, .3, l)), c, smoothstep(.33, .56, l));
  col = mix(col, mix(c, uWarm, .4), smoothstep(.74, .95, l) * .7);
  oColour = vec4(pow(clamp(col, 0., 1.), vec3(1. / 2.2)), 1.);
  oForm = vec4(n.xy * .1 + .5, .2 + .6 * vMood.x, .13);
}`,
});

petalPaint.uLeafy = { value: 0 };
let flower = null, petals = null, bark = null, puff = null, cloud = null;
export const cloudPaint = () => cloud;

// Plants a tree. `spread` is how wide its crown is, `n` how many blossoms it carries.
export function cherry(at, { height = 2.4, spread = 1.5, n = 120, seed = 1, lean = 0.3 } = {}) {
  const r = random(seed * 997 + 3), group = new THREE.Group(), up = new THREE.Vector3(0, 1, 0);
  flower ||= blossomGeometry(); petals ||= crown();
  bark ||= painted({ colour: '#6b4a48', kind: 'round', size: 0.5, stroke: 0.9, wash: 1.4, line: 0.7, bleach: 0.4 });
  const limb = (pts, r0, r1) => {
    const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, 10, 1, 7, false), P = g.attributes.position, c = new THREE.Vector3();
    for (let i = 0; i <= 10; i++) { curve.getPointAt(i / 10, c); const k = r0 + (r1 - r0) * (i / 10); for (let j = 0; j <= 7; j++) { const o = i * 8 + j; P.setXYZ(o, c.x + (P.getX(o) - c.x) * k, c.y + (P.getY(o) - c.y) * k, c.z + (P.getZ(o) - c.z) * k); } }
    const m = new THREE.Mesh(g, bark); m.castShadow = true; group.add(m);
    return curve;
  };
  const side = r() < 0.5 ? -1 : 1, H = height;
  const fork = new THREE.Vector3(lean * side * 0.8, H * 0.5, (r() - 0.5) * 0.3);
  limb([new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(lean * side * 0.15, H * 0.22, 0), fork], 0.15 * H / 2.4, 0.09 * H / 2.4);
  const clumps = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + r() * 0.7, d = spread * (0.45 + r() * 0.35), tip = new THREE.Vector3(fork.x + Math.cos(a) * d, H * (0.74 + r() * 0.24), fork.z + Math.sin(a) * d * 0.8);
    limb([fork, fork.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, H * 0.1, 0)), tip], 0.07 * H / 2.4, 0.022);
    clumps.push({ c: tip, r: spread * (0.4 + r() * 0.16) });
  }
  clumps.push({ c: new THREE.Vector3(fork.x, H * 1.02, fork.z), r: spread * 0.56 });
  // A soft mass of pink behind the blossoms, so that no sky shows through the middle of the crown.
  puff ||= new THREE.IcosahedronGeometry(1, 2);
  cloud ||= painted({ colour: '#f3b7c8', kind: 'round', size: 0.9, stroke: 1.1, wash: 1.6, line: 0, lift: 0.08, dark: 0.7 });
  const mass = new THREE.InstancedMesh(puff, cloud, clumps.length), flat = new THREE.Matrix4();
  clumps.forEach((k, i) => mass.setMatrixAt(i, flat.makeScale(k.r * 0.74, k.r * 0.52, k.r * 0.74).setPosition(k.c)));
  mass.castShadow = true; mass.receiveShadow = true; mass.frustumCulled = false;
  group.add(mass);
  const mesh = new THREE.InstancedMesh(flower.clone(), petals, n), mood = new Float32Array(n * 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), d = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = clumps[i % clumps.length], deep = r() < 0.3 ? r() : 0;
    d.set(r() * 2 - 1, r() * 1.7 - 0.7, r() * 2 - 1).normalize();
    p.copy(d).multiplyScalar(k.r * (1 - deep * 0.6)); p.y *= 0.72; p.add(k.c);
    q.setFromUnitVectors(up, d).multiply(q2.setFromAxisAngle(up, r() * 6.283));
    const s = (0.4 + r() * 0.16) * (spread / 1.5) ** 0.5 * (120 / n) ** 0.3;
    mesh.setMatrixAt(i, m4.compose(p, q, sc.set(s, s, s)));
    mood[i * 2] = r(); mood[i * 2 + 1] = Math.max(deep, d.y < -0.1 ? 0.7 : 0);
  }
  mesh.geometry.setAttribute('aMood', new THREE.InstancedBufferAttribute(mood, 2));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  group.add(mesh);
  group.position.copy(at);
  group.traverse((o) => o.layers.set(PAINT));
  return group;
}
