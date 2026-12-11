// The static face for CSS and Canvas 2D, drawn with the live portal shader.
// Run with node scripts/bake-rick-portal.mjs. CHROMIUM can name a local browser.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { RICK_PORTAL_GLSL, RICK_PORTAL_REACH } from '../src/lib/three/rickPortal.js';
import { findChromium, launchArgs } from './lib/chromium.mjs';

const size = 512;
const fragment = `
  precision highp float;
  ${RICK_PORTAL_GLSL}
  void main() {
    vec2 point = (gl_FragCoord.xy / ${size / 2}.0 - 1.0) * ${RICK_PORTAL_REACH};
    gl_FragColor = rickPortalDisplay(rickPortal(point, 0.0));
  }`;
const browser = await chromium.launch({
  executablePath: findChromium() ?? chromium.executablePath(),
  args: launchArgs({ angle: 'swiftshader' }),
});
try {
  const page = await browser.newPage();
  const data = await page.evaluate(({ size, fragment }) => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = canvas.height = size;
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('The Rick portal bake needs a WebGL context.');
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    attach(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }');
    attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas.toDataURL('image/png').split(',')[1];
  }, { size, fragment });
  const output = fileURLToPath(new URL('../src/lib/three/rick-portal.webp', import.meta.url));
  await sharp(Buffer.from(data, 'base64')).webp({ quality: 92, effort: 6 }).toFile(output);
  console.log(output);
} finally {
  await browser.close();
}
