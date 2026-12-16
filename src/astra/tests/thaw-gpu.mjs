// Manual check, not in npm test (needs Chromium): node src/astra/tests/thaw-gpu.mjs
// The shader's twThaw and twNoise against the CPU's thaw.js at random ground-anchored points, depths, scan
// heights, sun turns and footprints, across the tile coordinate's whole wrap. Fails (exit 1) over 0.01.
const S = new URL('../surface/', import.meta.url).href;
const { thawGLSL, thawShare, noiseAt } = await import(S + 'thaw.js');
const { groundNoiseGLSL } = await import(S + 'groundnoise.js');
const { chromium } = await import('playwright-core');

let s = 11;
const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
const cases = Array.from({ length: 400 }, () => {
  const p = [rnd() * 4096, rnd() * 4096, rnd() * 4096].map(Math.fround), depth = rnd(), scan = rnd(), sunward = rnd() * 2 - 1, foot = rnd() < 0.5 ? rnd() * 0.2 : rnd() * 20;
  return { p, depth, scan, sunward, foot, share: thawShare(depth, p, scan, sunward, foot), noise: noiseAt(p) };
});
const frag = `#version 300 es
precision highp float;precision highp int;
${groundNoiseGLSL}${thawGLSL}
uniform vec3 P;uniform vec4 A;
out vec4 o;
void main(){o=vec4(twThaw(A.x,P,A.y,A.z,A.w),twNoise(P),0.,1.);}`;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage();
const got = await page.evaluate(({ frag, cases }) => {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const gl = c.getContext('webgl2'); gl.getExtension('EXT_color_buffer_float');
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, `#version 300 es
void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}`));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  const fb = gl.createFramebuffer(), rt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, rt);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0);
  gl.viewport(0, 0, 1, 1);
  const at = (k) => gl.getUniformLocation(pr, k), buf = new Float32Array(4), out = [];
  for (const k of cases) {
    gl.uniform3fv(at('P'), k.p); gl.uniform4f(at('A'), k.depth, k.scan, k.sunward, k.foot);
    gl.drawArrays(gl.POINTS, 0, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, buf); out.push([buf[0], buf[1]]);
  }
  return out;
}, { frag, cases });
await b.close();
let share = 0, noise = 0;
cases.forEach((k, i) => { share = Math.max(share, Math.abs(got[i][0] - k.share)); noise = Math.max(noise, Math.abs(got[i][1] - k.noise)); });
console.log(`thaw, shader against CPU over ${cases.length} points: share ${share.toFixed(4)}, noise ${noise.toFixed(4)}`);
process.exit(share > 0.01 || noise > 0.01 ? 1 : 0);
