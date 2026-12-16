// Manual check, not in npm test (needs Chromium): node src/astra/tests/ledges-gpu.mjs
// The shader's lgLedges against the CPU's ledges.js on a face of beds 4 m apart (a soft bed of 2.5 m under a
// hard one of 1.5 m), at random strata heights, views and suns: the relief's shadow, its sky and the eye's
// ray's depth into it. Fails (exit 1) over 0.03 of a share or 2 cm of depth.
const S = new URL('../surface/', import.meta.url).href;
const { ledgesGLSL, frameOf, pomHit, sunShare, skyShare } = await import(S + 'ledges.js');
const { chromium } = await import('playwright-core');

const bedOf = (z) => {
  const base = Math.floor(z / 4) * 4, a = z - base;
  return a < 2.5 ? { bottom: base, thickness: 2.5, hard: 0 } : { bottom: base + 2.5, thickness: 1.5, hard: 1 };
};
const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
let s = 7;
const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
const n = [1, 0, 0], u = [0, 1, 0], frame = frameOf(n, u), STEPS = 24, cases = [];
while (cases.length < 300) {
  const z = 4 + rnd() * 16, view = norm([-0.2 - rnd(), rnd() * 2 - 1, rnd() * 2 - 1]), dist = 2 + rnd() * 10;
  const el = (10 + rnd() * 60) * (Math.PI / 180), az = (rnd() * 2 - 1) * 1.2;
  const sun = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  const t = pomHit(view, frame, z, bedOf, 0, STEPS), zq = z + t * view[1];
  cases.push({ z, view, dist, sun, depth: t, sun_: sunShare(zq, sun, frame, bedOf, 0, Math.max(4, Math.floor((STEPS * 2) / 3))), sky: skyShare(zq, frame, bedOf, 0, Math.max(4, Math.floor(STEPS / 2))) });
}
const frag = `#version 300 es
precision highp float;precision highp int;
vec4 lgBed(float z){float base=floor(z/4.)*4.,a=z-base;return a<2.5?vec4(0.,base,2.5,0.):vec4(1.,base+2.5,1.5,1.);}
${ledgesGLSL}
uniform vec3 V,SUN;uniform float Z,D;
out vec4 o;
void main(){LedgeOut l=lgLedges(V*D,vec3(1.,0.,0.),vec3(0.,1.,0.),Z,SUN,0.,1.,${STEPS});o=vec4(length(l.offset),l.sun,l.sky,l.normal.x);}`;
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
    gl.uniform3fv(at('V'), k.view); gl.uniform3fv(at('SUN'), k.sun); gl.uniform1f(at('Z'), k.z); gl.uniform1f(at('D'), k.dist);
    gl.drawArrays(gl.POINTS, 0, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, buf); out.push([...buf]);
  }
  return out;
}, { frag, cases });
await b.close();
let worst = { depth: 0, sun: 0, sky: 0 };
cases.forEach((k, i) => {
  const [depth, sun, sky] = got[i];
  worst = { depth: Math.max(worst.depth, Math.abs(depth - k.depth)), sun: Math.max(worst.sun, Math.abs(sun - k.sun_)), sky: Math.max(worst.sky, Math.abs(sky - k.sky)) };
});
console.log("sample", cases.slice(0,3).map((k,i)=>[k.depth.toFixed(3),got[i][0].toFixed(3),k.sun_.toFixed(3),got[i][1].toFixed(3),k.sky.toFixed(3),got[i][2].toFixed(3)].join(" ")).join(" | "), "lit share", (cases.filter(k=>k.sun_>.5).length/cases.length).toFixed(2));
console.log(`ledges, shader against CPU over ${cases.length} cases: depth ${worst.depth.toFixed(4)} m, sun ${worst.sun.toFixed(4)}, sky ${worst.sky.toFixed(4)}`);
process.exit(worst.depth > 0.02 || worst.sun > 0.03 || worst.sky > 0.03 ? 1 : 0);
