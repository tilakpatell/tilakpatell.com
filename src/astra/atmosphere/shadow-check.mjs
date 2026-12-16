// Manual check, not in npm test (needs Chromium): node src/astra/atmosphere/shadow-check.mjs
// The GPU's terrainSunAt (./terrainshadow.js's GLSL) against heightfieldShadow
// on a 129² field of ridges and a cone, under four suns: every texel drawn and
// compared. Exits 1 when more than 1 % of texels differ by over 0.05.
import { chromium } from 'playwright-core';
import { TERRAIN_SHADOW_GLSL, heightfieldShadow } from './terrainshadow.js';

const N = 129, CELL = 250, REACH = 30000;
const heights = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i - 64) * CELL, y = (j - 64) * CELL;
  heights[j * N + i] = 900 * Math.max(0, 1 - Math.abs(x - 4000 + 0.3 * y) / 600) + 1400 * Math.max(0, 1 - Math.hypot(x + 6000, y - 5000) / 2500) + 120 * Math.sin(x / 900) * Math.cos(y / 1300);
}
const suns = [[8, 10], [3, 200], [20, 95], [0.5, 300]].map(([el, az]) => {
  const e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
  return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
});
const cpu = suns.map((sun) => Array.from(heightfieldShadow({ heights, n: N, cellM: CELL, sun, reachM: REACH })));

const frag = `#version 300 es
precision highp float;
uniform sampler2D H;
uniform vec3 S;
out vec4 o;
${TERRAIN_SHADOW_GLSL}
void main() { vec2 t = vec2(1. / ${N}.); o = vec4(terrainSunAt(H, gl_FragCoord.xy * t, t, ${CELL}., S, ${REACH}.), 0., 0., 1.); }`;

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const gpu = await page.evaluate(({ frag, heights, suns, N }) => {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const gl = c.getContext('webgl2');
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, N, N, 0, gl.RED, gl.FLOAT, new Float32Array(heights));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform1i(gl.getUniformLocation(pr, 'H'), 0);
  const rt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, rt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, null);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.viewport(0, 0, N, N);
  return suns.map((s) => {
    gl.uniform3fv(gl.getUniformLocation(pr, 'S'), s);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Float32Array(N * N * 4); gl.readPixels(0, 0, N, N, gl.RGBA, gl.FLOAT, px);
    return Array.from({ length: N * N }, (_, i) => px[i * 4]);
  });
}, { frag, heights: Array.from(heights), suns, N });
await browser.close();

let bad = 0, shaded = 0;
suns.forEach((_, k) => cpu[k].forEach((v, i) => { if (Math.abs(v - gpu[k][i]) > 0.05) bad++; if (v < 0.5) shaded++; }));
const total = suns.length * N * N;
console.log(`terrainSunAt against heightfieldShadow: ${total - bad}/${total} texels within 0.05 (${shaded} in shadow on the CPU)`);
process.exit(bad > total * 0.01 || shaded === 0 ? 1 : 0);
