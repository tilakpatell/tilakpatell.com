// By hand (it needs Chromium): the city's adapter for Astra's march (astra.js's
// cityMarch, fed Astra's ray in planet radii) against the walk fed the same ray
// in the city's own frame (ctHit), ray for ray: the frame's turn and scale must
// lose nothing.
//   node src/astra/city/tests/astra-gpu.mjs
import { chromium } from 'playwright-core';
import { cityAstraGLSL, cityForAstra } from '../astra.js';
import { districtAt, gridOf, hubAt } from '../districts.js';
import { cubePoint } from '../lattice.js';

const W = 160, H = 90, ALT = 260;
const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 1 }, 6120);
let eye = null;
for (let i = 3; i < 40 && !eye; i++) { const h = hubAt(cubePoint(5, i, 9, g.ns), g); if (!h) continue; const d = h.direction.map((x, n) => x + (n === 0 ? 1 : 0) * 6000 / g.radius), l = Math.hypot(...d); if (districtAt(d.map((x) => x / l), g).district.pattern) eye = d.map((x) => x / l); }
const sun = [0.3, 0.5, 0.81].map((x) => x / Math.hypot(0.3, 0.5, 0.81));
const { packed, uniforms } = cityForAstra(g, eye, { altitude: ALT, sun });
const frag = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${cityAstraGLSL(9)}
uniform vec3 uRo; out vec4 o;
void main() {
  vec2 uv = (gl_FragCoord.xy / vec2(${W}., ${H}.)) * 2. - 1.;
  // A view in the city's frame, turned into Astra's planet frame for cityMarch.
  float yaw = uv.x * 1.2, pitch = -.08 + uv.y * .35;
  // Normalised: a software GL's sin and cos are good to about 1e-4, and the walk's t is along a unit ray.
  vec3 dc = normalize(vec3(cos(yaw) * cos(pitch), sin(yaw) * cos(pitch), sin(pitch)));
  vec3 rd = normalize(dc.x * uCaE1 + dc.y * uCaE2 + dc.z * uCaUp);
  float b = -dot(rd, uRo), h2 = dot(uRo + b * rd, uRo + b * rd), tHit = h2 < 1. && b > 0. ? b - sqrt(max(0., 1. - h2)) : 1.e8;
  float ta = cityMarch(uRo, rd, tHit);
  bool a = caMet;
  ctLanes = vec2(0.);
  float tc = ctHit(uCaEye, dc, 14000.);
  o = vec4(a ? ta * uCaMetres : -1., tc, tHit * uCaMetres, 0.);
}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
await tab.setContent(`<!doctype html><canvas id="c" width="${W}" height="${H}"></canvas>`);
const px = await tab.evaluate(({ frag, packed, u, W, H, ro }) => {
  const gl = document.getElementById('c').getContext('webgl2');
  gl.getExtension('EXT_color_buffer_float');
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
  const per = { uCtGrid: 4, uCtRange: 4, uCtCut: 2, uCtDirSize: 4, uCtTurn: 4, uCtAt: 2, uCtStack: 4, uCtShaft: 2, uCtLook: 4, uCtHub: 4, uCtHubB: 4, uCtTrench: 4, uCtTrenchW: 4, uCfCapital: 4 };
  for (const [k, v] of Object.entries(u)) { if (k === 'uCtSeed' || k === 'uCfSeed') gl.uniform1uiv(loc(k), v); else gl[`uniform${per[k] || v.length}fv`](loc(k), v); }
  gl.uniform3fv(loc('uRo'), ro);
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, W, H, 0, gl.RGBA, gl.FLOAT, null);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3);
  const out = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, out);
  return Array.from(out);
}, { frag, packed: { ...packed, dir: Array.from(packed.dir), lots: Array.from(packed.lots) }, u: uniforms, W, H, ro: eye.map((x) => x * (1 + ALT / g.radius)) });
await browser.close();
// The adapter must give the walk's hit wherever the walk meets something nearer than Astra's ground, and
// may give a far building only where the walk meets nothing there.
let rays = 0, both = 0, bad = 0, far = 0;
for (let i = 0; i < W * H; i++) {
  const ta = px[4 * i], tc = px[4 * i + 1], ground = px[4 * i + 2];
  rays++;
  const walk = tc >= 0 && tc < ground;
  if (walk) { if (ta >= 0 && Math.abs(ta - tc) <= 0.05 + 2e-5 * tc) both++; else bad++; } else if (ta >= 0) far++;
}
console.log(`${rays} rays: ${both} meet the near city both ways, ${far} meet a far building, ${bad} differ`);
if (bad > rays / 1000 || both < rays / 10) { console.error('the adapter and the walk disagree'); process.exit(1); }
