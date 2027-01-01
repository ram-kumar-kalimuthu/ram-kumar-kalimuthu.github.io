// One scene, two looks. "Clay" is plain white 3D, the way a scene arrives. "Paint" gives every material a
// painted twin and draws the same meshes, at the same moment of the same simulation, as a
// watercolour: light in flat planes, brush strokes stuck to each form, and an outline drawn
// afterwards with a pointed brush that never quite agrees with the colour.
import * as THREE from 'three';

// Meshes that belong to one look only live on these camera layers. Layer 0 is in both.
export const CLAY = 1, PAINT = 2;

const plain = (hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

// The palette every painted material reads. The page sets it whenever the season turns.
export const palette = {
  uStrokes: { value: null },
  uCool: { value: plain('#d6c3d9') },        // what paint is mixed with in the shade
  uWarm: { value: plain('#fffdf8') },        // and in the sun
  uDeep: { value: plain('#8f7aa6') },        // the darkest shade
  uGlow: { value: plain('#f6b9c9') },        // light thrown back up by the petals on the ground
  uLow: { value: plain('#f19ab4') },         // the ground from the lowest terrace to the highest
  uMid: { value: plain('#fbe6e8') },
  uHigh: { value: plain('#e4eef5') },
};

const VERT = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vN, vL, vLN, vTint;
varying vec4 vFace;                     // the block's own face: across, down from the top, height, seed
varying float vFar;
uniform vec3 uSize;
#ifdef BLOCK
  attribute vec4 aHem;                  // how high the neighbours stand: right, left, near, far
  varying float vWall;
#endif
#ifdef TONED
  attribute vec4 aTone;                 // how high this block stands in the whole field, its level, how hemmed in it is, how close the ball is
  varying vec4 vTone;
#endif
#ifdef USE_MAP
  varying vec2 vMap;
  uniform mat3 uMapAt;
#endif
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #ifdef BLOCK
    // Painted blocks touch, and the gap between them is bare paper. A wall is only there as far as
    // the neighbour's top, and not at all where the neighbour stands as high.
    float tall = max(instanceMatrix[1].y, .01), next = objectNormal.x > .5 ? aHem.x : objectNormal.x < -.5 ? aHem.y : objectNormal.z > .5 ? aHem.z : aHem.w;
    vWall = max(tall - next, 0.);
    if (abs(objectNormal.y) > .5) transformed.xz *= 1.0405;
    else if (vWall < .004) transformed = vec3(0.);
    else { transformed.xz *= 1.0363; transformed.y = (tall - (1. - position.y) * (vWall + .02)) / tall; }
  #endif
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vN = transformedNormal;
  vLN = objectNormal;
  vL = position * uSize;
  vFace = vec4(0.);
  #ifdef USE_INSTANCING
    vec3 at = instanceMatrix[3].xyz, big = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vFace.w = fract(sin(dot(at.xz, vec2(12.9898, 78.233))) * 43758.5453);
    vL *= big;
    #ifdef BLOCK
      vec2 across = abs(objectNormal.y) > .5 ? position.xz : vec2(abs(objectNormal.z) > .5 ? position.x : position.z, 0.);
      vFace.xyz = vec3(across, (1. - position.y) * vWall);
    #endif
  #endif
  vTint = vec3(1.);
  #ifdef TONED
    vTone = aTone;
  #elif defined(USE_INSTANCING_COLOR)
    vTint = instanceColor;
  #endif
  #ifdef USE_MAP
    vMap = (uMapAt * vec3(uv, 1.)).xy;
  #endif
  vFar = -mvPosition.z;
}`;

const FRAG = /* glsl */`
layout(location = 0) out highp vec4 oColour;
layout(location = 1) out highp vec4 oForm;
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vN, vL, vLN, vTint;
varying vec4 vFace;
varying float vFar;
#ifdef BLOCK
  varying float vWall;
#endif
uniform sampler2D uStrokes;
uniform vec3 uColour, uCool, uWarm, uDeep, uGlow, uLow, uMid, uHigh;
uniform vec4 uBrush;                    // stroke size, how much stroke, how much wash, how deep a shadow falls
uniform vec3 uFoot;                     // where the base is, its height, how much darker the paint gets there
uniform vec2 uMist;                     // where the air starts to swallow things, and where it is done
uniform float uId, uLine, uAlpha, uLift, uBleach;
#ifdef TONED
  varying vec4 vTone;
#endif
#ifdef USE_MAP
  uniform sampler2D uMap;
  varying vec2 vMap;
#endif
vec3 show(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }

void main() {
  vec3 n = normalize(vN), k = abs(vLN);
  #ifdef DOUBLE_SIDED
    if (!gl_FrontFacing) n = -n;
  #endif
  // Strokes run across the top of a thing and down its sides.
  vec3 q = vL * uBrush.x + vFace.w * vec3(7.31, 3.17, 5.23);
  #ifdef ROUND
    vec3 w = pow(normalize(k), vec3(5.)); w /= w.x + w.y + w.z;
    vec2 s = texture(uStrokes, q.xz).rg * w.y + texture(uStrokes, q.yx).rg * w.z + texture(uStrokes, q.yz).rg * w.x;
  #else
    vec2 s = texture(uStrokes, k.y > max(k.x, k.z) ? q.xz : k.x > k.z ? q.yz : q.yx).rg;
  #endif
  s -= .5;

  vec3 c = uColour * vTint;
  #ifdef TONED
    float t = clamp(vTone.x + s.g * .16 + (vFace.w - .5) * .16, 0., 1.);
    c *= t < .5 ? mix(uLow, uMid, t * 2.) : mix(uMid, uHigh, t * 2. - 1.);
    c = mix(c, c * uGlow, vTone.w * .8);
  #endif
  #ifdef USE_MAP
    c *= texture(uMap, vMap).rgb;
  #endif

  // Light falls in flat planes, as a painter sees it, and the grain of the brush breaks the border
  // between one plane and the next.
  float sun = 1.;
  #if NUM_DIR_LIGHTS > 0
    sun = .5 + .5 * dot(n, directionalLights[0].direction);
  #endif
  float lit = smoothstep(.22, .78, getShadowMask() + s.r * .3);
  float hair = s.r * uBrush.y;
  #ifdef BLOCK
    if (k.y < .5) hair *= .55;
  #endif
  float l = sun * mix(uBrush.w, 1., lit) + hair + uLift;
  float foot = uFoot.y > 0. ? 1. - clamp((vL.y - uFoot.x) / uFoot.y, 0., 1.) : 0.;
  #ifdef BLOCK
    foot = k.y > .5 ? 0. : smoothstep(0., 1., vFace.z / max(vWall, .3));
    l -= vTone.z * (k.y > .5 ? .9 : .2);
  #endif
  vec3 low = c * mix(uCool, uGlow, foot * .7), deep = low * mix(uCool, uDeep, .75), high = mix(c, uWarm, .1 + .45 * dot(c, vec3(.3, .55, .15)));
  vec3 col = mix(mix(mix(deep, low, smoothstep(.1, .3, l)), c, smoothstep(.36, .56, l)), high, smoothstep(.74, .94, l) * uBleach);

  // Pigment is thicker in some places than in others, and runs down to the foot of a wall.
  float thick = 1. + s.g * uBrush.z + s.r * uBrush.z * .35 + foot * uFoot.z;
  #ifdef BLOCK
    // Every face is a wash of its own: a darker rim where it dried, and a sliver of bare paper beside it.
    vec2 e = .5 - abs(vFace.xy);
    float side = k.y > .5 ? min(e.x, e.y) : min(e.x, min(vFace.z, vWall - vFace.z) + .03), fine = fwidth(side) * 1.2;
    side += s.r * .05;
    thick += (k.y > .5 ? .55 : .15) * smoothstep(.17, .05, side) * smoothstep(.12, .02, fine);
    float bare = smoothstep(.055 + fine, .03 - fine * .2, side) * smoothstep(.09, .025, fine);
  #endif
  col = pow(max(col, vec3(.0001)), vec3(max(thick, .2)));
  #ifdef BLOCK
    col = mix(col, mix(vec3(1.), col, .25), bare * (k.y > .5 ? .9 : .55));
  #endif

  // Far away the brush runs dry and the paper shows through.
  float mist = smoothstep(uMist.x, uMist.y, vFar), a = uAlpha;
  a *= 1. - smoothstep(0., 1., mist * 1.35 + (s.r + s.g * .6) * .9 * mist * (1. - mist) * 2.);
  oColour = vec4(show(col) * a, a);
  float id = uId;
  #ifdef TONED
    id = fract(floor(vTone.y * 3.334 + .5) * .173 + uId);          // each terrace is a shape of its own, so its edge is drawn as a contour
  #endif
  oForm = vec4(n.xy * .5 + .5, id, uLine * a);
}`;

let nextId = 1;
const ids = () => ((nextId = (nextId * 37 + 11) % 251), (nextId + 2) / 255);

// kind: 'block' (instanced columns), 'round' (curved things), or nothing for boxes and flats.
export function painted(opts = {}) {
  const {
    colour = 0xffffff, map = null, kind = '', toned = false, size = 0.16, stroke = 0.42, wash = 0.9, dark = 0.42,
    foot = null, line = 0.8, alpha = 1, lift = 0, bleach = 0.75, mist = [1e5, 2e5], scale = [1, 1, 1], id = ids(), side = THREE.FrontSide,
  } = opts;
  const c = new THREE.Color(colour);
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, lights: true, side,
    transparent: alpha < 1,
    defines: { ...(kind === 'block' && { BLOCK: 1 }), ...(kind === 'round' && { ROUND: 1 }), ...(toned && { TONED: 1 }), ...(map && { USE_MAP: 1 }) },
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), palette, {
      uColour: { value: new THREE.Vector3(c.r, c.g, c.b) }, uMap: { value: map }, uMapAt: { value: new THREE.Matrix3() },
      uBrush: { value: new THREE.Vector4(size, stroke, wash, dark) }, uFoot: { value: new THREE.Vector3(...(foot || [0, 0, 0])) },
      uMist: { value: new THREE.Vector2(...mist) }, uSize: { value: new THREE.Vector3(...scale) },
      uId: { value: id }, uLine: { value: line }, uAlpha: { value: alpha }, uLift: { value: lift }, uBleach: { value: bleach },
    }),
  });
  if (alpha < 1) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.depthWrite = false; }
  return m;
}

// The ground under a scene: nothing but the shadows on it, laid on as one violet wash.
export function shadeWash({ strength = 0.5, colour = null } = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, lights: true, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), palette, { uStrong: { value: strength }, uTone: colour ? { value: plain(colour) } : palette.uDeep }),
    vertexShader: /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vP;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vP = (modelMatrix * vec4(position, 1.)).xyz;
}`,
    fragmentShader: /* glsl */`
layout(location = 0) out highp vec4 oColour;
layout(location = 1) out highp vec4 oForm;
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vP;
uniform sampler2D uStrokes;
uniform vec3 uTone;
uniform float uStrong;
void main() {
  float s = texture(uStrokes, vP.xz * .11).r - .5, g = texture(uStrokes, vP.xz * .047 + .3).g - .5, dark = 1. - getShadowMask();
  float a = smoothstep(.25, .7, dark + s * .35) * uStrong * (1. + g * .8 + s * .5);
  // A wash dries darkest along its edge.
  a *= 1. + .5 * smoothstep(.5, .1, abs(dark + s * .35 - .5));
  a = clamp(a, 0., 1.);
  oColour = vec4(pow(uTone, vec3(1. / 2.2)) * a, a);
  oForm = vec4(0.);
}`,
  });
}

// A loose pool of colour on the paper for a scene to stand in: pink in the middle, cooler outside.
export function puddle(reach, { strength = 0.5, seed = 0 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(reach[0] * 2, reach[1] * 2), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...palette, uStrong: { value: strength }, uSeed: { value: seed } },
    vertexShader: 'out vec2 vU; out vec3 vP; void main() { vU = uv * 2. - 1.; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: /* glsl */`
layout(location = 0) out highp vec4 oColour;
layout(location = 1) out highp vec4 oForm;
in vec2 vU; in vec3 vP;
uniform sampler2D uStrokes;
uniform vec3 uLow, uMid, uHigh;
uniform float uStrong, uSeed;
void main() {
  vec3 a = texture(uStrokes, vP.xz * .021 + uSeed).rgb - .5, b = texture(uStrokes, vP.zx * .052 + uSeed * 1.7).rgb - .5;
  float r = length(vU) * 1.3 + a.g * .5 + b.g * .08 + b.r * .03, body = smoothstep(1., .72, r), rim = smoothstep(.62, .9, r) * smoothstep(1.02, .93, r);
  vec3 c = mix(uLow, uHigh, smoothstep(-.3, .35, a.g * 1.1 + vU.x * .45 + b.g * .1));
  float A = clamp(body * (.55 + a.g * .5 + b.g * .16 + a.r * .16) + rim * .3, 0., 1.) * uStrong;
  oColour = vec4(pow(c, vec3(1. / 2.2)) * A, A); oForm = vec4(0.);
}` }));
  m.rotation.x = -Math.PI / 2; m.position.y = -0.02; m.renderOrder = -2;
  m.layers.set(PAINT);
  return m;
}

// Water running along x: long strokes that travel with it, lighter where it catches the sky.
export function stream(size, speed) {
  const time = { value: 0 };
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, lights: true,
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), palette, { uTime: time, uSize: { value: new THREE.Vector2(...size) }, uSpeed: { value: speed } }),
    vertexShader: /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
varying vec2 vU;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vU = uv - .5;
}`,
    fragmentShader: /* glsl */`
layout(location = 0) out highp vec4 oColour;
layout(location = 1) out highp vec4 oForm;
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec2 vU;
uniform sampler2D uStrokes;
uniform vec3 uHigh, uDeep, uGlow, uCool;
uniform vec2 uSize;
uniform float uTime, uSpeed;
void main() {
  vec2 p = vU * uSize;
  float run = uTime * uSpeed;
  vec2 q = vec2(p.x - run, p.y + .1 * sin(p.x * 1.3 - run * .6));
  float a = texture(uStrokes, q * vec2(.05, .19)).r - .5, b = texture(uStrokes, (q + vec2(run * .3, .4)) * vec2(.031, .13) + .4).r - .5, g = texture(uStrokes, q * .06).g - .5;
  float bank = abs(vU.y) * 2., lit = smoothstep(.2, .8, getShadowMask() + a * .3);
  vec3 c = mix(uHigh * vec3(.62, .82, .95), uHigh * vec3(.36, .6, .8), smoothstep(-.25, .3, g + bank * .35 + b * .6));
  c = mix(c, vec3(1.), smoothstep(.16, .3, a + b * .4) * .85);
  c = mix(c, c * mix(uCool, uDeep, .4), smoothstep(.78, 1., bank + a * .2) * .7);
  c *= mix(mix(uCool, uDeep, .35), vec3(1.), lit);
  oColour = vec4(pow(c, vec3(1. / 2.2)), 1.);
  oForm = vec4(.5, .5, .93, .5);
}`,
  });
  return { material: m, time };
}

// A sheet of paper printed in one ink. As `bleed` goes to 1 the real colours soak in from a corner.
export function printed({ ink, full, wet = 0 }) {
  const u = { uPrint: { value: ink }, uFull: { value: full }, uBleed: { value: wet }, uTint: { value: plain('#4a2036') }, uShadeBy: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...palette, ...u },
    vertexShader: 'out vec2 vU; out vec3 vN; void main() { vU = uv; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
layout(location = 0) out highp vec4 oColour;
layout(location = 1) out highp vec4 oForm;
in vec2 vU; in vec3 vN;
uniform sampler2D uPrint, uFull, uStrokes;
uniform vec3 uTint, uCool, uWarm;
uniform float uBleed, uShadeBy;
void main() {
  vec3 s = texture(uStrokes, vU * vec2(2.2, 1.4)).rgb - .5;
  float g = texture(uStrokes, vU * vec2(.9, .56) + .2).g - .5, ink = pow(texture(uPrint, vU, -.6).a, .62);
  vec3 paper = mix(vec3(1., .985, .96), vec3(.99, .92, .92), clamp(.35 + g, 0., 1.));
  vec3 one = mix(paper, uTint * (1. + s.r * .5), ink * (.94 + s.b * .25 + s.r * .16)), real = texture(uFull, vU).rgb;
  float front = uBleed * 2.1 - .3 - (length((vU - vec2(.12, .1)) * vec2(1., .8)) + g * .55 + s.r * .1), soaked = smoothstep(-.02, .03, front);
  vec3 c = mix(one, real, soaked);
  c = mix(c, c * vec3(.72, .5, .62), exp(-front * front * 900.) * step(.001, uBleed) * step(uBleed, .999));
  c *= mix(vec3(1.), uCool, uShadeBy);
  oColour = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
  oForm = vec4(normalize(vN).xy * .5 + .5, .61, .3);
}`,
  });
  return m;
}

const FULL = /* glsl */`
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// The drawing: a pointed brush that goes round every shape. It swells, thins, and in places it is lost.
const PEN = /* glsl */`
in vec2 vUv;
layout(location = 0) out highp vec4 frag;
uniform sampler2D tForm, uStrokes;
uniform vec2 uStage, uPart, uDot;       // the stage in CSS pixels, how much of the targets it fills, and the size of one of their pixels
uniform float uPen;
vec4 S(vec2 p) { return texture(uStrokes, p); }
vec4 F(vec2 p) { return texture(tForm, clamp(p, vec2(.0005), vec2(.9995)) * uPart); }
// Is there an edge between the shapes on either side of here?
float drawn(vec2 at, vec2 o) {
  vec4 a = F(at - o), b = F(at + o), d = F(at + vec2(o.x, -o.y)), e = F(at + vec2(-o.x, o.y));
  float bend = length(a.xy - b.xy) + length(d.xy - e.xy), step_ = abs(a.z - b.z) + abs(d.z - e.z), heft = min(min(a.w, b.w), min(d.w, e.w));
  if (heft < .03) heft = max(max(a.w, b.w), max(d.w, e.w));
  return max(smoothstep(.3, .8, bend), smoothstep(.006, .02, step_)) * heft;
}
void main() {
  vec2 px = vUv * uStage;
  float slow = S(px / 1730. + .31).g - .5, drift = S(px / 1130. + .67).g - .5, grain = S(px / 512.).r - .5;
  float press = clamp(.5 + slow * 1.5 + drift * .9, 0., 1.);
  vec2 at = vUv + vec2(drift, slow) * 1.5 / uStage, o = max(vec2(mix(.28, 1.3, press) * uPen), uDot * .7) / uStage;
  // Looked at from three places inside the pixel, so that the line is smooth.
  vec2 k = uDot / uStage;
  float line = (drawn(at + vec2(.0, .65) * k, o) + drawn(at + vec2(.56, -.32) * k, o) + drawn(at + vec2(-.56, -.32) * k, o)) / 3.;
  frag = vec4(line * smoothstep(.08, .42, press + grain * .75) * (.45 + .55 * press));
}`;

const COMPOSE = /* glsl */`
in vec2 vUv;
layout(location = 0) out highp vec4 frag;
uniform sampler2D tPaint, tForm, tLine, tClay, uStrokes;
uniform vec2 uStage;                    // the stage, in CSS pixels
uniform vec4 uMargin;                   // how far the painting stops short of each side: left, right, top, bottom
uniform vec3 uInk;
uniform vec2 uPart;                     // how much of the targets this stage fills
uniform vec3 uReach;                    // where the wash starts, and how far it has to go, in thousands of pixels
uniform vec4 uGround;                   // the page's colour, and whether the painting is on a sheet of its own
uniform float uWet, uSeed, uPaper, uTop;
vec4 S(vec2 p) { return texture(uStrokes, p); }
vec4 P(vec2 p) { return texture(tPaint, clamp(p, vec2(.0005), vec2(.9995)) * uPart); }
vec4 F(vec2 p) { return texture(tForm, clamp(p, vec2(.0005), vec2(.9995)) * uPart); }

vec4 painting(vec2 px) {
  vec2 cell = px / uStage;
  vec3 grain = S(px / 512.).rgb - .5, slow = S(px / 1730. + .31).rgb - .5, drift = S(px / 1130. + .67).rgb - .5;
  vec2 wob = vec2(slow.g, drift.g);
  // Colour first. It is put down by hand, so it strays a little from the drawing.
  // A printed sheet is the exception: that is not the painter's work, so it stays put.
  float print = 1. - smoothstep(.002, .006, abs(F(cell).z - .61));
  vec2 at = cell + wob * mix(3.4, 0., print) / uStage;
  vec4 c = P(at);
  // Then the drawing on top.
  float line = texture(tLine, clamp(cell, vec2(.0005), vec2(.9995)) * uPart).r;
  // Pigment settles in the hollows of the paper, and along the outside edge of a wash.
  float inside = .25 * (P(at + vec2(5., 0.) / uStage).a + P(at - vec2(5., 0.) / uStage).a + P(at + vec2(0., 5.) / uStage).a + P(at - vec2(0., 5.) / uStage).a);
  vec3 rgb = c.a > .002 ? c.rgb / c.a : vec3(1.);
  float thick = 1. + (grain.b * uPaper + slow.g * .35) * (1. - print * .85) + .5 * clamp(c.a - inside, 0., 1.);
  rgb = pow(rgb, vec3(thick));
  float A = clamp(c.a * (1. + grain.b * uPaper * (1. - c.a) * 2.), 0., 1.);
  // The painting is not finished at its edges.
  vec4 room = vec4(px.x, uStage.x - px.x, uStage.y - px.y, px.y), m = max(uMargin, vec4(1.));
  vec4 near = smoothstep(vec4(0.), vec4(1.), room / m + (slow.g + grain.r * .5) * .8 * (1. - smoothstep(vec4(.6), vec4(1.5), room / m)));
  float done = 1.;
  for (int i = 0; i < 4; i++) if (uMargin[i] > 0.) done *= near[i];
  A *= done; line *= done;
  rgb *= A;
  float L = clamp(line * 1.25, 0., 1.) * .88;
  return vec4(rgb * (1. - L) + uInk * L, A + L * (1. - A));
}

void main() {
  vec2 px = vUv * uStage;
  float paint = 1.;
  vec4 wetEdge = vec4(0.);
  if (uWet < 1.) {
    // The first wash spreads from where the ball came down, with a ragged wet front.
    vec3 slow = S(px / 1510. + uSeed).rgb - .5, fine = S(px / 610. + uSeed).rgb - .5;
    float front = uWet * uReach.z - length((px - uReach.xy) * vec2(1., 1.2)) / 1000. + (slow.g * .34 + fine.r * .07) * smoothstep(0., .2, uWet);
    paint = smoothstep(-.012, .012, front);
    wetEdge.x = exp(-front * front * 900.) + .35 * smoothstep(.16, 0., front) * step(0., front);
  }
  vec4 out_ = paint > 0. ? painting(px) : vec4(0.);
  if (paint < 1.) {
    vec4 k = texture(tClay, clamp(vUv, vec2(.0005), vec2(.9995)) * uPart);
    vec3 clay = k.a > .002 ? pow(k.rgb / k.a, vec3(1. / 2.2)) : vec3(1.);
    // The clay stands on its own white, which fades out where the painting would.
    vec4 room = vec4(px.x, uStage.x - px.x, uStage.y - px.y, px.y);
    float edge = 1.;
    for (int i = 0; i < 4; i++) if (uMargin[i] > 0.) edge *= smoothstep(0., uMargin[i], room[i]);
    out_ = mix(vec4(clay * k.a + 1. - k.a, 1.) * edge, out_, paint);
  }
  if (wetEdge.x > 0.) out_.rgb = pow(max(out_.rgb / max(out_.a, .01), vec3(.001)), vec3(1. + wetEdge.x * .9)) * mix(vec3(1.), vec3(.985, .9, .94), min(wetEdge.x, 1.)) * out_.a;
  if (uGround.a > .5) {
    // On a phone the painting is a sheet of its own, with a torn edge, that slides over the words.
    out_ = vec4(out_.rgb + uGround.rgb * (1. - out_.a), 1.);
    float down = uStage.y - px.y, tear = uTop * (.42 + .5 * (S(vec2(px.x / 620., .37)).g - .5) + .22 * (S(vec2(px.x / 140., .61)).r - .5));
    float on = smoothstep(-.8, .8, down - tear);
    out_ = mix(vec4(vec3(.24, .1, .18), 1.) * .22 * smoothstep(-uTop * .42, 0., down - tear) * step(down, tear + 1.), out_, on);
    out_.rgb *= 1. - .1 * on * smoothstep(3.5, 0., down - tear);
  }
  frag = out_;
}`;

// Draws a scene in clay, in paint, or part-way, while the first wash spreads over it.
export class Painter {
  constructor(renderer, small) {
    this.renderer = renderer;
    this.small = small;
    const flat = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.paint = new THREE.WebGLRenderTarget(4, 4, { ...flat, count: 2, samples: 4 });
    this.clay = new THREE.WebGLRenderTarget(4, 4, { ...flat, samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.lines = new THREE.WebGLRenderTarget(4, 4, { ...flat, format: THREE.RedFormat, depthBuffer: false });
    this.pen = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: PEN, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: {
        tForm: { value: this.paint.textures[1] }, uStrokes: palette.uStrokes, uStage: { value: new THREE.Vector2(1, 1) }, uPart: { value: new THREE.Vector2(1, 1) },
        uDot: { value: new THREE.Vector2(1, 1) }, uPen: { value: 0.8 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: COMPOSE, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: {
        tPaint: { value: this.paint.textures[0] }, tForm: { value: this.paint.textures[1] }, tLine: { value: this.lines.texture }, tClay: { value: this.clay.texture }, uStrokes: palette.uStrokes,
        uStage: { value: new THREE.Vector2(1, 1) }, uMargin: { value: new THREE.Vector4() }, uInk: { value: new THREE.Vector3(0.27, 0.06, 0.15) },
        uWet: { value: 1 }, uSeed: { value: 0 }, uPaper: { value: 0.55 },
        uPart: { value: new THREE.Vector2(1, 1) }, uReach: { value: new THREE.Vector3(0, 0, 1) }, uGround: { value: new THREE.Vector4(1, 1, 1, 0) }, uTop: { value: 46 },
      },
    }));
    this.quad.frustumCulled = false;
    this.stage = new THREE.Scene();
    this.stage.add(this.quad);
    this.eye = new THREE.Camera();
    this.skins = new WeakMap();
  }

  dress(scene, look) {
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (look === 'paint') {
        const one = (m) => m.userData.paint || m;
        if (o.userData.away) { o.userData.hid = o.visible; o.visible = false; }
        o.userData.clay = o.material;
        o.material = o.userData.paint || (Array.isArray(o.material) ? o.material.map(one) : one(o.material));
      } else {
        if (o.userData.clay) { o.material = o.userData.clay; o.userData.clay = null; }
        if (o.userData.away && o.userData.hid !== undefined) { o.visible = o.userData.hid; o.userData.hid = undefined; }
      }
    });
  }

  // Room for the largest stage. Smaller ones use a corner of it, so nothing is reallocated while scrolling.
  fit(w, h, pr) {
    this.pr = pr;
    this.w = Math.max(1, Math.round(w * pr)); this.h = Math.max(1, Math.round(h * pr));
  }
  part(target, W, H) {
    if (target.width !== this.w || target.height !== this.h) target.setSize(this.w, this.h);
    target.viewport.set(0, 0, W, H); target.scissor.set(0, 0, W, H); target.scissorTest = true;
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
  }

  // Draws one stage of w by h CSS pixels, then puts it on the page's canvas at x, y (from the bottom left).
  // look: { wet: 0..1, margin: [l, r, t, b], seed, sheet, from: where the wash starts }
  draw(inst, w, h, look, x = 0, y = 0) {
    const { renderer } = this, { scene, camera } = inst, W = Math.min(this.w, Math.round(w * this.pr)), H = Math.min(this.h, Math.round(h * this.pr));
    const both = look.wet < 1, u = this.quad.material.uniforms;
    if (look.wet > 0) {
      camera.layers.set(0); camera.layers.enable(PAINT);
      this.dress(scene, 'paint');
      const fog = scene.fog; scene.fog = null;
      renderer.setClearColor(0x000000, 0);
      this.part(this.paint, W, H);
      renderer.render(scene, camera);
      scene.fog = fog;
      this.dress(scene, 'clay');
    }
    if (both) {
      camera.layers.set(0); camera.layers.enable(CLAY);
      renderer.setClearColor(0xffffff, 1);
      this.part(this.clay, W, H);
      renderer.render(scene, camera);
      renderer.setClearColor(0x000000, 0);
    }
    camera.layers.enableAll();
    u.uStage.value.set(w, h); u.uPart.value.set(W / this.w, H / this.h); u.uMargin.value.set(...(look.margin || [0, 0, 0, 0]));
    const from = look.from || [w / 2, h / 2];
    u.uReach.value.set(from[0], from[1], Math.hypot(Math.max(from[0], w - from[0]), Math.max(from[1], h - from[1]) * 1.2) / 1000 + 0.3);
    u.uWet.value = look.wet; u.uSeed.value = look.seed || 0; u.uGround.value.w = look.sheet ? 1 : 0;
    if (look.wet > 0) {
      const p = this.pen.uniforms, look3d = this.quad.material, pixel = renderer.getPixelRatio();
      p.uStage.value.set(w, h); p.uPart.value.copy(u.uPart.value); p.uDot.value.set(w / W, h / H);
      p.uPen.value = this.small ? 0.7 : 0.62 + 0.2 * Math.min(1, Math.max(0, pixel - 1));
      this.part(this.lines, W, H);
      this.quad.material = this.pen; renderer.render(this.stage, this.eye); this.quad.material = look3d;
    }
    renderer.setRenderTarget(null);
    renderer.setViewport(x, y, w, h);
    renderer.render(this.stage, this.eye);
  }
}
