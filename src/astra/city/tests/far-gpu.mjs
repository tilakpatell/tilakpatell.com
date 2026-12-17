// By hand (it needs Chromium): the city's far twin (far.js) against the rules
// (districts.js, city.js), direction for direction: the district's kind, its
// value, and whether the place is a hub's basin or a trench.
//   node src/astra/city/tests/far-gpu.mjs
// Fails when more than one direction in a thousand disagrees on its kind (a
// direction within a float's width of a border may fall either side).
import { chromium } from 'playwright-core';
import { cityAt } from '../city.js';
import { KINDS, districtAt, gridOf } from '../districts.js';
import { cityFarGLSL, farUniforms } from '../far.js';
import { districtOf } from '../ground.js';
import { cityWalkGLSL } from '../glsl.js';

const N = 256; // N x N directions a world
const worlds = [
  gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 1 }, 6120),
  gridOf({ extent: 'planet', seed: 1234, floor: 0.4, rise: 1, capital: { direction: [0.6, 0.48, 0.64] } }, 3400),
];
const frag = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${cityWalkGLSL(1)}
${cityFarGLSL()}
uniform vec3 uCentre, uA, uB; uniform float uSpan;
out vec4 o;
void main() {
  vec2 uv = (gl_FragCoord.xy / ${N}.) * 2. - 1.;
  vec3 d = normalize(uCentre + (uA * uv.x + uB * uv.y) * uSpan);
  CfDistrict r = cfDistrict(d);
  CfGround q = cfDistrictOf(d);
  // kind, value, on, and the ground's slope limit with the trench's depth folded in (each checked apart below).
  o = vec4(float(r.kind), r.value, r.on, q.plateSlopeMax + q.depth * 10.);
}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
await tab.setContent(`<!doctype html><canvas id="c" width="${N}" height="${N}"></canvas>`);
let rays = 0, bad = 0, valueOff = 0, onOff = 0, groundOff = 0;
const seen = new Set();
for (const g of worlds) for (const [centre, span] of [[[0.3, 0.9, 0.31], 0.08], [[-0.7, 0.1, 0.7], 0.02], [[0.57, 0.57, -0.59], 0.3], [g.capital ? g.capital.direction : [0, 0, 1], 0.03]]) {
  const l = Math.hypot(...centre), c = centre.map((x) => x / l), a0 = Math.abs(c[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let a = [c[1] * a0[2] - c[2] * a0[1], c[2] * a0[0] - c[0] * a0[2], c[0] * a0[1] - c[1] * a0[0]]; const la = Math.hypot(...a); a = a.map((x) => x / la);
  const b = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]];
  const px = await tab.evaluate(({ frag, u, N }) => {
    const gl = document.getElementById('c').getContext('webgl2');
    gl.getExtension('EXT_color_buffer_float');
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const loc = (n) => gl.getUniformLocation(prog, n);
    gl.uniform1ui(loc('uCfSeed'), u.uCfSeed[0]); gl.uniform1f(loc('uCfNs'), u.uCfNs[0]); gl.uniform1f(loc('uCfRadius'), u.uCfRadius[0]); gl.uniform1f(loc('uCfFloor'), u.uCfFloor[0]); gl.uniform4fv(loc('uCfCapital'), u.uCfCapital);
    gl.uniform3fv(loc('uCentre'), u.c); gl.uniform3fv(loc('uA'), u.a); gl.uniform3fv(loc('uB'), u.b); gl.uniform1f(loc('uSpan'), u.span);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, N, N); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const out = new Float32Array(N * N * 4); gl.readPixels(0, 0, N, N, gl.RGBA, gl.FLOAT, out);
    return Array.from(out);
  }, { frag, N, u: { ...farUniforms(g), c, a, b, span } });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (2 * (i + 0.5) / N - 1) * span, v = (2 * (j + 0.5) / N - 1) * span, dd = c.map((x, n) => x + a[n] * u + b[n] * v), ld = Math.hypot(...dd), d = dd.map((x) => x / ld);
    const at = (j * N + i) * 4, kind = px[at], value = px[at + 1], on = px[at + 2];
    const city = cityAt(d, g), district = districtAt(d, g).district;
    const want = city?.kind === 'hub' ? 1 : city?.kind === 'trench' ? 2 : -1;
    rays++; seen.add(district.kind);
    if (want !== on) onOff++;
    if (KINDS[kind] !== district.kind) bad++;
    if (Math.abs(value - district.value) > 1e-3) valueOff++;
    const want2 = districtOf(d, g);
    if (Math.abs(px[at + 3] - (want2.plateSlopeMax + want2.depth * 10)) > 0.05) groundOff++;
  }
}
await browser.close();
console.log(`${rays} directions over ${worlds.length} worlds (kinds seen: ${[...seen].join(', ')}): ${bad} differ in kind, ${valueOff} in value, ${onOff} in basin or trench, ${groundOff} in districtOf's ground`);
if (bad > rays / 1000 || valueOff > rays / 1000 || onOff > rays / 1000 || groundOff > rays / 1000) { console.error('the far twin and the rules disagree'); process.exit(1); }
