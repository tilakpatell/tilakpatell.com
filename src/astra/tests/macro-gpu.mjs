// Manual check, not in npm test (needs Chromium): node src/astra/tests/thaw-gpu.mjs
// The shader's mcMacro against the CPU's macro.js at random ground-anchored points, scan heights, moistures
// and footprints, across the tile coordinate's whole wrap. Fails (exit 1) over 0.01 in the tone, dryness,
// cavity or bare share (its sky share is the cavity's, scaled).
const S = new URL('../surface/', import.meta.url).href;
const { macroGLSL, macroAt } = await import(S + 'macro.js');
const { groundNoiseGLSL } = await import(S + 'groundnoise.js');
const { chromium } = await import('playwright-core');

let s = 11;
const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
const cases = Array.from({ length: 400 }, () => {
  const p = [rnd() * 4096, rnd() * 4096, rnd() * 4096].map(Math.fround), scan = rnd(), moisture = rnd(), foot = rnd() < 0.5 ? rnd() * 0.5 : rnd() * 40;
  return { p, scan, moisture, foot, want: macroAt(p, scan, moisture, foot) };
});
const frag = `#version 300 es
precision highp float;precision highp int;
${groundNoiseGLSL}${macroGLSL}
uniform vec3 P;uniform vec4 A;
out vec4 o;
void main(){float bare;vec4 m=mcMacro(P,A.x,A.y,A.z,bare);o=vec4(m.x,m.y,m.z,bare);}`;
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
    gl.uniform3fv(at('P'), k.p); gl.uniform4f(at('A'), k.scan, k.moisture, k.foot, 0);
    gl.drawArrays(gl.POINTS, 0, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, buf); out.push([...buf]);
  }
  return out;
}, { frag, cases });
await b.close();
let worst = 0;
cases.forEach((k, i) => {
  const w = k.want, g = got[i];
  worst = Math.max(worst, Math.abs(g[0] - w.macro), Math.abs(g[1] - w.dry), Math.abs(g[2] - w.cavity), Math.abs(g[3] - w.bare));
});
console.log(`macro, shader against CPU over ${cases.length} points: worst ${worst.toFixed(4)}`);
process.exit(worst > 0.01 ? 1 : 0);
