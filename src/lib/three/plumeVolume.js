// An engine's plume, drawn from its bake (scripts/houdini/ships/plume_bake.py, lib/flight/plumeField.js): a
// box round each nozzle's plume, in nozzle radii (s from the mouth along +z, out to its width round it), one
// instance a nozzle, marched through on the classic renderer. Its node twin is plumeVolumeNodes.js.
// The page: docs/architecture/engines.md; the design: docs/superpowers/specs/2026-12-17-engine-plumes-design.md.
//
// At each step down a ray: the bake's mean at that (s, r), at the two baked thrusts round the nozzle's own
// (blended), vacuum's and air's (blended by the air round it); its turbulence, the bake's detail scrolled down
// the plume twice at the gas's speed (out of step, so it changes as it goes); its colour, the drive's own made
// white where the gas is hottest (an ion or plasma drive), or a blackbody's at its temperature (a rocket or a
// jet, engineKinds.js's blackbody as a table along the temperature). The light is summed down the ray in
// radiance over the film's white: only the hottest gas at the lip blooms. Additive: a plume in vacuum is light,
// not smoke; an air plume's smoke is the bake's density, taking the key's light, and dims what is behind it.
//
// PLUME_STEPS: the march's steps on each level (the same picture lighter: fewer steps, jittered)
// plumeBox(meta) → { width, length }: the box every bake of a kind fits in, in nozzle radii
// createPlumeMaterial({ vacuum, air, steps, gas }) → the ShaderMaterial; `vacuum` and `air` the loaded bakes
//   (loadPlumeBake's), `gas` true where the colour is the gas's temperature. Its uniforms: uTime (the scene's
//   seconds, for the flicker), uGain (the whole plume's brightness), uKey and uKeyColour (the key, for smoke)
// The instance attributes it reads: aThrust (lo, hi, k, fade: plumeField.js's levelPair), aFlow (the scroll,
//   0 … 1 of the detail's window, how much of the air's bake, the seed, the temperature in kelvin); and three's
//   instanceColor, the drive's colour
// loadPlumeBake(bake, { load }) → Promise<{ meta, mean, detail }>: the mean as a texture (s across, r and the
//   thrusts down) and the detail as a 3D texture (round, out, down), from plumeField.js's bakeOf paths
// PLUME_VERT, plumeFrag(steps, gas): the shader's text (tested to build)
// bodyTexture(): the blackbody table both renderers read (500 K … 4,500 K)

import * as THREE from 'three';
import { blackbody } from '../flight/engineKinds.js';

export const PLUME_STEPS = Object.freeze({ ultra: 32, high: 26, mid: 20, low: 14 });

// (the temperature table: 500 K … 4,500 K, a blackbody's colour at each, its brightest channel 1)
const BODY = { from: 500, to: 4500, n: 64 };
let bodyTable = null;
export function bodyTexture() {
  if (bodyTable) return bodyTable;
  const data = new Float32Array(BODY.n * 4);
  for (let i = 0; i < BODY.n; i++) {
    const [r, g, b] = blackbody(BODY.from + ((BODY.to - BODY.from) * i) / (BODY.n - 1));
    data.set([r, g, b, 1], i * 4);
  }
  bodyTable = new THREE.DataTexture(data, BODY.n, 1, THREE.RGBAFormat, THREE.FloatType);
  bodyTable.magFilter = bodyTable.minFilter = THREE.LinearFilter;
  bodyTable.wrapS = bodyTable.wrapT = THREE.ClampToEdgeWrapping;
  bodyTable.needsUpdate = true;
  return bodyTable;
}

export function plumeBox(...metas) {
  const known = metas.filter(Boolean);
  return { width: Math.max(1, ...known.map((m) => m.width)), length: Math.max(1, ...known.map((m) => m.length)) };
}

export const PLUME_VERT = /* glsl */ `
attribute vec4 aThrust;
attribute vec4 aFlow;
varying vec3 vAt;
varying vec3 vEye;
varying vec3 vColour;
varying vec4 vThrust;
varying vec4 vFlow;
varying vec3 vKey;
uniform vec3 uKey;
void main() {
  vColour = instanceColor;
  vThrust = aThrust;
  vFlow = aFlow;
  mat4 m = modelMatrix * instanceMatrix;
  vAt = position;
  mat4 back = inverse(m);
  // (the eye and the key in the plume's own room, in nozzle radii)
  vEye = (back * vec4(cameraPosition, 1.0)).xyz;
  vKey = normalize((back * vec4(uKey, 0.0)).xyz);
  gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
}`;

// one medium's lookups, by name: its mean (s across, r and the thrusts down), its detail, its sizes
const medium = (n) => /* glsl */ `
uniform sampler2D uMean${n};
uniform highp sampler3D uDetail${n};
uniform vec4 uSize${n}; // length, width, the detail's window from, its length
uniform vec4 uMore${n}; // the detail's reach in half-widths, how turbulent, the emission's top, its rows a thrust
vec4 mean${n}(float s, float r, float level) {
  vec2 at = vec2(s / uSize${n}.x, r / uSize${n}.y);
  // (each thrust is its own band of rows: kept inside it, half a texel in from each edge)
  float rows = uMore${n}.w;
  float v = (level * rows + clamp(at.y * rows, 0.5, rows - 0.5)) / (3.0 * rows);
  return texture2D(uMean${n}, vec2(clamp(at.x, 0.0, 1.0), v)) * step(at.x, 1.0) * step(at.y, 1.0);
}
// the sample at a point (s, r, theta): emission, temperature share, density, all at this thrust
vec3 gas${n}(float s, float r, float theta, vec4 thrust, vec2 scroll) {
  vec4 a = mean${n}(s, r, thrust.x);
  vec4 b = mean${n}(s, r, thrust.y);
  vec4 m = mix(a, b, thrust.z);
  float e = m.r * m.r;
  float halfWidth = max(m.a * uSize${n}.y, 0.05);
  vec3 d;
  d.x = theta * 0.15915494;
  d.y = r / halfWidth / uMore${n}.x;
  d.z = (s - uSize${n}.z) / uSize${n}.w;
  vec2 one = texture(uDetail${n}, vec3(d.x, d.y, d.z - scroll.x)).rg;
  vec2 two = texture(uDetail${n}, vec3(d.x + 0.37, d.y, d.z * 0.83 - scroll.y)).rg;
  // (the stored ratio halved, 0.5 the mean: two scrolls averaged, past the window's start only)
  float turb = uMore${n}.y * smoothstep(uSize${n}.z * 0.4, uSize${n}.z, s);
  float ratio = max(0.0, mix(1.0, one.x + two.x, turb));
  float heat = clamp(m.g * mix(1.0, one.y + two.y, turb * 0.5), 0.0, 1.0);
  // (the bake's emission is the flame by T squared; a hot gas shines as T to the fourth: the rest of it here, so
  // the throat's core outshines the cooler gas round it by far, as it does in a photograph)
  return vec3(e * ratio * uMore${n}.z * heat * heat, heat, m.b * m.b);
}`;

export const plumeFrag = (steps, gas = false) => /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform float uTime;
uniform float uGain;
uniform vec3 uKeyColour;
uniform sampler2D uBody;
varying vec3 vAt;
varying vec3 vEye;
varying vec3 vColour;
varying vec4 vThrust; // the two baked thrusts round its own, how far between, its fade under idle
varying vec4 vFlow; // the scroll down the window, how much of the air's bake, its seed, its temperature (K)
varying vec3 vKey;
${medium('V')}
${medium('A')}
#define STEPS ${Math.max(4, Math.round(steps))}
// (a little white noise a pixel, so a few steps read as grain the film hides, not as bands)
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  // the ray through the plume's box, in nozzle radii
  vec3 dir = normalize(vAt - vEye);
  vec3 lo = vec3(-uSizeV.y, -uSizeV.y, 0.0);
  vec3 hi = vec3(uSizeV.y, uSizeV.y, max(uSizeV.x, uSizeA.x));
  lo.xy = min(lo.xy, vec2(-uSizeA.y));
  hi.xy = max(hi.xy, vec2(uSizeA.y));
  vec3 inv = 1.0 / dir;
  vec3 t0 = (lo - vEye) * inv;
  vec3 t1 = (hi - vEye) * inv;
  vec3 tn = min(t0, t1);
  vec3 tf = max(t0, t1);
  float near = max(max(max(tn.x, tn.y), tn.z), 0.0);
  float far = min(min(tf.x, tf.y), tf.z);
  if (far <= near) discard;
  float step1 = (far - near) / float(STEPS);
  float t = near + step1 * ign(gl_FragCoord.xy + vFlow.z * 17.0);
  float air = vFlow.y;
  // (a tiny fast flicker, as the bank's: 19 to 31 Hz, a few per cent)
  float flicker = 1.0 + 0.04 * sin(uTime * 151.0 + vFlow.z * 7.0) * sin(uTime * 97.0 + vFlow.z * 3.0);
  vec2 scroll = vec2(vFlow.x, fract(vFlow.x * 0.61 + 0.37));
  vec3 light = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = vEye + dir * t;
    float s = p.z;
    float r = length(p.xy);
    float theta = atan(p.y, p.x);
    vec3 g = vec3(0.0);
    if (air < 0.999) g += gasV(s, r, theta, vThrust, scroll) * (1.0 - air);
    if (air > 0.001) g += gasA(s, r, theta, vThrust, scroll) * air;
    ${
      gas
        ? '// a gas burns at its temperature: a blackbody, hotter at the mouth\n    vec3 hue = texture2D(uBody, vec2(clamp((vFlow.w * (0.45 + 0.55 * g.y) - 500.0) / 4000.0, 0.0, 1.0), 0.5)).rgb;'
        : '// an ion or plasma drive is its own colour: deeper where the gas has cooled, white where it is hottest (the\n    // throat, the lip)\n    vec3 hue = mix(vColour * vColour, vColour, smoothstep(0.2, 0.55, g.y));\n    hue = mix(hue, vec3(1.0), smoothstep(0.55, 0.95, g.y) * 0.85);'
    }
    light += hue * g.x * through * step1;
    // (an air plume's smoke: lit by the key from its side, dimming what is past it)
    float fog = g.z * air * 0.35 * step1;
    light += uKeyColour * (0.25 + 0.75 * max(0.0, dot(vKey, -dir))) * fog * 0.02 * through;
    through *= exp(-fog);
    t += step1;
  }
  vec3 c = light * uGain * vThrust.w * flicker;
  gl_FragColor = vec4(c, 1.0 - through);
}`;

export function createPlumeMaterial({ vacuum, air, steps = PLUME_STEPS.ultra, gas = false }) {
  const uniforms = { uTime: { value: 0 }, uGain: { value: 1 }, uKey: { value: new THREE.Vector3(0, 1, 0) }, uKeyColour: { value: new THREE.Color(1, 1, 1) }, uBody: { value: bodyTexture() } };
  for (const [n, bake] of [
    ['V', vacuum],
    ['A', air ?? vacuum],
  ]) {
    const m = bake.meta;
    uniforms[`uMean${n}`] = { value: bake.mean };
    uniforms[`uDetail${n}`] = { value: bake.detail };
    uniforms[`uSize${n}`] = { value: new THREE.Vector4(m.length, m.width, m.detail.from, m.detail.window) };
    uniforms[`uMore${n}`] = { value: new THREE.Vector4(m.detail.rMax, m.medium === 'air' ? 0.8 : 0.55, 1, m.mean.r) };
  }
  return new THREE.ShaderMaterial({
    vertexShader: PLUME_VERT,
    fragmentShader: plumeFrag(steps, gas),
    uniforms,
    transparent: true,
    // (light added to what is behind; the smoke's dimming is the alpha's, as the premultiplied blend has it)
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: false,
  });
}

// An image's pixels, as they were stored: no colour conversion, no premultiplied alpha (the mean keeps the
// plume's half-width in its alpha)
async function bitmapOf(blob) {
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
}

export async function loadPlumeBake(bake, { load = (url) => fetch(url) } = {}) {
  const ok = async (url) => {
    const res = await load(url);
    if (!res.ok) throw Object.assign(new Error(`${url}: ${res.status}`), { status: res.status });
    return res;
  };
  const meta = await (await ok(bake.meta)).json();
  const [meanBmp, detailBmp] = await Promise.all([ok(bake.mean).then((r) => r.blob()).then(bitmapOf), ok(bake.detail).then((r) => r.blob()).then(bitmapOf)]);
  const mean = new THREE.Texture(meanBmp);
  mean.colorSpace = THREE.NoColorSpace;
  mean.flipY = false;
  mean.premultiplyAlpha = false;
  mean.generateMipmaps = false;
  mean.magFilter = mean.minFilter = THREE.LinearFilter;
  mean.wrapS = mean.wrapT = THREE.ClampToEdgeWrapping;
  mean.needsUpdate = true;
  // the detail's atlas of s slices (theta across, r down) into one 3D texture: theta, r, s
  const { theta: nt, r: nr, s: ns, cols } = meta.detail;
  const canvas = new OffscreenCanvas(detailBmp.width, detailBmp.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(detailBmp, 0, 0);
  const px = ctx.getImageData(0, 0, detailBmp.width, detailBmp.height).data;
  const data = new Uint8Array(nt * nr * ns * 2);
  for (let k = 0; k < ns; k++) {
    const ox = (k % cols) * nt;
    const oy = Math.floor(k / cols) * nr;
    for (let y = 0; y < nr; y++)
      for (let x = 0; x < nt; x++) {
        const from = ((oy + y) * detailBmp.width + ox + x) * 4;
        const to = ((k * nr + y) * nt + x) * 2;
        data[to] = px[from];
        data[to + 1] = px[from + 1];
      }
  }
  detailBmp.close?.();
  const detail = new THREE.Data3DTexture(data, nt, nr, ns);
  detail.format = THREE.RGFormat;
  detail.type = THREE.UnsignedByteType;
  detail.colorSpace = THREE.NoColorSpace;
  detail.magFilter = detail.minFilter = THREE.LinearFilter;
  detail.wrapS = THREE.RepeatWrapping; // (round the axis)
  detail.wrapT = THREE.ClampToEdgeWrapping; // (out from it)
  detail.wrapR = THREE.RepeatWrapping; // (down the plume: the bake is periodic)
  detail.unpackAlignment = 1;
  detail.needsUpdate = true;
  return { meta, mean, detail };
}
