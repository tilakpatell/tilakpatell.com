// One generated district and the districts round it, drawn by the shader's own walk (src/astra/city/
// glsl.js) and the city's light and materials (shade.js) in a headless browser, through a film: the
// lane's look at the city as a picture before it is inside Astra's march. Software GL on a flat plane
// with its own air, not Astra's: a check of the look, never a proof frame.
//   node scripts/city-shot.mjs --kind core --rise 1 --alt 900 --pitch -0.42 --yaw 0.6 --hour 13 --districts 9 --levels 150 --shafts --lanes --size 1280x720 --ss 2 --out lab/city-look/shot.png
// --kit stands the street kit's real buildings (src/astra/city/kit.js) on the lots within --kit-reach metres
// (1200) in place of their boxes, their maps decoded at most --kit-tex pixels a side (0: their own).
// --street moves the eye to the middle of the nearest street at least 12 m wide and looks down it (--turn
// adds to that look, radians).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';
import { cityAt, gridOf, shaftIn } from '../src/astra/city/city.js';
import { districtAt, hubAt } from '../src/astra/city/districts.js';
import { cityFarGLSL, farUniforms } from '../src/astra/city/far.js';
import { cityWalkGLSL } from '../src/astra/city/glsl.js';
import { unit } from '../src/astra/city/hash.js';
import { cubePoint } from '../src/astra/city/lattice.js';
import { litShare } from '../src/astra/city/lights.js';
import { cityShadeGLSL, exposureOf } from '../src/astra/city/shade.js';
import { packHubs } from '../src/astra/city/hubs.js';
import { nearDistricts, packNear } from '../src/astra/city/pack.js';
import { KIT, heroesNear } from '../src/astra/city/kit.js';
import { HERO_FRAG, HERO_GLASS_FRAG, HERO_SUN_FRAG, HERO_SUN_VERT, HERO_VERT, cityHeroGLSL, heroBounds, heroCamera, heroSun } from '../src/astra/city/heroes.js';
import { drawKit, loadKit } from './lib/city-kit.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const [W, H] = arg('size', '1280x720').split('x').map(Number);
const rise = Number(arg('rise', 1)), alt = Number(arg('alt', 900)), pitch = Number(arg('pitch', -0.42)), yaw = Number(arg('yaw', 0.6)), back = Number(arg('back', 1500));
const K = Number(arg('districts', 9));
const want = arg('kind', 'core'), hour = Number(arg('hour', 13)), out = arg('out', 'lab/city-look/shot.png');
const has = (k) => process.argv.includes('--' + k);
// --levels 150 makes it a vertical city (a deck every 150 m); --shafts and --lanes add its shafts and its traffic.
const g = gridOf({ extent: 'planet', seed: Number(arg('seed', 7)), age: 0.7, rise, levels: Number(arg('levels', 0)), shafts: has('shafts'), skylanes: has('lanes') }, 6120);
const time = Number(arg('time', 2));
let district = null, hub = null;
for (let i = 3; i < 60 && !district; i++) for (let j = 3; j < 60 && !district; j++) {
  const h = hubAt(cubePoint(5, i, j, g.ns), g); if (!h) continue;
  if (has('hub') && !h.megatower) continue;
  hub = h;
  for (let k = 0; k < 1200 && !district; k++) { const d = h.direction.map((x, n) => x + (unit(k, n, 5) - 0.5) * 0.008), l = Math.hypot(...d), at = districtAt(d.map((x) => x / l), g).district; if (at.kind === want && at.pattern && (!has('overshaft') || shaftIn(at, g))) district = at; }
}
if (!district) { console.error(`no ${want} district found`); process.exit(2); }
// The visitor stands `back` metres behind the district's centre, looking over it.
// --overshaft looks over a district's shaft instead of its centre.
const aim = has('overshaft') ? shaftIn(district, g) : { x: 0, y: 0 };
// --hub stands `back` metres from a megatower's axis instead, at bearing `yaw`, looking at it.
let place = has('hub') ? (() => {
  const H0 = hub.direction, z = Math.abs(H0[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], c = [H0[1] * z[2] - H0[2] * z[1], H0[2] * z[0] - H0[0] * z[2], H0[0] * z[1] - H0[1] * z[0]], lc = Math.hypot(...c), e1 = c.map((x) => x / lc);
  const e2 = [H0[1] * e1[2] - H0[2] * e1[1], H0[2] * e1[0] - H0[0] * e1[2], H0[0] * e1[1] - H0[1] * e1[0]], a = back / g.radius;
  return H0.map((x, k) => x * Math.cos(a) + (e1[k] * Math.cos(yaw) + e2[k] * Math.sin(yaw)) * Math.sin(a));
})() : (() => { const v = district.centre.map((x, k) => x + ((aim.x - Math.cos(yaw) * back) * district.e1[k] + (aim.y - Math.sin(yaw) * back) * district.e2[k]) / g.radius), l = Math.hypot(...v); return v.map((x) => x / l); })();
let streetDir = null;
if (has('street')) {
  const here = districtAt(place, g).district, at = here.pattern ? here : district, R = g.radius;
  const move = (x, y) => { const w = place.map((c, k) => c + (x * at.e1[k] + y * at.e2[k]) / R), l = Math.hypot(...w); return w.map((c) => c / l); };
  const wide = (x, y) => cityAt(move(x, y), g)?.street ?? 0;
  let x0 = null, y0 = 0;
  for (let r = 0; r <= 600 && x0 === null; r += 3) {
    const n = Math.max(1, Math.round(r / 3));
    for (let k = 0; k < n && x0 === null; k++) { const b = (k / n) * 2 * Math.PI; if (wide(r * Math.cos(b), r * Math.sin(b)) >= 12) { x0 = r * Math.cos(b); y0 = r * Math.sin(b); } }
  }
  if (x0 !== null) {
    // The street runs the way it stays a street longest (every 4 degrees, up to 80 m each way); its middle is halfway across.
    const reachOf = (d) => { let n = 0; for (const sgn of [1, -1]) for (let t = 2; t <= 80 && wide(x0 + sgn * t * d[0], y0 + sgn * t * d[1]) > 0; t += 2) n++; return n; };
    let along = [1, 0], best = -1;
    for (let deg = 0; deg < 180; deg += 4) { const d = [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)], n = reachOf(d); if (n > best) { best = n; along = d; } }
    const across = [-along[1], along[0]];
    let lo = 0, hi = 0;
    while (lo > -60 && wide(x0 + (lo - 1) * across[0], y0 + (lo - 1) * across[1]) > 0) lo--;
    while (hi < 60 && wide(x0 + (hi + 1) * across[0], y0 + (hi + 1) * across[1]) > 0) hi++;
    place = move(x0 + ((lo + hi) / 2) * across[0], y0 + ((lo + hi) / 2) * across[1]);
    streetDir = [0, 1, 2].map((k) => along[0] * at.e1[k] + along[1] * at.e2[k]);
  }
}
const near = nearDistricts(g, place, K, districtAt);
const kit = has('kit') ? heroesNear(near, g, { reach: Number(arg('kit-reach', 1200)), clear: [0, 0, alt] }) : { heroes: [], skip: new Map() };
const packed = packNear(near, g, undefined, kit.skip);
// The visitor's frame is the nearest district's axes; the look direction is given in the asked district's.
const first = near[0].district, dotv = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// The hubs and trenches round the visitor, on the same frame.
const hubs = packHubs(g, place, first.e1, first.e2);
const toward = has('hub') ? (() => { const [x, y] = hubs.frame.place(hub.direction); return Math.atan2(y, x); })() : null;
const spin = Math.atan2(dotv(district.e1, first.e2), dotv(district.e1, first.e1));
const look = streetDir ? Math.atan2(dotv(streetDir, first.e2), dotv(streetDir, first.e1)) + Number(arg('turn', 0)) : toward ?? yaw + spin;
const toGrid = (_, v) => v;
const eye = [0, 0, alt];
const fwd = [Math.cos(look) * Math.cos(pitch), Math.sin(look) * Math.cos(pitch), Math.sin(pitch)], right = [Math.sin(look), -Math.cos(look), 0];
const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
// The sun by the hour: up at 6, down at 18, highest at noon; below the horizon the city is lit by itself.
const sun = (() => { const a = (hour - 6) / 12 * Math.PI, v = [Math.cos(a) * 0.8, 0.35, Math.sin(a)], l = Math.hypot(...v); return v.map((x) => x / l); })();

// --wet 0..1: how wet the streets are (after rain); --ss N draws N x N rays a pixel; --flat leaves out the
// mirrors (the second walk along a reflected ray) for a cheaper look at form.
const wet = Number(arg('wet', hour >= 19 || hour < 6 ? 0.75 : 0)), ss = Math.max(1, Math.round(Number(arg('ss', 1)))), mirror = has('flat') ? 0 : 1;
const RW = W * ss, RH = H * ss;
const homes = litShare(hour, true), offices = litShare(hour, false);
// The city's light on its own air at night: what its lit windows and lamps send up, scattered back.
const nightness = Math.min(1, Math.max(0, (0.1 - sun[2]) / 0.25));
const glow = [1, 0.72, 0.5].map((c) => c * (0.6 + (homes + offices)) * 4.5e-5 * nightness);
const exposure = Number(arg('exposure', exposureOf(sun[2])));

const heroes = kit.heroes.length > 0;
const frag = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${heroes ? '#define CS_HEROES' : ''}
${cityWalkGLSL(near.length)}
${cityFarGLSL()}
${cityShadeGLSL(near.length)}
${heroes ? cityHeroGLSL() : ''}
uniform vec3 uEye, uFwd, uRight, uUp; uniform vec2 uTan; uniform float uExposure;
out vec4 o;
void main() {
  vec2 uv = (gl_FragCoord.xy / vec2(${RW}., ${RH}.)) * 2. - 1.;
  vec3 d = normalize(uFwd + uRight * uv.x * uTan.x + uUp * uv.y * uTan.y);
  float dist;
  vec3 col = csShade(uEye, d, dist);
  o = vec4(max(col, 0.) * uExposure, 1.);
}`;
// The film: the frame's rays averaged to pixels, a little bloom from what is brighter than white, ACES, a
// faint vignette and grain, sRGB.
const post = `#version 300 es
precision highp float;
uniform sampler2D uHdr, uBright; uniform vec2 uSize; uniform float uSs;
out vec4 o;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = vec3(0.);
  for (int j = 0; j < ${ss}; j++) for (int i = 0; i < ${ss}; i++) c += texelFetch(uHdr, ivec2(gl_FragCoord.xy) * ${ss} + ivec2(i, j), 0).rgb;
  c /= float(${ss * ss});
  vec3 b = vec3(0.); float wsum = 0.;
  for (int l = 1; l < 7; l++) { float w = 1. / float(l); b += textureLod(uBright, uv, float(l) + log2(uSs)).rgb * w; wsum += w; }
  c += b / wsum * .22;
  vec2 q = uv - .5; c *= 1. - .22 * dot(q, q) * 2.;
  vec3 m = pow(aces(c), vec3(1. / 2.2));
  m += (h(gl_FragCoord.xy) - .5) * .012;
  o = vec4(m, 1.);
}`;
// What is brighter than white, for the bloom: only light sources and their glints reach it, held to a
// ceiling so a sunlit limb or the sun's disc blooms as a glow and not as the bloom's own coarse texels.
const bright = `#version 300 es
precision highp float;
uniform sampler2D uHdr; out vec4 o;
void main() { vec3 c = texelFetch(uHdr, ivec2(gl_FragCoord.xy), 0).rgb; o = vec4(min(max(c - 1.4, 0.), 6.), 1.); }`;

// The kit: its models read and flattened here, served to the page from http://kit.local/.
const sizes = Object.fromEntries(KIT.map((m) => [m.id, m]));
const kitData = heroes ? await loadKit('public/astra/city/kit', [...new Set(kit.heroes.map((h) => h.model))]) : null;
const kitBox = heroBounds(kit.heroes, sizes), kitRange = kitBox.half + kitBox.top + 200, kitSun = heroSun(sun, kitBox.centre, kitBox.half, kitRange);
const tanXY = [Math.tan(45 * Math.PI / 360) * W / H, Math.tan(45 * Math.PI / 360)];
const kitDraw = heroes ? {
  shaders: { vert: HERO_VERT, frag: HERO_FRAG, glass: HERO_GLASS_FRAG, sunVert: HERO_SUN_VERT, sunFrag: HERO_SUN_FRAG },
  kit: kitData.manifest, heroes: kit.heroes.map((h) => ({ model: h.model, matrix: h.matrix, district: h.district })),
  cam: heroCamera(eye, fwd, right, up, tanXY), eye, sun: kitSun.matrix, size: [RW, RH], texMax: Number(arg('kit-tex', 0)),
} : null;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage({ viewport: { width: W, height: H } });
await tab.route('http://kit.local/**', (route) => route.fulfill({ status: 200, body: kitData.files.get(route.request().url()), headers: { 'access-control-allow-origin': '*' } }));
await tab.setContent(`<!doctype html><body style="margin:0"><canvas id="c" width="${W}" height="${H}"></canvas>`);
if (heroes) await tab.addScriptTag({ content: `globalThis.drawKit = ${drawKit.toString()};` });
const result = await tab.evaluate(async ({ frag, post, bright, packed, u, W, H, RW, RH, ss, kitDraw, kitBias }) => {
  const gl = globalThis.document.getElementById('c').getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const vert = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
  const program = (src) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vert)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const prog = program(frag);
  gl.useProgram(prog);
  const tex = (unit, [w, h], data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, new Float32Array(data)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); };
  tex(0, packed.dirSize, packed.dir); tex(1, packed.lotsSize, packed.lots);
  const loc = (n) => gl.getUniformLocation(prog, n);
  gl.uniform1i(loc('uCtDir'), 0); gl.uniform1i(loc('uCtLots'), 1);
  const sizes = { uCfNs: 1, uCfRadius: 1, uCfFloor: 1, uCfCapital: 4, uCtGrid: 4, uCtRange: 4, uCtCut: 2, uCtDirSize: 4, uCtTurn: 4, uCtAt: 2, uCtStack: 4, uCtShaft: 2, uCtLook: 4, uCtHub: 4, uCtHubB: 4, uCtTrench: 4, uCtTrenchW: 4, uCtLanes: 1, uCtTime: 1, uCsLit: 4, uCsMirror: 1, uCsPixel: 1, uCsRise: 1, uExposure: 1 };
  for (const [k, v] of Object.entries(u)) { if (k === 'uCtSeed' || k === 'uCfSeed') gl.uniform1uiv(loc(k), v); else gl[`uniform${sizes[k] || v.length}fv`](loc(k), v); }
  // The kit first: its G-buffer, its glass and its view from the sun, read by the march on units 4 to 10.
  let kitMs = 0;
  if (kitDraw) {
    const k0 = performance.now(), maps = await globalThis.drawKit(gl, kitDraw);
    kitMs = performance.now() - k0;
    gl.useProgram(prog);
    ['uHg0', 'uHg1', 'uHg2', 'uHg3', 'uHgGlassN', 'uHgGlassT', 'uHgSun'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, maps[i]); gl.uniform1i(loc(n), 4 + i); });
    gl.uniformMatrix4fv(loc('uHgSunMat'), false, kitDraw.sun); gl.uniform2fv(loc('uHgSunBias'), kitBias);
  }
  // The frame, drawn in strips so no one draw runs too long, into a float target.
  const target = (w, h, mips) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, fb }; };
  gl.activeTexture(gl.TEXTURE2);
  const hdr = target(RW, RH, 1);
  gl.viewport(0, 0, RW, RH); gl.enable(gl.SCISSOR_TEST);
  const t0 = performance.now(), strip = Math.max(8, Math.floor(RH / 24));
  for (let y = 0; y < RH; y += strip) { gl.scissor(0, y, RW, Math.min(strip, RH - y)); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); await new Promise((r) => setTimeout(r, 0)); }
  gl.disable(gl.SCISSOR_TEST);
  const ms = performance.now() - t0;
  // The bright part, with its mip chain for the bloom.
  const mips = Math.floor(Math.log2(Math.max(RW, RH))) + 1;
  gl.activeTexture(gl.TEXTURE3);
  const hi = target(RW, RH, mips);
  const pb = program(bright); gl.useProgram(pb);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hdr.t);
  gl.uniform1i(gl.getUniformLocation(pb, 'uHdr'), 2);
  gl.bindFramebuffer(gl.FRAMEBUFFER, hi.fb); gl.viewport(0, 0, RW, RH); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, hi.t); gl.generateMipmap(gl.TEXTURE_2D);
  const pp = program(post); gl.useProgram(pp);
  gl.uniform1i(gl.getUniformLocation(pp, 'uHdr'), 2); gl.uniform1i(gl.getUniformLocation(pp, 'uBright'), 3);
  gl.uniform2f(gl.getUniformLocation(pp, 'uSize'), W, H); gl.uniform1f(gl.getUniformLocation(pp, 'uSs'), ss);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
  return { url: globalThis.document.getElementById('c').toDataURL('image/png'), ms, kitMs };
}, { frag, post, bright, packed: { ...packed, dir: Array.from(packed.dir), lots: Array.from(packed.lots) }, W, H, RW, RH, ss, kitDraw, kitBias: [0.4 * kitSun.metre, 0.25], u: {
  ...packed.uniforms, ...hubs.uniforms, ...farUniforms(g), uCsEyeDir: place, uCsE1: hubs.frame.e1, uCsE2: hubs.frame.e2, uCtLanes: [g.profile.skylanes ? 1 : 0], uCtTime: [time], uEye: toGrid(district, eye), uFwd: toGrid(district, fwd), uRight: toGrid(district, right), uUp: toGrid(district, up),
  uCsSun: toGrid(district, sun), uCsLit: [homes, offices, wet, time], uCsGlow: glow, uCsMirror: [mirror], uCsPixel: [2 * Math.tan(45 * Math.PI / 360) / RH], uCsRise: [rise], uExposure: [exposure],
  uTan: tanXY,
} });
await browser.close();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(result.url.split(',')[1], 'base64'));
console.log(`${out}: ${hubs.hubs.length} hubs (${hubs.hubs.filter((h) => h.megatower).length} megatowers), ${hubs.trenches.length} trenches; ${near.length} districts round a ${district.kind} one (${near.map((n) => n.district.kind).join(', ')}), ${packed.count} rows, ${(packed.lots.byteLength / 1048576).toFixed(1)} MB, ${W} x ${H} at ${ss} x ${ss}, hour ${hour}, wet ${wet}, exposure ${exposure.toFixed(2)}, drawn in ${result.ms.toFixed(0)} ms (software GL)${heroes ? `; the kit: ${kit.heroes.length} buildings (${Object.entries(kit.heroes.reduce((o, h) => ({ ...o, [h.model]: (o[h.model] ?? 0) + 1 }), {})).map(([m, n]) => `${n} ${m}`).join(', ')}) on ${kit.heroes.reduce((n, h) => n + h.lots.length, 0)} lots, drawn in ${result.kitMs.toFixed(0)} ms` : ''}`);
