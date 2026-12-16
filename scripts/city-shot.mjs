// One generated district drawn by the shader's own walk (src/astra/city/glsl.js) in a headless browser:
// the lane's check of the walk as a picture, before it is inside Astra's march. It shades with a sun,
// a second walk for the shadow, a sky, haze and a window pattern filtered to its mean; it has no real
// materials and no Astra air, so it is a check of form, light and filtering, never a proof frame.
//   node scripts/city-shot.mjs --kind core --rise 1 --alt 900 --pitch -0.42 --yaw 0.6 --hour 13 --size 1280x720 --out lab/city-look/shot.png
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';
import { gridOf } from '../src/astra/city/city.js';
import { districtAt, hubAt } from '../src/astra/city/districts.js';
import { cityWalkGLSL } from '../src/astra/city/glsl.js';
import { unit } from '../src/astra/city/hash.js';
import { cubePoint } from '../src/astra/city/lattice.js';
import { litShare } from '../src/astra/city/lights.js';
import { packDistrict, toGrid } from '../src/astra/city/pack.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const [W, H] = arg('size', '1280x720').split('x').map(Number);
const rise = Number(arg('rise', 1)), alt = Number(arg('alt', 900)), pitch = Number(arg('pitch', -0.42)), yaw = Number(arg('yaw', 0.6)), back = Number(arg('back', 1500));
const want = arg('kind', 'core'), hour = Number(arg('hour', 13)), out = arg('out', 'lab/city-look/shot.png');
const g = gridOf({ extent: 'planet', seed: Number(arg('seed', 7)), age: 0.7, rise }, 6120);
let district = null;
for (let i = 3; i < 60 && !district; i++) for (let j = 3; j < 60 && !district; j++) {
  const h = hubAt(cubePoint(5, i, j, g.ns), g); if (!h) continue;
  for (let k = 0; k < 400 && !district; k++) { const d = h.direction.map((x, n) => x + (unit(k, n, 5) - 0.5) * 0.004), l = Math.hypot(...d), at = districtAt(d.map((x) => x / l), g).district; if (at.kind === want && at.pattern) district = at; }
}
if (!district) { console.error(`no ${want} district found`); process.exit(2); }
const packed = packDistrict(district, g);
const eye = [-Math.cos(yaw) * back, -Math.sin(yaw) * back, alt];
const fwd = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], right = [Math.sin(yaw), -Math.cos(yaw), 0];
const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
// The sun by the hour: up at 6, down at 18, highest at noon; below the horizon the city is lit by itself.
const day = Math.sin((hour - 6) / 12 * Math.PI), sunUp = Math.max(day, -0.3);
const sun = (() => { const a = (hour - 6) / 12 * Math.PI, v = [Math.cos(a) * 0.8, 0.35, Math.max(0.02, Math.sin(a))], l = Math.hypot(...v); return v.map((x) => x / l); })();

const frag = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${cityWalkGLSL}
uniform vec3 uEye, uFwd, uRight, uUp, uSun; uniform vec2 uTan; uniform vec4 uLight; // sun strength, lit share homes, lit share offices, homes
uniform float uHalf;
out vec4 o;
uint mixu(uint h) { h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
float hash3(float a, float b, float c) { uint h = mixu(uint(a * 16777216.) ^ 0x9e3779b9u); h = mixu(h ^ uint(int(b))) + 0x85ebca6bu; h = mixu(h ^ uint(int(c))); return float(h >> 8) / 16777216.; }
vec3 sky(vec3 d) {
  float up = max(d.z, 0.), dayness = clamp(uLight.x, 0., 1.);
  vec3 zen = mix(vec3(.012, .016, .03), vec3(.16, .32, .68), dayness), hor = mix(vec3(.05, .045, .05), vec3(.62, .7, .8), dayness);
  vec3 warm = vec3(1., .55, .25) * (1. - dayness) * smoothstep(-.2, .35, uLight.x + .25) * pow(max(dot(normalize(d.xy + 1e-5), normalize(uSun.xy)), 0.), 3.) * (1. - up) * .5;
  return mix(hor, zen, pow(up, .45)) + warm + vec3(1., .9, .75) * 6. * dayness * pow(max(dot(d, uSun), 0.), 900.);
}
float wide(float n) { return mod(n, uCtRange.x) == 0. ? uCtGrid.w : uCtGrid.z; }
float weight(float periods) { float x = clamp((periods - .25) / .5, 0., 1.); return x * x * (3. - 2. * x); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec2 uv = (gl_FragCoord.xy / vec2(${W}., ${H}.)) * 2. - 1.;
  vec3 d = normalize(uFwd + uRight * uv.x * uTan.x + uUp * uv.y * uTan.y);
  float t = ctWalk(uEye, d, 9000.);
  vec3 n = ctNormal; vec4 lot = ctLot;
  float tg = d.z < 0. ? -uEye.z / d.z : -1.;
  vec3 sunCol = vec3(1., .96, .9) * 3. * max(uLight.x, 0.), skyAmb = sky(vec3(0., 0., 1.)) * .9 + sky(vec3(1., 0., .1)) * .3;
  vec3 col; float dist;
  bool built = t >= 0. && (tg < 0. || t < tg);
  if (built) {
    dist = t; vec3 p = uEye + d * t;
    float tint = .8 + .4 * hash3(lot.x, 1., 0.), glassy = step(hash3(lot.x, 2., 0.), .45);
    vec3 warmth = mix(vec3(1., .97, .92), vec3(.92, .97, 1.), hash3(lot.x, 3., 0.));
    vec3 albedo; float emit = 0.; vec3 emitCol = vec3(0.); float rough = .8; vec3 refl = vec3(0.); float fres = 0.;
    float shade = 1.;
    if (n.z > .5) {
      // A roof: gravel and plant, darker, with units by a hash of 4 m cells.
      vec2 c = floor(p.xy / 4.);
      float plant = step(.9, hash3(lot.x, c.x, c.y)) * (1. - weight(max(fwidth(p.x), fwidth(p.y)) / 4.));
      albedo = mix(vec3(.2, .2, .21), vec3(.34, .34, .33), plant) * tint;
    } else {
      float along = abs(n.x) > abs(n.y) ? p.y : p.x;
      float storey = max(2.8, (lot.y - 5.) / max(lot.z - 1., 1.));
      float fy = (p.z - 5.) / storey, fx = along / 3.2;
      float bay = floor(fx), fl = floor(fy);
      vec2 f = vec2(fract(fx), fract(fy));
      float wshare = mix(.52, .84, glassy), hshare = mix(.5, .72, glassy);
      float mask = step(abs(f.x - .5), wshare * .5) * step(abs(f.y - .52), hshare * .5) * step(5., p.z);
      float meanMask = wshare * hshare * step(5., p.z);
      float w = weight(max(fwidth(fx), fwidth(fy)));
      float glass = mix(mask, meanMask, w);
      // Lit windows: a hash a window; far off, their share.
      float share = mix(uLight.z, uLight.y, step(hash3(lot.x, 4., 0.), uLight.w));
      float litNear = step(hash3(lot.x, bay + 4096. * step(.5, abs(n.x)), fl), share);
      float lit = mix(mask * litNear, meanMask * share, w);
      vec3 lamp = mix(vec3(1., .72, .42), vec3(.86, .93, 1.), hash3(lot.x, bay, fl + 77.));
      lamp = mix(lamp, vec3(1., .82, .6), w);
      emit = lit * (1. - clamp(uLight.x * 3., 0., .92)); emitCol = lamp * .55;
      vec3 wall = mix(vec3(.46, .44, .41), vec3(.3, .32, .34), glassy) * tint * warmth;
      // Wear by cause: streaks under each sill, a dirtier foot, soot toward the top of old walls.
      float streak = (1. - w) * .16 * step(hash3(lot.x, floor(along / .6), 9.), .3) * (1. - f.y);
      wall *= (1. - streak) * (.82 + .18 * smoothstep(0., 14., p.z));
      albedo = mix(wall, vec3(.02, .025, .03), glass);
      vec3 r = reflect(d, n);
      fres = glass * (.04 + .96 * pow(1. - max(dot(-d, n), 0.), 5.));
      refl = sky(normalize(vec3(r.xy, abs(r.z))));
      // A canyon wall sees less sky the deeper it is.
      shade = mix(.35, 1., smoothstep(0., 1., p.z / max(lot.w, 1.)));
    }
    float nl = max(dot(n, uSun), 0.), s = 1.;
    if (nl > 0. && uLight.x > 0.) { vec3 q = p + n * .05; vec3 keepN = ctNormal; s = ctWalk(q, uSun, 2500.) >= 0. ? 0. : 1.; ctNormal = keepN; }
    col = albedo * (sunCol * nl * s + skyAmb * shade * (n.z > .5 ? 1. : .55)) + refl * fres + emitCol * emit;
  } else if (tg > 0. && tg < 60000.) {
    dist = tg; vec3 p = uEye + d * tg;
    vec2 pitchv = uCtGrid.xy + uCtGrid.z, cell = floor(p.xy / pitchv), at = p.xy - cell * pitchv;
    float lo = min(min(at.x - wide(cell.x) * .5, pitchv.x - wide(cell.x + 1.) * .5 - at.x), min(at.y - wide(cell.y) * .5, pitchv.y - wide(cell.y + 1.) * .5 - at.y));
    bool inside = abs(p.x) < uHalf && abs(p.y) < uHalf;
    vec3 albedo = lo < 0. ? vec3(.085, .085, .09) : vec3(.2, .195, .19);
    vec2 a2 = cell - uCtRange.yz;
    if (lo >= 0. && a2.x >= 0. && a2.y >= 0. && a2.x < uCtDirSize.x && a2.y < uCtDirSize.y && texelFetch(uCtDir, ivec2(a2), 0).w > .5) albedo = vec3(.035, .055, .025);
    if (!inside) albedo = vec3(.13, .13, .135);
    float s = 1.;
    if (inside && uLight.x > 0.) s = ctWalk(p + vec3(0., 0., .05), uSun, 2500.) >= 0. ? 0. : 1.;
    // Street lamps: a pool of light every 30 m along a street, sodium.
    float lamps = 0.;
    if (inside && lo < 0.) { vec2 m = abs(fract(p.xy / 30.) - .5) * 30.; lamps = exp(-dot(m, m) / 40.) * (1. - clamp(uLight.x * 4., 0., 1.)); }
    float wl = weight(max(fwidth(p.x), fwidth(p.y)) / 30.);
    lamps = mix(lamps, .1 * (1. - clamp(uLight.x * 4., 0., 1.)) * (inside && lo < 0. ? 1. : 0.), wl);
    col = albedo * (sunCol * uSun.z * s + skyAmb * (inside ? .5 : 1.)) + vec3(1., .56, .16) * lamps * .9;
  } else { col = sky(d); dist = -1.; }
  if (dist > 0.) { float fog = 1. - exp(-dist / mix(22000., 14000., clamp(uLight.x, 0., 1.))); col = mix(col, sky(normalize(vec3(d.xy, .02))) * .9, fog); }
  o = vec4(pow(aces(col * .9), vec3(1. / 2.2)), 1.);
}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage({ viewport: { width: W, height: H } });
await tab.setContent(`<!doctype html><body style="margin:0"><canvas id="c" width="${W}" height="${H}"></canvas>`);
const result = await tab.evaluate(({ frag, packed, u, W, H }) => {
  const gl = globalThis.document.getElementById('c').getContext('webgl2', { preserveDrawingBuffer: true });
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const tex = (unit, [w, h], data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, new Float32Array(data)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); };
  tex(0, packed.dirSize, packed.dir); tex(1, packed.lotsSize, packed.lots);
  const loc = (n) => gl.getUniformLocation(prog, n);
  gl.uniform1i(loc('uCtDir'), 0); gl.uniform1i(loc('uCtLots'), 1);
  for (const [k, v] of Object.entries(u)) { if (v.length === 1) gl.uniform1f(loc(k), v[0]); else gl[`uniform${v.length}fv`](loc(k), v); }
  gl.viewport(0, 0, W, H);
  const t0 = performance.now();
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
  const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return { url: globalThis.document.getElementById('c').toDataURL('image/png'), ms: performance.now() - t0 };
}, { frag, packed: { ...packed, dir: Array.from(packed.dir), lots: Array.from(packed.lots) }, W, H, u: {
  ...packed.uniforms, uEye: toGrid(district, eye), uFwd: toGrid(district, fwd), uRight: toGrid(district, right), uUp: toGrid(district, up), uSun: toGrid(district, sun),
  uTan: [Math.tan(45 * Math.PI / 360) * W / H, Math.tan(45 * Math.PI / 360)], uLight: [sunUp, litShare(hour, true), litShare(hour, false), district.law.homes ? 0.85 : 0.15], uHalf: [Math.min(district.width, district.depth) / 2],
} });
await browser.close();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(result.url.split(',')[1], 'base64'));
console.log(`${out}: a ${district.kind} district, ${packed.count} lots, ${W} x ${H}, hour ${hour}, drawn in ${result.ms.toFixed(0)} ms (software GL)`);
