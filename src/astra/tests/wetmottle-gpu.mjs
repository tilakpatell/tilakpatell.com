// Manual check, not in npm test (needs Chromium): node src/astra/tests/thaw-gpu.mjs
// The shader's wmMottle against the CPU's wetmottle.js at random ground-anchored points, wetness, scan heights,
// slopes, smoothness and footprints, across the tile coordinate's whole wrap. Fails (exit 1) over 0.01.
const S = new URL('../surface/', import.meta.url).href;
const { mottleGLSL, mottleAt } = await import(S + 'wetmottle.js');
const { groundNoiseGLSL } = await import(S + 'groundnoise.js');
const { chromium } = await import('playwright-core');

let s = 11;
const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
const cases = Array.from({ length: 400 }, () => {
  const p = [rnd() * 4096, rnd() * 4096, rnd() * 4096].map(Math.fround), wet = rnd(), scan = rnd(), steep = rnd() * 1.5, smoothness = rnd(), foot = rnd() < 0.5 ? rnd() * 0.3 : rnd() * 20;
  return { p, a: [wet, scan, steep, smoothness], foot, want: mottleAt(wet, p, scan, steep, smoothness, foot) };
});
const frag = `#version 300 es
precision highp float;precision highp int;
${groundNoiseGLSL}${mottleGLSL}
uniform vec3 P;uniform vec4 A;uniform float F;
out vec4 o;
void main(){o=vec4(wmMottle(A.x,P,A.y,A.z,A.w,F),0.,1.);}`;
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
    gl.uniform3fv(at('P'), k.p); gl.uniform4fv(at('A'), k.a); gl.uniform1f(at('F'), k.foot);
    gl.drawArrays(gl.POINTS, 0, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, buf); out.push([...buf]);
  }
  return out;
}, { frag, cases });
await b.close();
let worst = 0;
cases.forEach((k, i) => {
  const w = k.want, g = got[i];
  worst = Math.max(worst, Math.abs(g[0] - w.water), Math.abs(g[1] - w.film));
});
console.log(`wet mottle, shader against CPU over ${cases.length} points: worst ${worst.toFixed(4)}`);
process.exit(worst > 0.01 ? 1 : 0);
