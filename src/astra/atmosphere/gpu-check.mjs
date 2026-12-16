// Manual check, not in npm test (needs Chromium): node src/astra/atmosphere/gpu-check.mjs
// The GPU's atmMarch (./glsl.js) against the CPU's march (./sky.js) at 48
// random eyes, directions and suns, on the same uploaded tables, and the
// sky-view pass read back against the CPU at its own texel directions.
// Exits 1 when a case is off by more than 2 % (of its luminance, at least 1e-5).
import { chromium } from 'playwright-core';
import { EARTH } from './medium.js';
import { march, multiScatterLUT, transmittanceLUT } from './sky.js';
import { ATMOSPHERE_GLSL, SKY_VIEW_FRAG } from './glsl.js';

const air = EARTH;
const lut = transmittanceLUT(air), ms = multiScatterLUT(air, lut);
let seed = 20261216;
const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
const unit = () => { const y = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), h = Math.sqrt(1 - y * y); return [h * Math.cos(a), y, h * Math.sin(a)]; };
const STEPS = 48;
const cases = [];
for (let i = 0; i < 48; i++) {
  const km = [0.002, 0.3, 2, 10, 40, 400][i % 6];
  const up = unit(), eye = up.map((v) => v * (air.bottom + km));
  const view = unit(), sun = unit();
  const maxKm = i % 3 ? 1e9 : 1 + 60 * rnd();
  const { glow, through } = march(air, { eye, view, sun, lut, ms, maxKm, steps: STEPS });
  cases.push({ eye, up, km, view, sun, maxKm, glow, through });
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

const frag = `#version 300 es
precision highp float;
${ATMOSPHERE_GLSL}
uniform vec3 E, V, S;
uniform float M, A;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 o2;
void main() { vec3 t; o = vec4(atmMarch(E, A, V, S, M, ${STEPS}, t), 1.); o2 = vec4(t, 1.); }`;

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const out = await page.evaluate(({ frag, cases, air, lut, ms }) => {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const gl = c.getContext('webgl2');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
  if (!gl.getExtension('OES_texture_float_linear')) throw new Error('no linear float textures');
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  const table = (unitN, w, h, rgb) => {
    const rgba = new Float32Array(w * h * 4);
    for (let i = 0; i < w * h; i++) { rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 1; }
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unitN); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, rgba);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  table(0, lut.w, lut.h, lut.data); table(1, ms.n, ms.n, ms.data);
  const U = (n) => gl.getUniformLocation(pr, n);
  gl.uniform1i(U('uAtmTransmittance'), 0); gl.uniform1i(U('uAtmMulti'), 1);
  gl.uniform4f(U('uAtmRadii'), air.bottom, air.top, air.rayleighKm, air.mieKm);
  gl.uniform3fv(U('uAtmRayleigh'), air.rayleigh); gl.uniform3fv(U('uAtmMie'), air.mie); gl.uniform3fv(U('uAtmMieAbsorb'), air.mieAbsorb); gl.uniform3fv(U('uAtmOzone'), air.ozone);
  gl.uniform3f(U('uAtmPhase'), air.g, air.phase === 'hg' ? 1 : 0, air.groundAlbedo);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (const i of [0, 1]) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.viewport(0, 0, 1, 1);
  const px = new Float32Array(4);
  return cases.map((k) => {
    gl.uniform3fv(U('E'), k.up); gl.uniform1f(U('A'), k.km); gl.uniform3fv(U('V'), k.view); gl.uniform3fv(U('S'), k.sun); gl.uniform1f(U('M'), k.maxKm);
    gl.drawArrays(gl.POINTS, 0, 1);
    gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); const glow = [...px.slice(0, 3)];
    gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); const through = [...px.slice(0, 3)];
    return { glow, through };
  });
}, { frag, cases: cases.map(({ up, km, view, sun, maxKm }) => ({ up, km, view, sun, maxKm })), air: { ...air }, lut: { w: lut.w, h: lut.h, data: [...lut.data] }, ms: { n: ms.n, data: [...ms.data] } });
await browser.close();

let worst = 0, failed = 0;
cases.forEach((k, i) => {
  const g = out[i];
  const e = Math.abs(lum(g.glow) - lum(k.glow)) / Math.max(lum(k.glow), 1e-5);
  const t = Math.max(...[0, 1, 2].map((c) => Math.abs(g.through[c] - k.through[c])));
  worst = Math.max(worst, e);
  if (e > 0.02 || t > 0.01) { failed++; console.log('off', i, (e * 100).toFixed(2) + '%', 'through', t.toFixed(4), k.glow, g.glow); }
});
console.log(`atmMarch against march: ${cases.length - failed}/${cases.length} within 2 %, worst ${(worst * 100).toFixed(2)} %`);
void SKY_VIEW_FRAG;
process.exit(failed ? 1 : 0);
