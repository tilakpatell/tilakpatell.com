// The street kit's buildings drawn (kit.js chooses them): their meshes rasterised into a G-buffer and a
// view from the sun, read by the city's own march, which lights them with the city's light (shade.js
// csLitIn: the sun through both walks' shadows, the sky, the street, the facing wall, a mirror) and puts the
// same air over them. Nothing here is the march's: the shade's hooks are compiled only with CS_HEROES.
//
// The G-buffer, one texel a ray of the march (the same width and height, the same pixels):
//   uHg0 (albedo, roughness)  uHg1 (normal, metalness)  uHg2 (distance along the ray, occlusion, 1, district)
//   uHg3 (emission)           uHgGlassN (glass's normal, its distance)  uHgGlassT (its tint, its opacity)
// and uHgSun, the kit's depth from the sun (heroSun).

// The uniforms the march reads, for a host to give values to.
export const HERO_UNIFORMS = Object.freeze(['uHg0', 'uHg1', 'uHg2', 'uHg3', 'uHgGlassN', 'uHgGlassT', 'uHgSun', 'uHgSunMat', 'uHgSunBias']);

// A model's light at night: its emissive maps are drawn for a screen, the city's lit windows are ~1e-3.
const EMIT = '1.5e-3';

// The march's side, after cityShadeGLSL (it defines what shade.js declares under CS_HEROES).
export const cityHeroGLSL = () => `
uniform sampler2D uHg0, uHg1, uHg2, uHg3, uHgGlassN, uHgGlassT, uHgSun;
uniform mat4 uHgSunMat;   // the visitor's frame to the sun's view of the kit
uniform vec2 uHgSunBias;  // its depth bias, and how far along its normal a point steps before it asks

float csHeroDist() { vec4 g = texelFetch(uHg2, ivec2(gl_FragCoord.xy), 0); return g.z > .5 ? g.x : 1e9; }

// How much of the sun the kit lets reach p: 4 x 4 taps, weighted as a bilinear filter of the test.
float csHeroShadow(vec3 p) {
  vec4 s = uHgSunMat * vec4(p, 1.);
  vec3 q = s.xyz * .5 + .5;
  if (q.x <= 0. || q.y <= 0. || q.x >= 1. || q.y >= 1. || q.z >= 1.) return 1.;
  ivec2 size = textureSize(uHgSun, 0);
  vec2 f = q.xy * vec2(size) - .5, b = floor(f), w = f - b;
  float lit = 0.;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
    float wx = i == -1 ? 1. - w.x : i == 2 ? w.x : 1., wy = j == -1 ? 1. - w.y : j == 2 ? w.y : 1.;
    float z = texelFetch(uHgSun, clamp(ivec2(b) + ivec2(i, j), ivec2(0), size - 1), 0).r;
    lit += wx * wy * step(q.z - uHgSunBias.x, z);
  }
  return lit / 9.;
}

// What the eye sees of a kit building at t along the ray.
vec3 csHeroAt(vec3 eye, vec3 d, float t) {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 g0 = texelFetch(uHg0, px, 0), g1 = texelFetch(uHg1, px, 0), g2 = texelFetch(uHg2, px, 0), g3 = texelFetch(uHg3, px, 0);
  vec3 p = eye + d * t, n = normalize(g1.xyz);
  int k = int(g2.w + .5);
  CsMat mt;
  mt.albedo = g0.rgb; mt.rough = clamp(g0.a, .03, 1.); mt.metal = g1.w; mt.f0 = .04; mt.glass = 0.; mt.tint = vec3(1.); mt.behind = vec3(0.);
  mt.n = n; mt.occl = g2.y; mt.sun = 1.; mt.emit = g3.rgb * ${EMIT} * (1. - smoothstep(-.05, .12, uCsSun.z));
  // The sun: through the kit's own shadow, then through the walk's (the boxes round it).
  float s = 0.;
  if (dot(n, uCsSun) > 0. && uCsSun.z > 0.) {
    vec3 q = p + n * uHgSunBias.y;
    s = csHeroShadow(q);
    if (s > 0.) { int keepK = ctDistrict; s *= ctHit(q, uCsSun, 2500.) >= 0. ? 0. : 1.; ctDistrict = keepK; }
  }
  // What it sees round it: a wall the canyon's sky, street and facing wall; a roof the sky; a soffit the street.
  float H = CS_MEDIAN[int(uCtLook[k].w)] * uCsRise * 1.15, W = uCtGrid[k].z;
  vec3 env = mix(csWallView(p.z, H, W), n.z > 0. ? vec3(1., 0., 0.) : vec3(0., 1., 0.), abs(n.z));
  return csLitIn(mt, p, d, s, env, H, W, k, mt.rough < .25);
}

// The kit's glass in front of what the ray met at dist (-1: the sky): what it mirrors, what it lets through.
vec3 csHeroGlass(vec3 col, vec3 eye, vec3 d, float dist) {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 gn = texelFetch(uHgGlassN, px, 0);
  if (gn.w <= 0. || (dist > 0. && gn.w >= dist)) return col;
  vec4 gt = texelFetch(uHgGlassT, px, 0);
  float tg = gn.w; vec3 p = eye + d * tg, n = normalize(gn.xyz);
  float F = csFresnel(max(dot(n, -d), 0.), .04);
  vec3 refl = csMirror(p + n * .1, reflect(d, n), 3000.);
  vec3 lit = gt.rgb * (csSunLight() * max(dot(n, uCsSun), 0.) * csHeroShadow(p + n * uHgSunBias.y) + csSkyUp() * .5);
  vec3 front = csAir(F * refl + gt.a * (1. - F) * lit, eye, d, tg) - csAir(vec3(0.), eye, d, tg);
  return col * (1. - F) * (1. - gt.a) + front;
}
`;

// ---- the meshes' side: a G-buffer pass, a glass pass and a pass from the sun (WebGL2, GLSL ES 3.00).

export const HERO_VERT = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec2 aUv;
uniform mat4 uModel, uView, uProj;
out vec3 vPos; out vec3 vNrm; out vec2 vUv;
void main() { vec4 w = uModel * vec4(aPos, 1.); vPos = w.xyz; vNrm = mat3(uModel) * aNrm; vUv = aUv; gl_Position = uProj * uView * w; }`;

// The material's maps (glTF metal-roughness), its normal turned by the surface's own derivatives (no
// tangents needed), held to face the eye (many models are open on one side).
const MATERIAL = `precision highp float;
in vec3 vPos; in vec3 vNrm; in vec2 vUv;
uniform sampler2D uBase, uMR, uNormal, uAO, uEmit;
uniform vec4 uBaseF;   // base colour factor
uniform vec4 uMRF;     // metalness, roughness, normal scale, occlusion strength
uniform vec3 uEmitF;   // emissive factor
uniform vec4 uHas;     // which maps there are: metal-roughness, normal, occlusion, emissive
uniform float uCut;    // alpha cutoff (0: opaque)
uniform vec3 uEye; uniform float uFar; uniform float uK;
vec3 heroNormal() {
  vec3 n = normalize(vNrm);
  if (dot(n, uEye - vPos) < 0.) n = -n;
  if (uHas.y > .5) {
    vec3 t = texture(uNormal, vUv).xyz * 2. - 1.; t.xy *= uMRF.z; t.y = -t.y;
    vec3 dp1 = dFdx(vPos), dp2 = dFdy(vPos); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
    vec3 a = cross(dp2, n), b = cross(n, dp1), T = a * du1.x + b * du2.x, B = a * du1.y + b * du2.y;
    float m = max(dot(T, T), dot(B, B));
    if (m > 0.) { vec3 bent = normalize(mat3(T * inversesqrt(m), B * inversesqrt(m), n) * t); if (dot(bent, bent) > .5) n = bent; }
  }
  return n;
}
`;

export const HERO_FRAG = `#version 300 es
${MATERIAL}
layout(location = 0) out vec4 g0; layout(location = 1) out vec4 g1; layout(location = 2) out vec4 g2; layout(location = 3) out vec4 g3;
void main() {
  vec4 base = texture(uBase, vUv) * uBaseF;
  if (uCut > 0. && base.a < uCut) discard;
  vec4 mr = uHas.x > .5 ? texture(uMR, vUv) : vec4(1.);
  float ao = uHas.z > .5 ? mix(1., texture(uAO, vUv).r, uMRF.w) : 1.;
  vec3 emit = uEmitF * (uHas.w > .5 ? texture(uEmit, vUv).rgb : vec3(1.));
  float dist = length(vPos - uEye);
  g0 = vec4(base.rgb, clamp(mr.g * uMRF.y, 0., 1.));
  g1 = vec4(heroNormal(), clamp(mr.b * uMRF.x, 0., 1.));
  g2 = vec4(dist, ao, 1., uK);
  g3 = vec4(emit, 0.);
  gl_FragDepth = dist / uFar;
}`;

export const HERO_GLASS_FRAG = `#version 300 es
${MATERIAL}
layout(location = 0) out vec4 gn; layout(location = 1) out vec4 gt;
void main() {
  vec4 base = texture(uBase, vUv) * uBaseF;
  float dist = length(vPos - uEye);
  gn = vec4(heroNormal(), dist);
  gt = vec4(base.rgb, clamp(base.a, 0., 1.));
  gl_FragDepth = dist / uFar;
}`;

export const HERO_SUN_VERT = `#version 300 es
in vec3 aPos; in vec2 aUv;
uniform mat4 uModel, uSun;
out vec2 vUv;
void main() { vUv = aUv; gl_Position = uSun * uModel * vec4(aPos, 1.); }`;

export const HERO_SUN_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uBase; uniform vec4 uBaseF; uniform float uCut;
out vec4 o;
void main() { if (uCut > 0. && (texture(uBase, vUv) * uBaseF).a < uCut) discard; o = vec4(gl_FragCoord.z); }`;

// ---- the matrices (column by column, as WebGL takes them)

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

// The march's camera as a rasteriser's: the ray through a pixel's middle is the ray the march casts there
// (d = fwd + right * x * tanX + up * y * tanY, x and y from -1 to 1 across the frame).
export function heroCamera(eye, fwd, right, up, [tanX, tanY], near = 0.5, far = 30000) {
  const t = (a) => -dot(a, eye);
  const view = [right[0], up[0], -fwd[0], 0, right[1], up[1], -fwd[1], 0, right[2], up[2], -fwd[2], 0, t(right), t(up), -t(fwd), 1];
  const proj = [1 / tanX, 0, 0, 0, 0, 1 / tanY, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  return { view, proj, far };
}

// The sun's view of the kit: a box `half` metres across each way round `centre`, `range` deep along the
// sun, nearer the sun nearer 0 in depth. `bias`: the depth a metre is, for the march's test.
export function heroSun(sun, centre, half, range) {
  const z = norm(sun), x = norm(Math.abs(z[2]) > 0.999 ? [1, 0, 0] : cross([0, 0, 1], z)), y = cross(z, x);
  const c = (a, s) => -dot(a, centre) * s;
  const matrix = [x[0] / half, y[0] / half, -z[0] / range, 0, x[1] / half, y[1] / half, -z[1] / range, 0, x[2] / half, y[2] / half, -z[2] / range, 0, c(x, 1 / half), c(y, 1 / half), -c(z, 1 / range), 1];
  return { matrix, metre: 0.5 / range };
}

// The box round a set of heroes (kit.js heroesNear) and their models' sizes: its middle and half-width.
export function heroBounds(heroes, sizes) {
  if (!heroes.length) return { centre: [0, 0, 0], half: 1, top: 1 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, top = 0;
  for (const h of heroes) {
    const s = sizes[h.model], r = 0.5 * Math.hypot(s.w, s.d) * h.scale;
    x0 = Math.min(x0, h.matrix[12] - r); x1 = Math.max(x1, h.matrix[12] + r); y0 = Math.min(y0, h.matrix[13] - r); y1 = Math.max(y1, h.matrix[13] + r); top = Math.max(top, s.h * h.scale);
  }
  return { centre: [(x0 + x1) / 2, (y0 + y1) / 2, top / 2], half: Math.max(x1 - x0, y1 - y0, top) / 2 + top, top };
}

