// A black hole as light sees it: a pass over the drawn scene, before the
// bloom, that traces each pixel's ray backward round the hole (holeTrace.js
// has the rules, tested; this shader is the same, line for line). Out of
// one trace comes the whole picture, the same from any side and at any
// distance, with no seam anywhere:
// - the shadow, pure black, as wide as light caught looks (3√3/2 horizons),
//   its edge soft only by the pixel it's on;
// - the disk where the ray crosses its plane, the near side in front of the
//   shadow and the far side bent up over the top and down under the bottom
//   (the light that went over the hole and under it), and thinner rings of it
//   nearer the shadow from light that went round once more: the photon ring;
// - the disk's light by its heat (blue-white at its last stable orbit,
//   gold, then embers out at its rim), swirling as Kepler has it, much
//   brighter and bluer where its gas comes at you and dim and red going away
//   (the Doppler shift, softened), dimmed by its own depth in the hole's well;
// - the sky behind, looked up in the drawn scene the way the ray leaves, so
//   the stars and the nebulae round it are bent into arcs, and what's right
//   behind it into a ring. Out past the trace's bound the weak pull bends it
//   on (holeTrace.js's wing), so there's no edge where the trace stops.
// Whatever is drawn nearer than the ray gets (the ship in front of it, the
// scene's depth says) is left as it is, and what's in front of the hole is
// never seen bent round it.
//
// The meshes of the hole (blackHole.js) are faded out while this is on, by
// the scene (scene.js's bend): from far off it's they that draw it, and
// this comes in over them (`mix`).
//
// new HoleTracePass() → a pass for the post's composer, off till aimed:
// aimHole(pass, { camera, at, n, u, r, inner, outer, bound, mix, steps,
//   time, disk, glint }) (at, n, u: three.Vector3 in the world, u any way
//   along the disk's plane, held fixed with it so its gas doesn't slide; r the
//   shadow's radius; inner, outer the disk's edges and bound where the trace
//   starts, in shadows; mix 0 … 1; steps the most a ray takes; glint { color,
//   angle, spread }: a falling ship's last light round the ring, infall.js's)
//   or aimHole(pass, null) to take it off.

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SHADOW, STEP } from './holeTrace';

export const MOST_STEPS = 220;

const FRAG = `
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform float uNear, uFar;
uniform mat4 uProj;
uniform mat4 uProjInv;
uniform vec3 uC;
uniform vec3 uN;
uniform vec3 uU;
uniform float uRs;
uniform float uInner, uOuter, uBound;
uniform float uTime, uMix, uSteps, uDisk, uFront;
uniform float uDiskPixel;
uniform vec4 uGlint;
uniform float uGlintSpread;
varying vec2 vUv;
vec3 finite(vec3 c) {
  bvec3 bad = equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u));
  return clamp(mix(c, vec3(0.0), bad), 0.0, 64.0);
}
float depthAt(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return uNear * uFar / max(uFar - d * (uFar - uNear), 1e-6);
}
float wing(float b, float u) { return u * (2.0 * u * u + 3.0 * b * b) / (2.0 * b * pow(b * b + u * u, 1.5)); }
float bendPast(float b, float s) { return 1.0 / b - wing(b, s); }
float stepOf(float r) { return clamp(${STEP.share.toFixed(3)} * r, ${STEP.least.toFixed(3)}, ${STEP.most.toFixed(3)}); }
float pullOf(vec3 p, float h2) { float q2 = dot(p, p); return -1.5 * h2 / (q2 * q2 * sqrt(q2)); }
// (an integer hash: a fractional one's patterns line up along the lattice, rings round the disk)
float hash13(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  return float(n) * (1.0 / 4294967295.0);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
float turbulence(vec3 p) {
  // Turn the lattice off the disk's axes, where intersections with a
  // noise cell would otherwise form sharp concentric rings.
  const mat3 turn = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
  return 2.0 * vnoise(turn * p) - 1.0;
}
float gaussian(float x) { return exp(-x*x); }
// Astra's staggered parcels model flow through the disk. They shear at
// different rates from the inner plunge to the outer filaments. Later
// crossings show a slightly older parcel and resolve fewer fine threads.
vec2 plasma(float angle, float q, float rho, float clock, float pixel) {
  float lr = log(rho / uInner);
  float shear = q * sqrt(q);
  float phase = fract(clock / 14.0);
  float w = 0.5 - 0.5 * cos(6.2831853 * phase);
  float winding = lr * 3.8 + 0.13 * sin(3.2 * lr - 0.23 * clock);
  float a = angle + winding - 14.0 * (phase - 0.5) * (shear - 0.25);
  float b = angle + winding - 14.0 * (fract(phase + 0.5) - 0.5) * (shear - 0.25) + 1.64;
  vec3 p = vec3(4.9*cos(a), 4.9*sin(a), lr*17.6);
  vec3 p2 = vec3(4.9*cos(b), 4.9*sin(b), lr*17.6 + 7.4);
  float cell = mix(turbulence(p2*.49),turbulence(p*.49),w);
  vec3 curl = vec3(.10*winding,.3,cell*.66);
  float ribbon = mix(turbulence(p2+curl),turbulence(p+curl),w);
  float detail = 1.0 - smoothstep(.002,.051,pixel);
  float filament = 0.84 * cell + .93 * ribbon;
  if (detail > .001) {
    float warp = .88*cell + .32*ribbon;
    p.z += warp; p2.z += warp;
    float strands = mix(turbulence(p2*2.13),turbulence(p*2.13),w);
    float knots = mix(turbulence(p2*4.39+.23*strands),turbulence(p*4.39+.23*strands),w);
    filament += (.74*strands+.48*knots)*detail;
  }
  float threads = sin(63.*lr+1.9*ribbon+4.7*cell);
  float wisp = exp(clamp(filament-.20,-2.8,1.37))*(1.+.24*detail*threads);
  float hotA = cos(angle-.57*clock+.17*ribbon);
  float hotB = sin(angle-.21*clock+.16*cell);
  float hot = exp(-12.*(1.-hotA))*gaussian((lr-.195-.034*cell)/.16)
           + .63*exp(-23.*(1.-hotB))*gaussian((lr-.65-.053*ribbon)/.19);
  return vec2(wisp*(1.+hot), hot);
}
// heat to colour: embers, orange, gold, white, blue-white
vec3 ramp(float t) {
  vec3 c = mix(vec3(0.42, 0.05, 0.015), vec3(1.0, 0.34, 0.07), smoothstep(0.1, 0.38, t));
  c = mix(c, vec3(1.0, 0.64, 0.26), smoothstep(0.38, 0.6, t));
  c = mix(c, vec3(1.0, 0.9, 0.76), smoothstep(0.6, 0.86, t));
  return mix(c, vec3(0.76, 0.87, 1.0), smoothstep(0.95, 1.3, t));
}
// the disk's light where the ray crosses it (p, rho from the hole; v the ray's way there, the light coming the
// other; near: how far the ray had come, a share of the way out to the camera, 0 at it). Its light is nearly all in
// close: the outer disk cool, thin and dark, the sky through it, so a supermassive one's wide disk is a glowing
// ring in the dark, not an orange wall; and thin close to the camera, should the camera be in or by it
vec4 disk(vec3 p, float rho, vec3 v, float path, float near, float order) {
  vec3 e2 = cross(uN, uU);
  float a = atan(dot(p, e2), dot(p, uU));
  float q = uInner / rho;
  float incidence = max(.08,abs(dot(v,uN)));
  float pixel = uDiskPixel * path * (1.0 + 4.0 * order) / (rho * incidence);
  vec2 field = plasma(a, q, rho, uTime - .92 * order, pixel);
  float heat = pow(q, 0.75);
  // coming at you, or going away: its orbit's speed, and its light climbing out of the well
  vec3 orbit = normalize(cross(uN, p));
  float beta = min(sqrt(0.5 / max(rho - 1.0, 0.6)), 0.62);
  float g = sqrt(1.0 - beta * beta) / (1.0 - beta * dot(orbit, -v)) * sqrt(max(1.0 - 1.0 / rho, 0.05));
  float seen = mix(1.0, g, 0.55);
  vec3 col = ramp(heat * mix(1.0, g, 0.4) + .11*field.y);
  float dens = .16 + .88 * min(1.75,field.x);
  // (in past its last stable orbit the gas is falling, not going round: it thins out there, no hard edge to it,
  // which bent round the shadow would be a hard-edged spike at either side of it)
  float edges = smoothstep(uInner * 0.72, uInner * 1.35, rho) * (1.0 - smoothstep(uOuter * 0.3, uOuter, rho));
  float thin = smoothstep(0.0, 0.3, near);
  // (thin, so brighter seen edge-on: more of it along the line of sight)
  float graze = mix(1.0, min(1.0 / max(abs(dot(v, uN)), 0.12), 4.0), 0.35);
  float h2 = heat * heat;
  float light = (0.01 + 0.12 * h2 + 3.6 * h2 * h2) * seen * seen * dens * edges * graze * thin * uDisk;
  float alpha = clamp((0.06 + 0.9 * heat * sqrt(heat)) * dens * edges * graze * thin, 0.0, 0.96);
  return vec4(col * light, alpha);
}
// the scene the way a ray leaves (view space), from the way it set out (from): bent sky. Only what the drawn
// picture holds (off its edge, the dark), never what's in front of the hole (the sky at the pixel itself instead),
// and darker the more it's turned: light bent far round the hole is spread thin, so the strong lensing close in
// reads as the dark round the shadow it is, not the picture's far side smeared into a whirl
vec3 sky(vec3 d, vec3 from, vec3 base) {
  float turned = 1.0 - dot(d, from);
  float thin = exp(-turned * 9.0);
  vec4 c = uProj * vec4(d, 0.0);
  if (c.w <= 1e-4 || thin < 0.004) return vec3(0.0);
  vec2 uv = c.xy / c.w * 0.5 + 0.5;
  vec2 off = max(abs(uv - 0.5) - 0.5, 0.0);
  float keep = 1.0 - smoothstep(0.0, 0.03, max(off.x, off.y));
  if (keep <= 0.0) return vec3(0.0);
  vec2 at = clamp(uv, vec2(0.0005), vec2(0.9995));
  if (depthAt(at) < uFront) return base * thin;
  return finite(texture2D(tDiffuse, at).rgb) * keep * thin;
}
void main() {
  vec3 base = finite(texture2D(tDiffuse, vUv).rgb);
  vec4 pv = uProjInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(pv.xyz / pv.w);
  // how far along the ray what's drawn here is, in horizons
  float depth = depthAt(vUv);
  float reach = depth / max(-dir.z, 1e-4) / uRs;
  vec3 x0 = -uC;
  float r0 = length(x0);
  float s = dot(x0, dir);
  vec3 side = x0 - s * dir;
  float b = length(side);
  vec3 outCol = base;
  if (r0 < 1.02) outCol = vec3(0.0); // (in past the horizon: nothing but black)
  else if (r0 > uBound && (b >= uBound || s > 0.0)) {
    // missed it: the weak pull alone, unless what's here is in front
    if (depth > uFront) outCol = sky(normalize(dir - side / b * bendPast(b, s)), dir, base);
  } else {
    float tIn = 0.0;
    float pre = 0.0;
    if (r0 > uBound) {
      float hw = sqrt(uBound * uBound - b * b);
      tIn = -s - hw;
      pre = wing(b, -hw) - wing(b, s);
    }
    if (reach < tIn) outCol = base;
    else {
      vec3 x = x0 + dir * tIn;
      vec3 v = dir;
      float path = tIn;
      vec3 hv = cross(x, v);
      float h2 = dot(hv, hv);
      float yPrev = dot(x, uN);
      float a = pullOf(x, h2);
      vec3 col = vec3(0.0);
      float alpha = 0.0;
      int fate = 0; // 0 away, 1 caught, 2 reached what's drawn here, 3 the disk's opaque
      float ring = 0.0; // how long it skimmed the photon sphere: the thin bright ring at the shadow's edge
      float order = 0.0;
      for (int i = 0; i < ${MOST_STEPS}; i++) {
        float r = length(x);
        float rr = (r - 1.5) / 0.09;
        ring += exp(-rr * rr) * stepOf(r);
        if (float(i) >= uSteps) { fate = r < 3.5 ? 1 : 0; break; }
        if (r < 1.0 || (r < 1.5 && dot(x, v) < 0.0)) { fate = 1; break; }
        if (r > uBound && dot(x, v) > 0.0) break;
        float dl = stepOf(r);
        float dt = dl / length(v);
        v += x * (a * dt * 0.5);
        vec3 xn = x + v * dt;
        a = pullOf(xn, h2);
        v += xn * (a * dt * 0.5);
        path += dl;
        if (path > reach) { fate = 2; break; }
        float y = dot(xn, uN);
        if (y * yPrev < 0.0) {
          vec3 p = mix(x, xn, yPrev / (yPrev - y));
          float rho = length(p);
          if (rho > uInner * 0.72 && rho < uOuter) {
            vec4 e = disk(p, rho, normalize(v), path, path / r0, order);
            order += 1.0;
            col += (1.0 - alpha) * e.rgb;
            alpha += (1.0 - alpha) * e.a;
            if (alpha > 0.985) { fate = 3; break; }
          }
        }
        yPrev = y;
        x = xn;
      }
      // (light from the disk's inside, wound round the photon sphere: brightest where the ray skimmed it longest,
      // just outside the shadow, so the shadow's edge is a fine ring of light, not a hard cut between dark and disk)
      // (only for a ray that got away: one that fell in crossed the sphere on its way, and the shadow stays black)
      if (fate != 1) col += (1.0 - alpha) * ramp(0.92) * smoothstep(0.25, 1.6, ring) * 0.9 * uDisk;
      if (fate == 1 || fate == 3) outCol = col;
      else if (fate == 2) outCol = col + (1.0 - alpha) * base;
      else {
        vec3 d = normalize(v);
        float se = dot(x, d);
        vec3 o = x - se * d;
        float be = length(o);
        if (be > 1e-5) d = normalize(d - o / be * (pre + bendPast(be, se)));
        outCol = col + (1.0 - alpha) * sky(d, dir, base);
      }
    }
  }
  // a falling ship's last light, run round the ring at the shadow's edge from where it went in
  if (uGlint.r + uGlint.g + uGlint.b > 0.0 && uC.z < 0.0) {
    vec2 pd = dir.xy / -dir.z - uC.xy / -uC.z;
    float ang = atan(pd.y, pd.x) - uGlint.w;
    ang = abs(atan(sin(ang), cos(ang)));
    float arc = exp(-ang * ang / max(uGlintSpread * uGlintSpread, 1e-4));
    float k = (b - ${(SHADOW * 1.012).toFixed(4)}) / 0.05;
    outCol += uGlint.rgb * arc * (exp(-k * k) + 0.18 * exp(-abs(b - ${SHADOW.toFixed(4)}) * 4.0));
  }
  gl_FragColor = vec4(mix(base, outCol, uMix), 1.0);
}`;

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

export class HoleTracePass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uNear: { value: 0.1 },
      uFar: { value: 1000 },
      uProj: { value: new THREE.Matrix4() },
      uProjInv: { value: new THREE.Matrix4() },
      uC: { value: new THREE.Vector3(0, 0, -1e6) },
      uN: { value: new THREE.Vector3(0, 1, 0) },
      uU: { value: new THREE.Vector3(1, 0, 0) },
      uRs: { value: 1 },
      uInner: { value: 3 },
      uOuter: { value: 20 },
      uBound: { value: 30 },
      uTime: { value: 0 },
      uDiskPixel: { value: 0.001 },
      uMix: { value: 0 },
      uSteps: { value: 120 },
      uDisk: { value: 1 },
      uFront: { value: 0 },
      uGlint: { value: new THREE.Vector4() },
      uGlintSpread: { value: 0.3 },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.material);
    this.enabled = false;
    this.needsSwap = true;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    this.uniforms.uDiskPixel.value = 2 / Math.max(1, readBuffer.height) / this.uniforms.uProj.value.elements[5];
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

const view = new THREE.Vector3();
const glintColor = new THREE.Color();

export function aimHole(pass, o) {
  if (!o || !(o.mix > 0)) {
    pass.enabled = false;
    pass.uniforms.uMix.value = 0;
    return false;
  }
  const u = pass.uniforms;
  const { camera } = o;
  const rs = o.r / SHADOW;
  const inv = camera.matrixWorldInverse;
  view.copy(o.at).applyMatrix4(inv);
  u.uC.value.copy(view).multiplyScalar(1 / rs);
  u.uN.value.copy(o.n).transformDirection(inv);
  u.uU.value.copy(o.u).transformDirection(inv);
  u.uRs.value = rs;
  u.uInner.value = o.inner * SHADOW;
  u.uOuter.value = o.outer * SHADOW;
  u.uBound.value = o.bound * SHADOW;
  u.uProj.value.copy(camera.projectionMatrix);
  u.uProjInv.value.copy(camera.projectionMatrixInverse);
  u.uNear.value = camera.near;
  u.uFar.value = camera.far;
  // (what's nearer than the hole's whole bent region is never seen round it)
  u.uFront.value = Math.max(0, -view.z - o.bound * o.r);
  u.uTime.value = o.time ?? 0;
  u.uMix.value = Math.min(1, o.mix);
  u.uSteps.value = Math.min(MOST_STEPS, Math.max(24, Math.round(o.steps ?? 120)));
  u.uDisk.value = o.disk ?? 1;
  const g = o.glint;
  if (g && g.glow > 0) {
    glintColor.copy(g.color).multiplyScalar(g.glow);
    u.uGlint.value.set(glintColor.r, glintColor.g, glintColor.b, g.angle);
    u.uGlintSpread.value = g.spread;
  } else u.uGlint.value.set(0, 0, 0, 0);
  pass.enabled = true;
  return true;
}
