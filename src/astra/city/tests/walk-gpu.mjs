// By hand (it needs Chromium): the shader's walk through a district's lot table
// against walk.js's castDistrict, ray for ray.
//   node src/astra/city/tests/walk-gpu.mjs
// Draws W x H rays a district into a float target, reads back t and the roof
// met, and fails when the two disagree on more than one ray in a thousand (a
// ray that grazes an edge may fall either side in 32-bit floats).
import { chromium } from 'playwright-core';
import { gridOf } from '../city.js';
import { districtAt } from '../districts.js';
import { cityWalkGLSL } from '../glsl.js';
import { packDistrict, toGrid } from '../pack.js';
import { castDistrict } from '../walk.js';
import { shaftIn } from '../city.js';

const W = 192, H = 108, REACH = 5000;
// A vertical city: levels of 150 m, shafts, lanes. (A city with one ground is the same walk with the stack empty.)
const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 2, levels: 150, shafts: true, skylanes: true }, 6120);
const TIME = 3.7;
// Built districts: three kinds, one of them with an avenue.
const found = [];
let s = 5;
const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
for (let k = 0; k < 400000 && found.length < 5; k++) {
  const z = 2 * r() - 1, a = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z), d = districtAt([q * Math.cos(a), z, q * Math.sin(a)], g).district;
  if (!d.pattern || found.includes(d)) continue;
  const avenue = d.pattern.diagonal !== null, shaft = !!shaftIn(d, g);
  if (found.length === 4 && !shaft) continue;
  if (found.length < 4 && found.some((f) => f.kind === d.kind) && !(avenue && !found.some((f) => f.pattern.diagonal !== null))) continue;
  found.push(d);
}

const page = `<!doctype html><canvas id="c" width="${W}" height="${H}"></canvas>`;
const frag = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${cityWalkGLSL(1)}
uniform vec3 uEye, uFwd, uRight, uUp; uniform vec2 uTan;
out vec4 o;
void main() {
  vec2 uv = (gl_FragCoord.xy / vec2(${W}., ${H}.)) * 2. - 1.;
  vec3 d = normalize(uFwd + uRight * uv.x * uTan.x + uUp * uv.y * uTan.y);
  ctLanes = vec2(0.);
  float t = ctWalk(uEye, d, ${REACH}., 0);
  o = vec4(t, t < 0. ? 0. : ctLot.w, ctLanes.x + ctLanes.y, t < 0. ? -1. : ctKind);
}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
await tab.setContent(page);
let bad = 0, rays = 0, hits = 0;
for (const district of found) {
  const packed = packDistrict(district, g);
  const sh = shaftIn(district, g);
  // Over the shaft when there is one, looking down into it; else across the district and into its canyons.
  const yaw = 0.7, pitch = sh ? -0.75 : -0.38, eye = sh ? [sh.x - 500, sh.y - 420, 380] : [-900, -700, 420];
  const fwd = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], right = [Math.sin(yaw), -Math.cos(yaw), 0];
  const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  const tan = [Math.tan(0.4) * W / H, Math.tan(0.4)];
  const out = await tab.evaluate(async ({ frag, packed, cam, W, H }) => {
    const gl = document.getElementById('c').getContext('webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) return { error: 'no float targets' };
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const tex = (unit, [w, h], data) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, new Float32Array(data)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); };
    tex(0, packed.dirSize, packed.dir); tex(1, packed.lotsSize, packed.lots);
    const u = (n) => gl.getUniformLocation(prog, n);
    gl.uniform1i(u('uCtDir'), 0); gl.uniform1i(u('uCtLots'), 1);
    gl.uniform4fv(u('uCtGrid'), packed.uniforms.uCtGrid); gl.uniform4fv(u('uCtRange'), packed.uniforms.uCtRange);
    gl.uniform2fv(u('uCtCut'), packed.uniforms.uCtCut); gl.uniform4fv(u('uCtDirSize'), packed.uniforms.uCtDirSize);
    gl.uniform4fv(u('uCtStack'), packed.uniforms.uCtStack); gl.uniform2fv(u('uCtShaft'), packed.uniforms.uCtShaft); gl.uniform1uiv(u('uCtSeed'), packed.uniforms.uCtSeed);
    gl.uniform1f(u('uCtLanes'), 1); gl.uniform1f(u('uCtTime'), cam.time);
    for (const k of ['uEye', 'uFwd', 'uRight', 'uUp']) gl.uniform3fv(u(k), cam[k]);
    gl.uniform2fv(u('uTan'), cam.uTan);
    const target = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, target); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, W, H, 0, gl.RGBA, gl.FLOAT, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, W, H);
    const t0 = performance.now();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px);
    return { px: Array.from(px), ms: performance.now() - t0 };
  }, { frag, packed: { ...packed, dir: Array.from(packed.dir), lots: Array.from(packed.lots) }, cam: { uEye: toGrid(district, eye), uFwd: toGrid(district, fwd), uRight: toGrid(district, right), uUp: toGrid(district, up), uTan: tan, time: TIME }, W, H });
  if (out.error) { console.error(out.error); process.exit(2); }
  let wrong = 0, met = 0, kinds = { lot: 0, base: 0, bridge: 0, plant: 0 }, lit = 0, litOff = 0;
  const cache = new Map();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (2 * (i + 0.5) / W - 1) * tan[0], v = (2 * (j + 0.5) / H - 1) * tan[1];
    let d = [0, 1, 2].map((k) => fwd[k] + right[k] * u + up[k] * v); const l = Math.hypot(...d); d = d.map((x) => x / l);
    const light = { toward: 0, away: 0 };
    const cpu = castDistrict(district, g, eye, d, { reach: REACH, blocks: 96, cache, light, time: TIME }), at = (j * W + i) * 4, t = out.px[at], roof = out.px[at + 1], glow = out.px[at + 2];
    rays++;
    if (cpu) { met++; kinds[cpu.kind]++; }
    const sum = light.toward + light.away;
    if (sum > 1e-3) lit++;
    const same = cpu ? t >= 0 && Math.abs(t - cpu.t) <= 0.02 + 1e-4 * cpu.t && Math.abs(roof - cpu.roof) < 0.01 && out.px[at + 3] === ['lot', 'base', 'bridge', 'plant'].indexOf(cpu.kind) : t < 0;
    if (same && Math.abs(glow - sum) > 0.02 + 0.05 * sum) litOff++;
    if (!same) wrong++;
  }
  hits += met; bad += wrong + litOff;
  console.log(`${district.kind}${district.pattern.diagonal !== null ? ' with an avenue' : ''}: ${packed.count} lots in ${packed.dirSize[0]} x ${packed.dirSize[1]} blocks, ${(packed.lots.byteLength / 1048576).toFixed(1)} MB; ${sh ? ' with a shaft' : ''}; ${met} of ${W * H} rays meet something (${kinds.lot} a building, ${kinds.plant} a roof's plant, ${kinds.base} a block's solid, ${kinds.bridge} a bridge); ${lit} pass a lane's light; ${wrong} differ in what they meet, ${litOff} in light; drawn in ${out.ms.toFixed(0)} ms (software GL)`);
}
await browser.close();
console.log(`${rays} rays, ${hits} hits, ${bad} differ (${(100 * bad / rays).toFixed(3)} %)`);
if (bad > rays / 1000 || hits < rays / 4) { console.error('the shader walk and the rules disagree'); process.exit(1); }
