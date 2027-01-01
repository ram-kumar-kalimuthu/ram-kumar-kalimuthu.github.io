// All GLSL. World space is the page: x right, y down, z towards the reader, one unit per CSS pixel.
const HEAD = `#version 300 es
precision highp float;
precision highp int;
`

// The eye sits uEye.z in front of the page. Anything at z = 0 lands on its own page pixel.
const CAMERA = `
uniform vec4 uView;            // left, top, width, height of the canvas, in page pixels
uniform vec3 uEye;
vec2 onPage(vec3 p) { return uEye.xy + (p.xy - uEye.xy) * uEye.z / max(uEye.z - p.z, 40.); }
vec4 toClip(vec2 s, float z) {
  float w = max(uEye.z - z, 40.) / uEye.z;
  vec2 n = (s - uView.xy) / uView.zw * 2. - 1.;
  return vec4(n.x * w, -n.y * w, clamp(-z / 1600., -1., 1.) * w, w);
}
`

const TURN = `
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`

// Wood, stalks, blossoms and leaves all ride the same sway. stage.js repeats this in JS.
const SWAY = `
uniform vec4 uBend;            // xyz: how far the tips are pushed, w: time
uniform vec4 uTwig;            // xyz: twig shake, w: flutter
uniform sampler2D uGrow;       // how grown each unit is, one texel each
vec3 sway(float w, float ph) {
  return uBend.xyz * w * w + uTwig.xyz * w * vec3(sin(uBend.w * 7. + ph), cos(uBend.w * 8.3 + ph * 1.7), sin(uBend.w * 6.1 + ph * 2.3));
}
vec3 hang(vec3 p, vec3 anchor, float ph) {
  vec3 r = p - anchor;
  float t = uBend.w;
  return p + cross(uTwig.w * vec3(sin(t * 1.9 + ph), .6 * sin(t * 1.3 + ph * 2.), cos(t * 1.6 + ph * 1.3)), r);
}
float grown(float id) { return id < -.5 ? 1. : texelFetch(uGrow, ivec2(int(id + .5) & 1023, int(id + .5) >> 10), 0).r; }
`

// The branch shades itself. The shadow map is looked up at each point's resting place, so one
// picture stays right while everything sways.
const LAMP = `
uniform vec3 uSun;
uniform vec3 uLampX, uLampY; uniform vec4 uLamp;   // axes of the lamp's view; centre and half width
vec3 fromLamp(vec3 p) { vec3 v = p - uLamp.xyz; return vec3(dot(v, uLampX), dot(v, uLampY), -dot(v, uSun)) / uLamp.w; }
`
const SHADED = `
uniform highp sampler2DShadow uShade; uniform float uShadeOn;
in vec3 vRest;
float sunAt() {
  if (uShadeOn < .5) return 1.;
  vec3 p = vRest * .5 + .5; p.z -= .0045;
  const float e = .0014;
  return .25 * (texture(uShade, p + vec3(-e, -e * .4, 0.)) + texture(uShade, p + vec3(e * .4, -e, 0.)) + texture(uShade, p + vec3(e, e * .4, 0.)) + texture(uShade, p + vec3(-e * .4, e, 0.)));
}
`

const LIGHT = `
uniform vec3 uSun, uKey, uSky, uFloor;
uniform vec3 uCool, uWarm;     // what the paint is mixed with in the shade, and the bare paper in the sun
uniform sampler2D uPaint;      // brush strokes: petals in the first two rows, leaves in the third
uniform sampler2D uStrokes;    // a sheet of brushwork. r: strokes, g: washes that ran, b: the tooth of the paper
uniform vec4 uView;
uniform float uDpr, uLine;
const vec3 PEN = vec3(.27, .06, .15);                  // the same ink as in the scenes
vec3 show(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec2 here() { return uView.xy + vec2(gl_FragCoord.x / uDpr, uView.w - gl_FragCoord.y / uDpr); }
`

const PETAL_IN = `
layout(location=0) in vec4 aPetal;
layout(location=1) in vec4 aLeaf;
layout(location=2) in vec4 aGrid;   // s, t, rim, distance to the petal's outline
layout(location=3) in vec2 aInset;  // distance to the leaf's outline
layout(location=4) in vec4 iPos;    // where it hangs or flies, size
layout(location=5) in vec4 iRot;
layout(location=6) in vec4 iForm;   // cup, bend, wave, phase
layout(location=7) in vec4 iLook;   // tone, kind, alpha, blur in pixels
#ifdef GROWS
layout(location=8) in vec4 iAnchor; // spur, sway weight
layout(location=9) in vec3 iGrow;   // phase, own unit, parent unit
#endif
`

const PETAL_SHAPE = `
vec3 shape(vec2 p, vec4 f, float kind) {
  float k = f.y, y = p.y, x = p.x;
  float cy = abs(k) < .01 ? y : sin(k * y) / k, cz = abs(k) < .01 ? .5 * k * y * y : (1. - cos(k * y)) / k;
  float side = mix(1., 2.1, kind);
  float z = cz + f.x * x * x * side * mix(1.25, .75, y) + f.z * sin(x * 13. + f.w) * y * y;
  return vec3(x * (1. - .22 * f.x * f.x * x * x * side), cy, z);
}
`

// GROWS: attached to a tree. LAMPPASS: seen from the sun.
export const petalVert = (defs = '') => HEAD + defs + PETAL_IN + CAMERA + TURN + `
#ifdef GROWS
${SWAY}${LAMP}
out vec3 vRest;
#endif
uniform vec2 uPivot;           // the point the instance turns about
out vec3 vN; out vec3 vP; out vec2 vST; out float vIn; out vec2 vXY; flat out vec4 vLook; flat out float vBig;
${PETAL_SHAPE}
void main() {
  float kind = iLook.y, size = iPos.w;
  vec2 p2 = mix(aPetal.xy, aLeaf.xy, kind), n2 = mix(aPetal.zw, aLeaf.zw, kind);
  vec3 c = vec3(uPivot, 0.), base = iPos.xyz;
  vec3 a = shape(p2, iForm, kind), b = shape(p2 + vec2(.02, 0.), iForm, kind), d = shape(p2 + vec2(0., .02), iForm, kind);
  vec4 look = iLook;
#ifdef GROWS
  float mine = grown(iGrow.y), theirs = grown(iGrow.z);
  size *= mine * mine * (3. - 2. * mine) * theirs;
  base = mix(iAnchor.xyz, base, theirs);
  vRest = fromLamp(base + turn(iRot, a - c) * size);
#ifdef LAMPPASS
  gl_Position = vec4(vRest, 1.);
  return;
#endif
  base = hang(base, iAnchor.xyz, iGrow.x) + sway(iAnchor.w, iGrow.x);
#endif
  vec3 P = base + turn(iRot, a - c) * size;
  vN = turn(iRot, normalize(cross(b - a, d - a)));
#ifdef GROWS
  float blur = .6;
#else
  float blur = look.w;
#endif
  vec2 s = onPage(P);
  float px = size * uEye.z / max(uEye.z - P.z, 40.);
  vBig = px;
  vIn = mix(aGrid.w, aInset.x, kind) * px;
  if (aGrid.z > .5) {
    vec3 q = base + turn(iRot, shape(p2 + n2 * .02, iForm, kind) - c) * size;
    vec2 o = onPage(q) - s;
    s += o / max(length(o), 1e-4) * blur;
    vIn = -blur;
  }
  vLook = look; vST = aGrid.xy; vXY = p2; vP = P;
  gl_Position = toClip(s, P.z);
}`

export const petalFrag = (defs = '') => HEAD + defs + `
in vec3 vN; in vec3 vP; in vec2 vST; in float vIn; in vec2 vXY; flat in vec4 vLook; flat in float vBig;
uniform vec3 uEye;
uniform vec3 uPetal[4];        // from the heart to the rim
uniform vec3 uLeaf[3];         // shade, body, light
uniform vec3 uWilt; uniform float uSink;
out vec4 frag;
${LIGHT}
#ifdef GROWS
${SHADED}
#endif
void main() {
  float a = 1., far = 0., inner = 0., b = .6;
#ifdef SOFT
  float d = vIn;
  b = vLook.w;
  a = smoothstep(-b, b, d / max(length(vec2(dFdx(d), dFdy(d))) * uDpr, 1.));
#else
  far = 1. - vLook.z; inner = vLook.w;                 // how far off it hangs, and how deep inside its bunch
#endif
  float tone = vLook.x, dark = clamp(tone - 2., 0., 1.), bud = step(1.3, tone) * (1. - step(1.9, tone)), id = fract(tone * 7.31), leaf = step(.5, vLook.y);
  // Which of the painted petals this one is, and whether it is turned over.
  float pick = floor(id * 8.), flip = fract(id * 23.) < .5 ? -1. : 1.;
  vec2 cell = leaf > .5 ? vec2(mod(pick, 4.), 2.) : vec2(mod(pick, 4.), floor(pick / 4.));
  vec2 uv = (cell + clamp(vec2(vXY.x * flip + .5, (vXY.y + .03) / 1.06), .006, .994)) / vec2(4., 3.);
  float t = texture(uPaint, uv).r, hair = t - textureLod(uPaint, uv, 4.6).r;
  vec2 at = here();
  vec3 tooth = texture(uStrokes, at / 512.).rgb - .5;
  float ran = texture(uStrokes, vXY * .16 + id * 3.7).g - .5;                    // every petal is a wash of its own
  vec3 n = normalize(vN), v = normalize(uEye - vP), c;
  float under = step(dot(n, v), 0.);
  if (under > .5) n = -n;
  float sun = 1.;
#ifdef GROWS
  sun = sunAt();
#endif
  float light = (.5 + .5 * dot(n, uSun)) * mix(.52, 1., sun) - inner * .14;
#ifdef SOFT
  light = max(light, .34) + uSink * .16;
#endif
  float l = light + hair * .55 + tooth.r * .12;
  // How many pixels inside the outline this is, and how hard the pen presses here.
  float px = max(length(vec2(dFdx(vIn), dFdy(vIn))), 1e-4), seen = vIn / px / uDpr, press = .5 + .5 * sin(vST.x * 3.1 + vST.y * 6.3 + id * 40.) * cos(vST.y * 4.1 - vST.x * 2.3 + id * 17.);
  // Water carries the pigment to the edge of a wash. A second one goes over the side that turns away.
  float wide = 1.4 + vBig * .035, pool = smoothstep(wide, wide * .15, seen) * (.35 + .65 * press), glaze = 1. - smoothstep(.36, .48, l), tide = exp(-pow((l - .42) / .035, 2.));
  float thick = pool * .19 + inner * .13 + glaze * .06 + tide * .06 - tooth.b * .14 - ran * .24 + uSink * .13 * (1. - leaf);   // in the chart they are small: more pigment, less pen
  if (leaf < .5) {
    t = clamp(t - .5 * bud - .05 * under + (fract(id * 61.) - .5) * .14 - thick, 0., 1.);
    c = t < .24 ? mix(uPetal[0], uPetal[1], t / .24) : t < .56 ? mix(uPetal[1], uPetal[2], (t - .24) / .32) : mix(uPetal[2], uPetal[3], (t - .56) / .44);
  } else {
    t = clamp(t + (fract(id * 61.) - .5) * .3 - thick * 1.3, 0., 1.);
    c = t < .5 ? mix(uLeaf[0], uLeaf[1], t * 2.) : mix(uLeaf[1], uLeaf[2], t * 2. - 1.);
  }
  c = mix(c, uWilt * (.55 + .9 * t), dark);
  c = mix(c, c * uCool, glaze * mix(.9, .6, leaf));
  c = mix(c, uWarm * mix(vec3(1.), vec3(1., .7, .69), dark), smoothstep(.7, .94, l) * mix(.55, .35 - .24 * uSink, leaf));   // the sun is bare paper; a petal that has fallen has browned
  vec3 col = show(c);
  // The outline: a pointed brush that swells, thins and is lost in places, and does not quite meet the colour.
  float slip = max(ran * 5., 0.) * step(b, 1.2), w = mix(.15, 1.1, press) * mix(.85, 1., leaf) * uLine;
  col = mix(col, vec3(1., .992, .985), smoothstep(w + slip + .5, w + slip * .3, seen) * step(.25, slip) * (.75 - .6 * uSink));
  float line = smoothstep(w + .5, w - .35, seen) * smoothstep(.02, .3, press + tooth.r * .7) * (.34 + .56 * press) * step(b, 1.2) * (1. - far * .85) * (1. - .42 * uSink);
  col = mix(col, mix(mix(PEN, vec3(.5, .14, .27), uSink), PEN * vec3(.6, 1.6, .8), leaf) * mix(1., .6, dark), line);
#ifdef SOFT
  float edge = 1. - abs(dot(n, v));
  a *= mix(1., smoothstep(1., .62, edge), clamp((b - 1.2) * .4, 0., 1.));         // folds blur along with the outline
#endif
  col = mix(col, vec3(.996, .945, .955), far * .62);                              // air between
  col *= mix(vec3(1.), mix(vec3(.95, .83, .87), vec3(1.03), smoothstep(-26., 10., vP.z)), uSink);
#ifdef SOFT
  a *= vLook.z;
#endif
  frag = vec4(col * a, a);
}`

export const heartVert = (defs = '') => HEAD + defs + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=4) in vec4 iPos;
layout(location=5) in vec4 iRot;
#ifdef GROWS
layout(location=7) in vec4 iLook;    // z: how near, w: how deep inside its bunch
layout(location=8) in vec4 iAnchor;
layout(location=9) in vec3 iGrow;
#endif
${CAMERA}${TURN}
#ifdef GROWS
${SWAY}${LAMP}
out vec3 vRest;
#endif
out vec3 vN; out vec3 vC; flat out vec2 vDeep;
void main() {
  vec3 base = iPos.xyz; float size = iPos.w;
  vDeep = vec2(0.);
#ifdef GROWS
  vDeep = vec2(1. - iLook.z, iLook.w);
  float g = grown(iGrow.y);
  size *= g;
  base = mix(iAnchor.xyz, base, g);
  vRest = fromLamp(base + turn(iRot, aPos) * size);
#ifdef LAMPPASS
  gl_Position = vec4(vRest, 1.);
  return;
#endif
  base = hang(base, iAnchor.xyz, iGrow.x) + sway(iAnchor.w, iGrow.x);
#endif
  vec3 P = base + turn(iRot, aPos) * size;
  vN = turn(iRot, aNor); vC = aCol;
  gl_Position = toClip(onPage(P), P.z);
}`

export const heartFrag = (defs = '') => HEAD + defs + `
in vec3 vN; in vec3 vC; flat in vec2 vDeep; out vec4 frag;
${LIGHT}
#ifdef GROWS
${SHADED}
#endif
void main() {
  float sun = 1.;
#ifdef GROWS
  sun = sunAt();
#endif
  float l = (.5 + .5 * dot(normalize(vN), uSun)) * mix(.6, 1., sun) - vDeep.y * .15;
  vec3 c = mix(vC, vC * uCool * .8, 1. - smoothstep(.3, .5, l));
  frag = vec4(mix(show(c), vec3(.996, .945, .955), vDeep.x * .7), 1.);
}`

export const woodVert = (defs = '') => HEAD + defs + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=3) in vec2 aUV;
layout(location=4) in vec4 aAnchor;  // spur, growth unit
layout(location=5) in vec2 aSway;    // weight, phase
${CAMERA}${SWAY}${LAMP}
out vec3 vN; out vec3 vC; out vec2 vUV; out vec3 vP; flat out float vBark; out vec3 vRest;
void main() {
  vec3 p = aPos;
  float stalk = step(-.5, aAnchor.w);
  if (stalk > .5) p = mix(aAnchor.xyz, p, grown(aAnchor.w));
  vRest = fromLamp(p);
#ifdef LAMPPASS
  gl_Position = vec4(vRest, 1.);
  return;
#endif
  if (stalk > .5) p = hang(p, aAnchor.xyz, aSway.y);
  p += sway(aSway.x, aSway.y);
  vN = aNor; vC = aCol; vUV = aUV; vP = p; vBark = 1. - stalk;
  gl_Position = toClip(onPage(p), p.z);
}`

export const woodFrag = HEAD + `
in vec3 vN; in vec3 vC; in vec2 vUV; in vec3 vP; flat in float vBark; out vec4 frag;
uniform vec3 uEye; uniform vec3 uWood[4];   // ink, body, half light, light
${LIGHT}${SHADED}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP);
  float face = clamp(dot(n, v), 0., 1.), sun = sunAt(), light = (.5 + .5 * dot(n, uSun)) * mix(.62, 1., sun);
  vec2 at = here();
  vec3 tooth = texture(uStrokes, at / 512.).rgb - .5;
  if (vBark < .5) {                                    // stalks and spurs: one stroke each
    vec3 c = mix(vC, vC * uCool * .62, 1. - smoothstep(.34, .6, light + tooth.r * .2));
    frag = vec4(show(c), 1.);
    return;
  }
  float r = vC.x, far = vC.z, run = vUV.y * 10., around = vUV.x * r * 6.283, thin = smoothstep(6., 1.6, r);
  // Long strokes that follow the limb, over a first wash whose colour wanders between rust and slate.
  vec2 q = vec2(run / 170., around / 105.) + vC.y * vec2(7.3, 3.1);
  float hair = texture(uStrokes, q).r - .5, fine = texture(uStrokes, q * vec2(1.7, 2.7) + .37).r - .5, wander = texture(uStrokes, vec2(run / 620., .2) + vC.y * 5.).g - .5, ran = texture(uStrokes, at / 340. + .2).g - .5;
  float l = light + hair * .52 + fine * .4 + tooth.r * .14 - .13;
  vec3 body = uWood[1] * mix(vec3(1.36, .84, .7), vec3(.84, .93, 1.24), smoothstep(-.16, .16, wander + hair * .3));
  body = mix(body, uWood[1] * vec3(1.7, .92, .92), thin * .7);
  vec3 half_ = mix(body, uWood[2], .8), c = mix(uWood[0], body, smoothstep(.2, .32, l));
  c = mix(c, half_, smoothstep(.5, .59, l)); c = mix(c, uWood[3], smoothstep(.72, .81, l));
  c = pow(c, vec3(1. - tooth.b * .6 - ran * .6));
  // Bands that ring a cherry's bark: dark hooks drawn round the form, and a few pale bars left between them.
  if (r > 3.5) {
    float deep = smoothstep(3.5, 8., r);
    for (int k = 0; k < 2; k++) {
      vec2 g = vec2(vUV.x * (k == 0 ? 4. : 7.) + float(k) * .37, run / (r * (k == 0 ? .5 : .3) + 3.5)), i = floor(g), f = fract(g) - .5;
      float h = hash(i + vC.y * 91. + float(k) * 13.), len = .5 - abs(f.x), mid = (hash(i + 7.3) - .5) * .5 + (f.x * f.x - .08) * (hash(i + 2.1) < .5 ? .7 : -.5);
      float bar = smoothstep(.17, .07, abs(f.y - mid) / max(smoothstep(.02, .32, len), .05)) * step(.03, len);
      if (k == 0) c = mix(c, uWood[0], bar * step(h, .34) * deep * smoothstep(.86, .5, light) * .85);
      else c = mix(c, uWood[2], bar * step(h, .12) * smoothstep(7., 13., r) * smoothstep(.7, .4, l) * .55);
    }
  }
  vec3 col = show(c);
  // The outline, heavier underneath.
  float d = r * (1. - sqrt(max(1. - face * face, 0.))), press = clamp(.55 + (texture(uStrokes, vec2(run / 300., .5) + vC.y * 3.).g - .5) * 2.8, 0., 1.), low = smoothstep(.58, .24, light);
  float w = mix(.35, 1.3, press) * mix(.85, 1.9, low) * mix(1., .6, thin) * mix(1., 1.25, smoothstep(8., 20., r));
  col = mix(col, PEN * .82, smoothstep(w + .6, w - .4, d + hair * .8 * smoothstep(3., 9., r)) * smoothstep(.05, .3, press + tooth.r * .6) * mix(.8, .97, low) * (1. - far * .8));
  col = mix(col, vec3(.985, .915, .93), far * .62);
  frag = vec4(col, 1.);
}`

// The shadow a loose petal throws on the wall: an ellipse as wide as the petal looks from the sun,
// softened by how far it still has to fall.
export const blobVert = HEAD + `
layout(location=0) in vec2 aPos;
layout(location=4) in vec4 iPos;
layout(location=5) in vec4 iRot;
layout(location=7) in vec4 iLook;
uniform vec3 uCast; uniform float uWall;
${CAMERA}${TURN}
out vec2 vD; flat out vec3 vM; flat out float vA;
vec2 thrown(vec3 p) { return onPage(p - uCast * (p.z - uWall) / uCast.z); }
void main() {
  float lift = max(iPos.z - uWall, 0.), wide = mix(.4, .22, iLook.y);
  vec2 c = thrown(iPos.xyz), a = thrown(iPos.xyz + turn(iRot, vec3(iPos.w * wide, 0., 0.))) - c, b = thrown(iPos.xyz + turn(iRot, vec3(0., iPos.w * .46, 0.))) - c;
  float s = 3. + lift * .055;
  a *= .62; b *= .62;
  vec3 m = vec3(a.x * a.x + b.x * b.x + s * s, a.x * a.y + b.x * b.y, a.y * a.y + b.y * b.y + s * s);
  float det = m.x * m.z - m.y * m.y, r = 2.7 * sqrt(m.x + m.z);
  vM = vec3(m.z, -m.y, m.x) / det;
  vA = iLook.z * min(1., (abs(a.x * b.y - a.y * b.x) + 2. * s) / sqrt(det));
  vD = (aPos * 2. - 1.) * r;
  gl_Position = toClip(c + vD, uWall);
}`
export const blobFrag = HEAD + `
in vec2 vD; flat in vec3 vM; flat in float vA; out vec4 frag; uniform vec4 uFlat;
void main() {
  float a = exp(-.5 * (vM.x * vD.x * vD.x + 2. * vM.y * vD.x * vD.y + vM.z * vD.y * vD.y));
  frag = vec4(uFlat.rgb, 1.) * (max(a - .03, 0.) * vA * uFlat.a);
}`

export const nothing = HEAD + `void main() {}`

// A flat picture standing at depth z: the far blossom and the branch's shadow on the wall.
export const cardVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uRect; uniform float uZ;
${CAMERA}
out vec2 vUV;
void main() {
  vUV = vec2(aPos.x, 1. - aPos.y);
  gl_Position = toClip(onPage(vec3(mix(uRect.xy, uRect.zw, aPos), uZ)), uZ);
}`
export const cardFrag = HEAD + `
in vec2 vUV; out vec4 frag;
uniform sampler2D uTex; uniform vec4 uTint; uniform float uMode;
void main() {
  vec4 t = texture(uTex, vUV);
  frag = uMode < .5 ? vec4(uTint.rgb, 1.) * (t.a * uTint.a) : t * uTint.a;
}`

export const fullVert = HEAD + `
layout(location=0) in vec2 aPos;
out vec2 vUV;
void main() { vUV = aPos; gl_Position = vec4(aPos * 2. - 1., 0., 1.); }`

export const copyFrag = HEAD + `
in vec2 vUV; out vec4 frag; uniform sampler2D uTex;
void main() { frag = vec4(textureLod(uTex, vUV, 0.).rgb, 1.); }`

export const blurFrag = HEAD + `
in vec2 vUV; out vec4 frag;
uniform sampler2D uTex; uniform vec2 uStep;
void main() {
  vec4 c = vec4(0.); float w = 0.;
  for (int i = -8; i <= 8; i++) { float f = float(i), g = exp(-f * f / 26.); c += texture(uTex, vUV + uStep * f) * g; w += g; }
  frag = c / w;
}`

// ---- loose watercolour behind the branch. uMass says where the blossom hangs: r close around it, g far around
// it. The first wash is let into wet paper there: pink among the flowers, sky around them. Some of its edges dry
// hard and dark, others are lost.
export const washVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uRect;
${CAMERA}
out vec2 vUV; out vec2 vAt;
void main() { vUV = aPos; vAt = mix(uRect.xy, uRect.zw, aPos); gl_Position = toClip(onPage(vec3(vAt, -120.)), 0.); }`
export const washFrag = HEAD + `
in vec2 vUV; in vec2 vAt; out vec4 frag;
uniform sampler2D uMass, uStrokes; uniform vec4 uRect; uniform vec3 uWashes[3]; uniform float uWet, uStrong;
vec3 S(vec2 p) { return texture(uStrokes, p).rgb - .5; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// A pool of colour: thin in the middle, gathered at the rim where it dried, and the rim lost in places.
float pool(float d, float at, float lost, float cloud) {
  float body = smoothstep(at - .02 - lost * .22, at + .03 + lost * .3, d), rim = smoothstep(at + .16, at + .02, d) * body * (1. - lost);
  return body * (.5 + cloud) + rim * .42;
}
void main() {
  mat2 turn = mat2(.82, .57, -.57, .82);
  vec3 big = S(vAt / 1900. + .17), mid = S(turn * vAt / 760. + .43), low = S(turn * vAt.yx / 340. + .71), tooth = S(turn * vAt / 430.) * .6 + S(turn * vAt.yx / 610. + .5) * .6;
  vec2 warp = (vec2(big.g, mid.g) * 150. + vec2(mid.b + low.g, low.g - big.r) * 34.) / (uRect.zw - uRect.xy);
  vec3 m = texture(uMass, vUV + warp).rgb;
  float hold = (1. - uWet) * 1.1;
  float pink = pool(m.r + mid.g * .3 + low.g * .16 + tooth.r * .03 - hold, .3, smoothstep(-.12, .2, big.g + low.g * .3), mid.g * .9 + low.g * .4);
  float cool = pool(m.g + big.g * .5 + mid.g * .22 + low.g * .1 + tooth.r * .04 - hold, .42, smoothstep(-.1, .16, mid.g - big.g * .5), big.g * 1.1 + mid.g * .5) * (1. - .55 * pink);
  // Drops flicked off the brush.
  float drops = 0.;
  for (int k = 0; k < 2; k++) {
    float size = k == 0 ? 74. : 31.; vec2 q = vAt / size + float(k) * 7.7, i = floor(q);
    float h = hash(i + 3.1), rad = (k == 0 ? 6.5 : 2.4) * pow(hash(i + 9.4), 2.) + .8, o = length(q - i - .25 - .5 * vec2(hash(i), hash(i + 5.7))) * size + low.g * rad;
    drops = max(drops, smoothstep(rad + .7, rad - .7, o) * (.45 + .55 * smoothstep(rad * .2, rad, o)) * step(h, .34 * smoothstep(.05, .5, m.g)) * (.4 + .6 * hash(i + 1.9)));
  }
  vec3 d = vec3(cool, pink, drops * step(.55, uWet));
  d.rg *= 1. - tooth.b * .8 - tooth.r * .25;                                      // pigment settles in the hollows of the paper
  vec3 a = 1. - exp(-max(d, 0.) * vec3(.62, .66, 1.4) * uStrong);
  vec4 c = vec4(uWashes[0], 1.) * a.r;
  c = vec4(uWashes[1], 1.) * a.g + c * (1. - a.g);
  frag = vec4(uWashes[2], 1.) * a.b + c * (1. - a.b);
}`

// ---- the ground of the page: a gradient down its whole height, with clouds or far blossom in it
export const groundFrag = HEAD + `
in vec2 vUV; out vec4 frag;
uniform vec4 uView; uniform vec3 uEye;
uniform vec3 uTop, uEnd; uniform float uPage, uTime, uCloudOn, uBokehOn; uniform vec2 uFarSize;
uniform sampler2D uClouds, uBokeh;
void main() {
  vec2 p = vec2(uView.x + vUV.x * uView.z, uView.y + (1. - vUV.y) * uView.w);
  vec3 c = mix(uTop, uEnd, smoothstep(0., 1., p.y / uPage));
  if (uCloudOn > .004) {
    vec2 q = uEye.xy + (p - uEye.xy) * 2.2;
    float a = texture(uClouds, vec2(q.x - uTime * 9., q.y) / vec2(2600., 2600.)).r;
    c = mix(c, vec3(1.), a * uCloudOn * smoothstep(1.05, .0, p.y / uPage));
  }
  if (uBokehOn > .004) {
    vec2 q = uEye.xy + (p - uEye.xy) * 3.;
    vec3 far = texture(uBokeh, q / uFarSize).rgb, dark = 1. - far;
    c = mix(c, far + dark * dark * vec3(.42, .26, .32), uBokehOn);   // distance lifts the darks
  }
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  frag = vec4(c + grain / 255., 1.);
}`

// Drawn once: soft spring clouds, tiling.
export const cloudFrag = HEAD + `
in vec2 vUV; out vec4 frag;
float hash(vec2 p, float n) { p = mod(p, vec2(n * .5, n)); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i, n), hash(i + vec2(1, 0), n), f.x), mix(hash(i + vec2(0, 1), n), hash(i + vec2(1, 1), n), f.x), f.y);
}
float fbm(vec2 p, float n) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * noise(p, n); p *= 2.; n *= 2.; a *= .5; } return s; }
void main() {
  vec2 p = vUV * vec2(3., 6.);
  float w = fbm(p + 7., 6.), a = fbm(p + vec2(w * 1.3, w * .6), 6.), far = fbm(p * 2. + 3., 12.);
  float d = smoothstep(.47, .74, a) * (.72 + .5 * far);
  frag = vec4(vec3(clamp(d, 0., 1.)), 1.);
}`

// ---- clear glass: a rounded slab that bends, softens and lights what is behind it
export const glassVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uPane; uniform float uMargin;
${CAMERA}
out vec2 vP;
void main() { vP = (aPos * 2. - 1.) * (uPane.zw + uMargin); gl_Position = toClip(uPane.xy + vP, 0.); }`
export const glassFrag = HEAD + `
in vec2 vP; out vec4 frag;
uniform vec4 uView, uPane; uniform sampler2D uScene; uniform vec2 uSize;
uniform float uRadius, uVeil, uFrost, uOn, uLip, uPull; uniform vec3 uSun, uShadeTone;
float slab(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 behind(vec2 at, float lod) { vec2 uv = (at - uView.xy) / uView.zw; return textureLod(uScene, vec2(uv.x, 1. - uv.y), lod).rgb; }
void main() {
  vec2 h = uPane.zw; float r = min(uRadius, min(h.x, h.y)), d = slab(vP, h, r);
  float cover = clamp(.5 - d * uSize.x / uView.z, 0., 1.);
  float fall = slab(vP - vec2(-5., 14.), h - 2., r), shade = .2 * exp(-max(fall, 0.) / 15.) * uOn;
  vec4 under = vec4(uShadeTone * shade, shade);
  if (cover <= 0.) { frag = under; return; }
  vec2 g = vec2(slab(vP + vec2(.8, 0.), h, r) - slab(vP - vec2(.8, 0.), h, r), slab(vP + vec2(0., .8), h, r) - slab(vP - vec2(0., .8), h, r));
  g /= max(length(g), 1e-4);
  float lip = 1. - clamp(-d / uLip, 0., 1.), slope = lip / sqrt(max(1. - lip * lip, .04));
  vec2 at = uPane.xy + vP, off = -g * slope * uPull;
  // Clear at the rim, soft in the middle where the words are.
  float calm = smoothstep(1., .35, lip), lod = mix(.4, uFrost, calm), step1 = exp2(lod) * uView.z / uSize.x * .9;
  vec3 c = vec3(behind(at + off * .9, lod).r, behind(at + off, lod).g, behind(at + off * 1.1, lod).b) * 2.;
  float w = 2.;
  if (calm > .02) for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854 + .4; vec2 o = vec2(cos(a), sin(a)) * step1 * (i % 2 == 0 ? 1. : 1.9);
    c += behind(at + off + o, lod); w += 1.;
  }
  c /= w;
  vec2 sun = normalize(uSun.xy);
  float face = dot(g, sun);
  c = mix(c, vec3(1.), uVeil * mix(.25, 1., calm));
  c *= 1. - .16 * lip * lip * max(-face, 0.);
  c += lip * lip * lip * (.32 * max(face, 0.) + .1);
  float line = smoothstep(1.5, .3, abs(d + 1.)) * (.25 + .75 * pow(abs(face), 1.5));
  c = mix(c, vec3(1.), line * .85);
  frag = mix(under, vec4(c, 1.), cover * uOn);
}`

// ---- still water at the foot of the page, seen in the same perspective as everything else
export const pondVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uRect;
${CAMERA}
out vec2 vS;
void main() { vS = mix(uRect.xy, uRect.zw, aPos); gl_Position = toClip(vS, -1590.); }`
export const pondFrag = HEAD + `
in vec2 vS; out vec4 frag;
uniform vec3 uEye, uSun, uFar, uDeep, uBlush, uGlint, uInk; uniform float uPond, uTime, uShow; uniform vec4 uRings[10];
uniform sampler2D uText; uniform vec4 uTextAt;   // the lettering that stands in the water: left, top, width, height
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tooth(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 ray = vec3(vS - uEye.xy, -uEye.z);
  float k = (uPond - uEye.y) / max(ray.y, .5);
  vec3 P = uEye + ray * k;
  float far = -P.z, near = smoothstep(5200., 900., far);
  // A slow swell, then every ring still travelling.
  vec2 q = P.xz * .0105;
  vec2 slope = .021 * vec2(cos(q.x * 1.3 + q.y * .6 + uTime * .5) + .6 * cos(q.x * 2.7 - q.y * 1.9 - uTime * .8), cos(q.y * 1.7 - q.x * .5 + uTime * .6) + .6 * cos(q.y * 3.1 + q.x * 1.6 - uTime * .9));
  slope *= near;
  for (int i = 0; i < 10; i++) {
    vec4 r = uRings[i]; if (r.w <= 0.) continue;
    vec2 o = P.xz - r.xy; float d = length(o) + .01, ph = d - r.z * 120., w = 26. + r.z * 26.;
    slope += o / d * cos(ph * .2) * exp(-ph * ph / (w * w)) * r.w * .34 * exp(-r.z * .75) * near;
  }
  vec3 n = normalize(vec3(-slope.x, -1., -slope.y)), v = normalize(ray), R = reflect(v, n);
  float up = clamp(-R.y, 0., 1.), face = max(dot(-v, n), 0.);
  // Laid in with a wide flat brush: long level strokes whose hairs break up where two colours meet.
  float hairs = tooth(vec2(vS.x * .011 + 7., vS.y * .42)) * .55 + tooth(vec2(vS.x * .034, vS.y * 1.1)) * .45, grain = tooth(vS * .55) - .5;
  up = clamp(up + (hairs - .5) * .3 * near, 0., 1.);
  vec3 c = mix(uFar, uDeep, smoothstep(.02, .62, up));
  float blossom = .5 + .5 * sin(R.x * 9. + 2.) * sin(R.x * 4.3 + up * 7.);
  c = mix(c, uBlush, blossom * smoothstep(.1, .3, up) * smoothstep(.62, .3, up) * .8);
  c = mix(uDeep * .96, c, .35 + .65 * pow(1. - face, 2.));
  c += uGlint * pow(max(dot(R, normalize(vec3(uSun.x * .6, -.42, -.9))), 0.), 260.) * near;
  // The mirrored ray runs back to where the letters stand, and may meet one.
  if (P.z > 0. && uTextAt.z > 0.) {
    vec3 calm = reflect(v, normalize(vec3(-slope.x * .5, -1., -slope.y * .32)));
    vec2 hit = P.xy + calm.xy * P.z / max(-calm.z, .05), uv = (hit - uTextAt.xy) / uTextAt.zw;
    float deep = uPond - hit.y, seen = textureLod(uText, uv, 1. + deep * .012).a * step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * smoothstep(-4., 3., deep);
    c = mix(c, uInk, seen * mix(.72, .2, clamp(deep / uTextAt.w, 0., 1.)));
  }
  c += grain * .035 * near;
  float a = smoothstep(0., 26., vS.y - uEye.y) * smoothstep(9000., 2200., far) * uShow;
  frag = vec4(c * a, a);
}`

// ---- lettering in glass: the same light, through a relief instead of a slab
export const inkVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uRect;
${CAMERA}
out vec2 vUV; out vec2 vS;
void main() { vUV = aPos; vS = mix(uRect.xy, uRect.zw, aPos); gl_Position = toClip(vS, 0.); }`
export const inkFrag = HEAD + `
in vec2 vUV; in vec2 vS; out vec4 frag;
uniform sampler2D uScene, uRelief; uniform vec4 uView, uRect; uniform vec3 uSun, uStain, uShadeTone; uniform float uOn, uPull;
vec3 behind(vec2 at, float lod) { vec2 uv = (at - uView.xy) / uView.zw; return textureLod(uScene, vec2(uv.x, 1. - uv.y), lod).rgb; }
void main() {
  vec4 r = texture(uRelief, vUV);
  vec2 px = 1. / (uRect.zw - uRect.xy);
  float dim = 0.;
  for (int i = 0; i < 9; i++) {
    float t = float(i) * 2.4, q = sqrt(float(i) / 9.);
    dim += textureLod(uRelief, vUV + (vec2(cos(t), sin(t)) * q * .55 + vec2(.3, -.62)) * uPull * .42 * px, 1.5).a / 9.;
  }
  vec4 under = vec4(uShadeTone, 1.) * dim * .42 * uOn;
  vec3 n = vec3(r.gb * 2. - 1., 0.); n.z = sqrt(max(1. - dot(n.xy, n.xy), .02));
  vec2 bend = -n.xy * uPull;
  vec3 c = pow(vec3(behind(vS + bend * .92, .8).r, behind(vS + bend, .8).g, behind(vS + bend * 1.08, .8).b), vec3(2.2));
  c *= exp(-uStain * (.3 + .8 * r.r));
  float face = dot(n, uSun), edge = 1. - n.z;
  vec3 R = reflect(vec3(0., 0., -1.), n);
  c += vec3(1., .93, .94) * (pow(max(dot(R, uSun), 0.), 26.) * 1.1 + pow(max(dot(R, normalize(vec3(-.5, .55, .6))), 0.), 14.) * .22);
  c += vec3(.9, .16, .28) * n.y * n.y * step(0., n.y) * .16;   // light pooled along the lower edge
  c = mix(c, vec3(1., .9, .93), smoothstep(.45, .95, edge) * (.2 + .5 * max(-n.y, 0.)));   // the rim catches the sky
  frag = mix(under, vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.), r.a * uOn);
}`

// ---- pieces for painting the far blossom once: blurred branches, haze and points of light
export const spriteVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uBox; uniform vec2 uSpin; uniform vec2 uInto;   // centre and half size, rotation, canvas size
out vec2 vUV;
void main() {
  vec2 p = (aPos * 2. - 1.) * uBox.zw;
  p = vec2(p.x * uSpin.x - p.y * uSpin.y, p.x * uSpin.y + p.y * uSpin.x) + uBox.xy;
  vUV = aPos; gl_Position = vec4(p / uInto * 2. - 1., 0., 1.);
}`
export const spriteFrag = HEAD + `
in vec2 vUV; out vec4 frag; uniform sampler2D uTex; uniform vec4 uTint; uniform float uMode;
void main() {
  if (uMode < .5) { frag = texture(uTex, vUV) * uTint.a; return; }
  if (uMode > 2.5) { frag = vec4(uTint.rgb, 1.) * uTint.a; return; }
  float d = length(vUV * 2. - 1.);
  float a = uMode < 1.5 ? exp(-d * d * 3.6) - .027 : smoothstep(1., .9, d) * mix(.7, 1., smoothstep(.4, .95, d));
  frag = vec4(uTint.rgb, 1.) * max(a, 0.) * uTint.a;
}`


// ---- the thread ball between two scenes, and afloat on the pond. uBall.w is the waterline, or far below.
export const ballVert = HEAD + `
layout(location=0) in vec2 aPos;
uniform vec4 uBall;            // where it is on the page, its radius, the waterline
${CAMERA}
out vec2 vP; out vec2 vS;
void main() { vP = (aPos * 2. - 1.) * 1.1; vS = uBall.xy + vP * uBall.z; gl_Position = toClip(vS, 0.); }`
export const ballFrag = HEAD + `
in vec2 vP; in vec2 vS; out vec4 frag;
uniform vec4 uBall, uTurn; uniform sampler2D uSkin; uniform float uGhost, uTime; uniform vec3 uInk;
${LIGHT}
void main() {
  float r = length(vP), px = uBall.z * uDpr, a = clamp((1. - r) * px + .5, 0., 1.), under = vS.y - uBall.w - .2 * uBall.z * sqrt(max(1. - vP.x * vP.x, 0.));
  if (a <= 0.) discard;
  vec3 n = vec3(vP, sqrt(max(1. - r * r, 0.))), m = vec3(n.x, -n.y, n.z);
  vec3 d = m + 2. * cross(-uTurn.xyz, cross(-uTurn.xyz, m) + uTurn.w * m);
  vec2 uv = vec2(atan(d.z, -d.x) / 6.28318, .5 - asin(clamp(d.y, -1., 1.)) / 3.14159);
  vec3 c = pow(textureLod(uSkin, uv, max(log2(330. / px), 0.)).rgb, vec3(2.2));
  float light = .56 + .5 * dot(n, uSun);
  vec3 col = mix(mix(c * uCool, c, smoothstep(.33, .56, light)), mix(c, uWarm, .5), smoothstep(.72, .93, light) * .75);
  col = mix(col, c * uCool * .55, smoothstep(.32, .1, light));
  float rim = smoothstep(2.4, .7, (1. - r) * px / uDpr);
  col = mix(col, vec3(.06, .01, .02), rim * .75);
  if (uGhost > .5) {                                    // its reflection, broken by the ripples
    float w = sin(vS.y * .55 + uTime * 2.2) * .5 + .5;
    frag = vec4(show(col), 1.) * a * .34 * (.55 + .45 * w) * smoothstep(1.05, .1, (vS.y - uBall.w) / uBall.z);
    return;
  }
  a *= smoothstep(.8, -.8, under);
  col = mix(col, vec3(1.), smoothstep(-3.2, -1.2, under) * .55);
  frag = vec4(show(col) * a, a);
}`
