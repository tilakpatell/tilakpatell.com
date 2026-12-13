// The Terminal’s rain of code on the chip: home/terminalRain.js’s rule as a shader, a cell a fragment, on any
// surface with uvs (u across, v up). Two layers, the near one sharp and bright, a deeper one finer and dim behind
// it; each stream’s head white-hot (past 1, so the bloom takes it), its trail in the core’s colour: red and slow
// while the core is down, green once it is up. Glyphs from a sheet drawn once on a canvas (GLYPHS, 8 by 6).
//
//   rainSheet() → the glyphs’ texture (one for the station: keep it)
//   rainMaterial(sheet, { cols, rows, deep?, fade?: [top, foot], gain?, dim? }) → a material; `cols` and `rows`
//     the cells across and down the near layer, `deep` whether the second layer is drawn (not on low), `fade`
//     the share of the surface over which it fades in at its top and out at its foot, `gain` its brightness,
//     `dim` the faint glyphs everywhere, the field the streams run through
//   setRain(material, flow, power): the flow (the time, run slow while the core is down) and the core’s power

import * as THREE from 'three';
import { GLYPHS, RAIN } from './terminalRain';

const GRID = [8, 6];
const CELL = 64;

export function rainSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = GRID[0] * CELL;
  canvas.height = GRID[1] * CELL;
  const ctx = canvas.getContext?.('2d') ?? null;
  if (ctx) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${CELL * 0.78}px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`;
    GLYPHS.forEach((g, i) => ctx.fillText(g, (i % GRID[0]) * CELL + CELL / 2, Math.floor(i / GRID[0]) * CELL + CELL / 2 + 2));
  }
  const t = new THREE.CanvasTexture(canvas);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// (the rule is terminalRain.js’s, line for line: its hash, its column, its trail, its tick)
const FRAG = /* glsl */ `
uniform sampler2D uSheet;
uniform float uFlow;
uniform float uPower;
uniform vec2 uCells;
uniform vec2 uFade;
uniform float uGain;
uniform float uDim;
uniform float uDeep;
varying vec2 vUv;
const float N = ${GLYPHS.length}.0;
const vec2 GRID = vec2(${GRID[0]}.0, ${GRID[1]}.0);
float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float glyphAt(float i, float row, vec2 local) {
  float tick = mod(floor(uFlow * ${RAIN.flick}.0 + h(i * 13.7 + row * 3.1) * 8.0), 64.0);
  float g = mod(floor(h(i * 31.7 + row * 7.3 + tick * 1.618) * N), N);
  vec2 at = vec2(mod(g, GRID.x), floor(g / GRID.x));
  vec2 uv = (at + clamp(local, 0.06, 0.94)) / GRID;
  return texture2D(uSheet, vec2(uv.x, 1.0 - uv.y)).a;
}
// one layer: x the light down the trail, y how much of the head is on this cell, z the glyph
vec3 layer(vec2 uv, vec2 cells, float seed) {
  vec2 c = vec2(uv.x * cells.x, (1.0 - uv.y) * cells.y);
  float i = floor(c.x) + seed;
  float row = floor(c.y);
  float speed = ${RAIN.speed[0]}.0 + ${RAIN.speed[1] - RAIN.speed[0]}.0 * h(i + 0.5);
  float len = ${RAIN.len[0]}.0 + ${RAIN.len[1] - RAIN.len[0]}.0 * h(i + 7.1);
  float span = cells.y + len + ${RAIN.gap}.0;
  float head = mod(uFlow * speed + h(i + 3.3) * span, span) - len;
  float d = head - row;
  float k = (d >= 0.0 && d <= len) ? 1.0 - d / len : 0.0;
  float g = glyphAt(i, row, fract(c));
  return vec3(k * k, (d >= 0.0 && d < 1.0) ? 1.0 : 0.0, g);
}
void main() {
  float fade = smoothstep(0.0, uFade.y, vUv.y) * (1.0 - smoothstep(1.0 - uFade.x, 1.0, vUv.y));
  vec3 down = vec3(1.0, 0.09, 0.05);
  vec3 up = vec3(0.16, 1.0, 0.42);
  vec3 ink = mix(down, up, uPower);
  vec3 a = layer(vUv, uCells, 0.0);
  vec3 col = ink * (a.x * 1.35 + uDim) * a.z;
  col += mix(vec3(1.0, 0.55, 0.5), vec3(0.82, 1.0, 0.88), uPower) * a.y * a.z * (1.6 + 1.4 * uPower);
  if (uDeep > 0.5) {
    vec3 b = layer(vUv + vec2(0.37, 0.0), uCells * 1.75, 211.0);
    col += ink * (b.x * 0.42 + uDim * 0.5) * b.z;
  }
  gl_FragColor = vec4(col * uGain * fade, 1.0);
  #include <colorspace_fragment>
}`;

export function rainMaterial(sheet, { cols, rows, deep = true, fade = [0.12, 0.12], gain = 1, dim = 0.05 }) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uSheet: { value: sheet },
      uFlow: { value: 0 },
      uPower: { value: 0 },
      uCells: { value: new THREE.Vector2(cols, rows) },
      uFade: { value: new THREE.Vector2(fade[0], fade[1]) },
      uGain: { value: gain },
      uDim: { value: dim },
      uDeep: { value: deep ? 1 : 0 },
    },
  });
}

export function setRain(material, flow, power) {
  material.uniforms.uFlow.value = flow;
  material.uniforms.uPower.value = power;
}
