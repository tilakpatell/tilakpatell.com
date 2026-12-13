// The neighbourhood round Granby Ct at night, past where anyone walks: the
// sky (a night going up from the haze over the city to a dark blue full of
// stars, a moon, clouds lit underneath in the party’s colours, and far off a
// skyline with its windows on), the compound wall along the edge of the
// walkable world, the lanes outside it with their street lamps, the
// neighbours’ houses on their lots (painted walls, tiled roofs or flat
// terraces with a black water tank, windows lit, a light by the door, fairy
// lights down a few of them), a tree in every back yard and the tree line
// beyond, fading into the haze. Laid out by ./granbyhorizonplan.js.
//
// Cheap by design, the party being the heaviest place in the world: the
// still pieces go into the party’s kit, so they share its materials and its
// draws (./herokit.js); the walls wear the same painted-plaster scan as the
// mansion’s (./mansionfacade.js); the near yard trees are the nature kit’s
// LOD1 models, instanced, and every other tree is the kit’s far stand-in,
// its puff of cards (lib/three/puffs), one draw a kind; on low there are no
// models and no pools of lamplight, and a row of houses less.
//
// buildHorizon(kit, scene, { detail }) → { sky, update(dt, t), ready, dispose }

import * as THREE from 'three';
import { loadKit } from '../../lib/three/kit';
import { seeded } from '../../lib/seeded';
import { glowMap } from '../../lib/three/glowMaps';
import { BEAD_MIN_PX, paint } from './herokit';
import { floorPlane, hipRoof } from './housekit';
import { LANES, planHorizon } from './granbyhorizonplan';
import { wearPlaster } from './mansionfacade';
import { treeCards } from './treecards';
import { dressHouses } from './granbydress';
import { COURT } from './granbyplan';

const SILL = 0.6; // a house’s plinth
const STOREY = 3.3;
// the night’s haze, which the fog and the foot of the sky are both made of, so the ground meets the sky without a seam
export const HAZE = 0x1b0e2a;
// the moon: low over the back of the house, to the right as you look at it from the lawn
export const MOON_DIR = new THREE.Vector3(0.45, 0.2, -1).normalize();
// the neighbours’ walls, as Hyderabad paints them: cream, a pale yellow, salmon, mint and sky blue (and white, the mansion’s own)
const TINTS = [0xf2ece0, 0xefe3c8, 0xe9d28e, 0xdc9d7e, 0xb2d2b6, 0xa8c0d6];

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FS = /* glsl */ `
varying vec3 vDir;
uniform float time;
uniform vec3 haze;
uniform vec3 moonDir;
uniform vec3 partyA;
uniform vec3 partyB;
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float h31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  if (y < -0.004) {
    gl_FragColor = vec4(haze, 1.0);
    return;
  }
  float up = max(y, 0.0);
  // the night: dark blue overhead, a violet glow low down (the city's light, and the party's, in the haze), the haze itself at the line
  vec3 zenith = vec3(0.0025, 0.004, 0.016);
  vec3 mid = vec3(0.012, 0.009, 0.034);
  vec3 glow = vec3(0.075, 0.028, 0.06);
  vec3 col = mix(mid, zenith, smoothstep(0.06, 0.75, up));
  col = mix(col, glow, exp(-up * 11.0));
  // the stars, fewer down in the glow, each twinkling at its own rate
  vec3 cell = floor(d * 280.0);
  float s = h31(cell);
  float star = step(0.9965, s) * smoothstep(0.06, 0.35, up) * (0.55 + 0.45 * sin(time * (1.0 + s * 3.0) + h31(cell + 1.0) * 30.0));
  float big = step(0.99935, s) * 1.8;
  vec3 starCol = mix(vec3(0.8, 0.85, 1.0), vec3(1.0, 0.86, 0.7), h31(cell + 2.0));
  vec3 lit = starCol * star * (0.35 + big);
  // the moon: a disc with its seas, a halo round it
  float m = max(dot(d, moonDir), 0.0);
  // Only pixels on the lunar disc need the noise that draws its seas.
  if (m > 0.99982) {
    vec3 side = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
    vec3 upm = cross(side, moonDir);
    vec2 face = vec2(dot(d, side), dot(d, upm)) * 110.0;
    float disc = smoothstep(0.99982, 0.99988, m);
    float seas = 0.72 + 0.28 * smoothstep(0.35, 0.7, fbm(face * 1.3 + 4.0));
    lit += vec3(1.0, 0.96, 0.86) * disc * seas * 2.6;
  }
  lit += vec3(0.55, 0.6, 0.85) * (pow(m, 3000.0) * 0.6 + pow(m, 80.0) * 0.05);
  // the clouds, drifting, their undersides lit by the party: brightest overhead, where it is
  col += lit;
  if (up > 0.015) {
    vec2 uv = d.xz / (up + 0.1);
    float c = fbm(uv * 0.9 + vec2(time * 0.008, time * 0.003));
    float cover = smoothstep(0.52, 0.82, c) * smoothstep(0.015, 0.12, up);
    float near = exp(-length(uv) * 0.35);
    vec3 party = mix(partyA, partyB, 0.5 + 0.5 * sin(time * 0.25 + uv.x * 0.6));
    vec3 cloud = vec3(0.02, 0.018, 0.04) + party * (0.04 + 0.22 * near) * (1.2 - c) + vec3(0.25, 0.27, 0.4) * pow(m, 14.0) * 0.18;
    col = mix(col, cloud, cover * 0.9);
  }
  // The tallest buildings reach 0.024. Skip the skyline well above them.
  if (y < 0.024) {
    float a = atan(d.z, d.x);
    float col_ = floor(a * 90.0);
    float hgt = (0.004 + 0.02 * h21(vec2(col_, 3.0))) * step(0.3, h21(vec2(col_, 7.0)));
    if (y < hgt) {
      vec3 block = mix(haze, glow, 0.25) * 0.75;
      vec2 win = vec2(a * 1600.0, y * 1500.0);
      float on = step(0.86, h21(floor(win))) * step(0.25, fract(win.x)) * step(0.3, fract(win.y));
      col = block + vec3(1.0, 0.72, 0.4) * on * 0.12;
    }
  }
  // and at the line itself the haze, which is the fog's colour, so the far lawn runs into it
  col = mix(col, haze, exp(-max(y + 0.004, 0.0) * 70.0));
  gl_FragColor = vec4(col, 1.0);
}`;

// a bulb seen from afar: a bright middle, soft at its edge
const dotTexture = () =>
  paint(32, 32, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255, 255, 255, 1)');
    r.addColorStop(0.4, 'rgba(255, 255, 255, 0.7)');
    r.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });

// (a far bulb never under a pixel and a half: grown to it and dimmed by the
// area it grew, so it stays a steady dot instead of blinking as the eye
// turns; the rule is ./herokit.js's beadGrow, for points)
function steadyDots(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying float vDotDim;\nvoid main() {')
      .replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
      vDotDim = min(1.0, gl_PointSize / ${BEAD_MIN_PX.toFixed(2)});
      vDotDim *= vDotDim;
      gl_PointSize = max(gl_PointSize, ${BEAD_MIN_PX.toFixed(2)});`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vDotDim;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vDotDim;');
  };
  material.customProgramCacheKey = () => 'steady-dots';
  return material;
}

// a soft round of light for the ground under a lamp: the house's glow
// (white, its light in the alpha; the pool's colour tints it), made once
let poolGlow = null;

export function buildHorizon(kit, scene, { detail = 'high' } = {}) {
  const low = detail === 'low';
  const plan = planHorizon(detail);

  // ---- the sky, and the fog made of the same haze ----
  const haze = new THREE.Color(HAZE);
  if (scene.fog) scene.fog.color.copy(haze);
  const uniforms = { time: { value: 0 }, haze: { value: haze }, moonDir: { value: MOON_DIR }, partyA: { value: new THREE.Color(0xff2fa0) }, partyB: { value: new THREE.Color(0x2fd0ff) } };
  const sky = new THREE.Mesh(kit.keep(new THREE.SphereGeometry(900, 32, 16)), kit.keep(new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, uniforms })));
  sky.frustumCulled = false;
  // Draw after depth-writing scenery so it masks the sky shader, but before
  // transparent objects so they still blend against the sky.
  sky.renderOrder = 1;
  scene.add(sky);

  // ---- what the party’s kit already wears, and a few of the neighbours’ own ----
  const render = kit.mat('render', { color: TINTS[0], roughness: 0.75 });
  const stone = kit.mat('stone', { color: 0xc9bca4, roughness: 0.85 });
  const frame = kit.mat('frame', { color: 0x1d1714, roughness: 0.5 });
  const night = kit.mat('nightGlass', { color: 0x0b1424, roughness: 0.08, metalness: 0.6, emissive: 0x060a18 });
  const windowLit = kit.glow('windowLit', 0xffc27a, 1.6);
  const windowBright = kit.glow('windowBright', 0xffd9a0, 2.4);
  const lantern = kit.glow('lantern', 0xffc070, 3);
  const streetGlow = kit.glow('streetGlow', 0xffd49a, 2.6);
  const pole = kit.mat('lampPole', { color: 0x5a5f66, metalness: 0.6, roughness: 0.5 });
  const asphalt = kit.mat('asphalt', { color: 0x26272b, roughness: 0.92 });
  const tiles = kit.mat('roofTile', { color: 0x8e3a22, roughness: 0.8 });
  const tank = kit.mat('waterTank', { color: 0x161616, roughness: 0.5 });
  // (the compound wall: lime-washed, a day’s dust on it, so it sits back behind the white house)
  const compound = kit.mat('compoundWall', { color: 0xbcb09a, roughness: 0.92 });
  const walls = TINTS.map((hex, i) => (i === 0 ? render : kit.mat(`nbrWall${i}`, { color: hex, roughness: 0.85 })));

  // (the same painted plaster as the mansion’s)
  const plastered = wearPlaster(kit, [compound, ...walls.slice(1)], { detail });

  // ---- the compound wall along the bounds: a coping on top, a pier every few metres, a lamp on every fourth ----
  const H = 2.3;
  for (const [x0, x1, z0, z1] of plan.wall) {
    const [cx, cz, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
    kit.add('box', compound, { p: [cx, H / 2, cz], s: [w, H, d] });
    kit.add('box', stone, { p: [cx, H + 0.07, cz], s: [w + (w > d ? 0 : 0.2), 0.14, d + (w > d ? 0.2 : 0)] });
    const len = Math.max(w, d);
    const n = Math.max(1, Math.round(len / (low ? 18 : 9)));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const [px, pz] = w > d ? [x0 + w * k, cz] : [cx, z0 + d * k];
      kit.add('box', compound, { p: [px, (H + 0.4) / 2, pz], s: [0.62, H + 0.4, 0.62] });
      kit.add('box', stone, { p: [px, H + 0.47, pz], s: [0.78, 0.14, 0.78] });
      if (i % 4 === 0) kit.add('box', lantern, { p: [px, H + 0.72, pz], s: [0.26, 0.36, 0.26] });
    }
  }

  // ---- the lanes, kerbed ----
  for (const [x0, x1, z0, z1] of LANES) {
    const [w, d] = [x1 - x0, z1 - z0];
    const g = floorPlane(w, d, 3);
    kit.addGeo(g, asphalt, { p: [(x0 + x1) / 2, 0.015, (z0 + z1) / 2] });
    g.dispose();
    for (const s of [0, 1]) {
      if (w > d) kit.add('box', stone, { p: [(x0 + x1) / 2, 0.06, s ? z1 : z0], s: [w, 0.12, 0.25] });
      else kit.add('box', stone, { p: [s ? x1 : x0, 0.06, (z0 + z1) / 2], s: [0.25, 0.12, d] });
    }
  }

  // ---- the neighbours ----
  const fairy = [];
  const FAIRY = [0xfff1c4, 0xffd27a, 0xff7ad0, 0x7ad8ff];
  for (const h of plan.houses) house(h);
  function house(h) {
    const rand = seeded(h.seed);
    const wall = walls[h.tint];
    const top = SILL + h.storeys * STOREY;
    kit.add('box', wall, { p: [h.x, top / 2, h.z], s: [h.w, top, h.d] });
    kit.add('box', stone, { p: [h.x, SILL / 2, h.z], s: [h.w + 0.2, SILL, h.d + 0.2] });
    for (let k = 1; k < h.storeys; k++) kit.add('box', stone, { p: [h.x, SILL + k * STOREY, h.z], s: [h.w + 0.16, 0.18, h.d + 0.16] });
    // which way is out of each face: its front first
    const out = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[h.face];
    const faces = [out, [out[1], out[0]], [-out[1], -out[0]]];
    faces.forEach(([ox, oz], f) => {
      const span = ox ? h.d : h.w; // (how long this face is)
      const half = ox ? h.w / 2 : h.d / 2; // (how far out it is from the middle)
      const n = f === 0 ? Math.max(2, Math.floor((span - 1.5) / 3)) : Math.max(1, Math.floor((span - 2) / 4));
      for (let k = 0; k < h.storeys; k++)
        for (let i = 0; i < n; i++) {
          const a = (i - (n - 1) / 2) * (span / n);
          // (the front door, on the ground floor of the front, in place of a window)
          const door = f === 0 && k === 0 && i === Math.floor(n / 2);
          const y = SILL + k * STOREY + (door ? 1.15 : 1.55);
          const [ww, wh] = door ? [1.2, 2.3] : [1.3, 1.5];
          const at = (off) => [h.x + ox * (half + off) + (ox ? 0 : a), y, h.z + oz * (half + off) + (oz ? 0 : a)];
          const size = (deep, k1 = 1) => (ox ? [deep, wh * k1, ww * k1] : [ww * k1, wh * k1, deep]);
          // (the far rows’ windows are their panes alone: a frame and a sill are a few pixels there)
          if (door) {
            // (the door itself the city kit’s, in its frame: ./granbydress.js; its light beside it)
            kit.add('box', lantern, { p: [...at(0.12)].map((v, j) => (j === 1 ? v + 0.9 : v + (j === 0 ? oz : -ox) * 1.45)), s: [0.22, 0.28, 0.22] });
            continue;
          }
          if (!h.far) kit.add('box', frame, { p: at(0.03), s: size(0.06, 1.12) });
          const r = rand();
          kit.add('box', r < h.lit ? (r < h.lit * 0.35 ? windowBright : windowLit) : night, { p: at(0.065), s: size(0.03) });
          if (h.far) continue;
          // (its sill)
          const [sx, sy, sz] = at(0.1);
          kit.add('box', stone, { p: [sx, sy - wh / 2 - 0.08, sz], s: ox ? [0.2, 0.1, ww + 0.2] : [ww + 0.2, 0.1, 0.2] });
        }
      // a balcony on the front, first floor: its slab and a rail
      if (f === 0 && h.balcony && h.storeys > 1) {
        const y = SILL + STOREY;
        const [bx, bz] = [h.x + ox * (half + 0.8), h.z + oz * (half + 0.8)];
        kit.add('box', wall, { p: [bx, y, bz], s: ox ? [1.6, 0.2, span * 0.5] : [span * 0.5, 0.2, 1.6] });
        kit.add('box', pole, { p: [bx + ox * 0.75, y + 0.55, bz + oz * 0.75], s: ox ? [0.06, 0.06, span * 0.5] : [span * 0.5, 0.06, 0.06] });
        kit.add('box', pole, { p: [bx + ox * 0.75, y + 0.3, bz + oz * 0.75], s: ox ? [0.03, 0.55, span * 0.5] : [span * 0.5, 0.55, 0.03] });
      }
      // fairy lights down the front, for the wedding next door
      if (f === 0 && h.lights) {
        const strands = Math.max(4, Math.round(span / 1.2));
        for (let j = 0; j < strands; j++) {
          const a = (j / (strands - 1) - 0.5) * span;
          for (let yy = top - 0.2; yy > 0.8; yy -= low ? 0.9 : 0.45) fairy.push([new THREE.Vector3(h.x + ox * (half + 0.12) + (ox ? 0 : a), yy, h.z + oz * (half + 0.12) + (oz ? 0 : a)), FAIRY[(j + Math.round(yy)) % FAIRY.length]]);
        }
      }
    });
    // the roof: tiled and hipped, or a flat terrace with its parapet, the stair’s room and the black water tank on that
    if (h.roof === 'hip') {
      const g = hipRoof(h.w, h.d, 1.8 + rand() * 1.2, 0.6);
      kit.addGeo(g, tiles, { p: [h.x, top, h.z] });
      g.dispose();
      kit.add('box', render, { p: [h.x, top - 0.05, h.z], s: [h.w + 1.2, 0.1, h.d + 1.2] });
    } else {
      for (const [px, pz, w, d] of [
        [h.x, h.z - h.d / 2, h.w, 0.2],
        [h.x, h.z + h.d / 2, h.w, 0.2],
        [h.x - h.w / 2, h.z, 0.2, h.d],
        [h.x + h.w / 2, h.z, 0.2, h.d],
      ])
        kit.add('box', wall, { p: [px, top + 0.45, pz], s: [w + 0.1, 0.9, d + 0.1] });
      const sx = h.x + (rand() < 0.5 ? -1 : 1) * (h.w / 2 - 2);
      const sz = h.z + (rand() < 0.5 ? -1 : 1) * (h.d / 2 - 2);
      kit.add('box', wall, { p: [sx, top + 1.3, sz], s: [3, 2.6, 3] });
      kit.add('cyl', tank, { p: [sx, top + 3.25, sz], s: [1.6, 1.3, 1.6] });
    }
    // the compound wall round the lot, its gate in the front, a light on each pier of it
    const [x0, x1, z0, z1] = h.lot;
    const front = { '+x': x1, '-x': x0, '+z': z1, '-z': z0 }[h.face];
    const alongX = !out[0];
    const gate = alongX ? h.x : h.z;
    const seg = (a0, a1, at) => alongX ? kit.add('box', wall, { p: [(a0 + a1) / 2, 0.7, at], s: [a1 - a0, 1.4, 0.2] }) : kit.add('box', wall, { p: [at, 0.7, (a0 + a1) / 2], s: [0.2, 1.4, a1 - a0] });
    const [a0, a1] = alongX ? [x0, x1] : [z0, z1];
    const [b0, b1] = alongX ? [z0, z1] : [x0, x1];
    seg(a0, gate - 1.8, front);
    seg(gate + 1.8, a1, front);
    seg(a0, a1, front === b0 ? b1 : b0);
    for (const a of [a0, a1])
      if (alongX) kit.add('box', wall, { p: [a, 0.7, (b0 + b1) / 2], s: [0.2, 1.4, b1 - b0] });
      else kit.add('box', wall, { p: [(b0 + b1) / 2, 0.7, a], s: [b1 - b0, 1.4, 0.2] });
    for (const s of [-1, 1]) {
      const [px, , pz] = alongX ? [gate + s * 1.9, 0, front] : [front, 0, gate + s * 1.9];
      kit.add('box', wall, { p: [px, 0.85, pz], s: [0.45, 1.7, 0.45] });
      if (!low) kit.add('box', lantern, { p: [px, 1.85, pz], s: [0.2, 0.24, 0.2] });
    }
    kit.add('box', pole, { p: alongX ? [gate, 0.65, front] : [front, 0.65, gate], s: alongX ? [3.4, 1.1, 0.05] : [0.05, 1.1, 3.4] });
  }
  // (as points, a bulb a pixel or two across from the lawn: a bead a bulb would be thousands of triangles for what can’t be seen)
  const extras = [];
  if (fairy.length) {
    const pos = new Float32Array(fairy.length * 3);
    const rgb = new Float32Array(fairy.length * 3);
    const c = new THREE.Color();
    fairy.forEach(([v, hex], i) => {
      v.toArray(pos, i * 3);
      c.set(hex).multiplyScalar(3).toArray(rgb, i * 3);
    });
    const g = kit.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    const bulbs = new THREE.Points(g, kit.keep(steadyDots(new THREE.PointsMaterial({ size: 0.16, map: kit.keep(dotTexture()), vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.05, toneMapped: false }))));
    scene.add(bulbs);
    extras.push({ removeFromParent: () => bulbs.removeFromParent(), dispose() {} });
  }

  // ---- the street lamps: a pole, an arm over the lane, its lamp, its light on the ground ----
  const poolAt = [];
  for (const [x, z, yaw] of plan.lamps) {
    const [ux, uz] = [Math.sin(yaw), Math.cos(yaw)];
    kit.add('box', pole, { p: [x, 3.3, z], s: [0.14, 6.6, 0.14] });
    kit.add('box', pole, { p: [x + ux * 0.8, 6.45, z + uz * 0.8], r: [0, yaw, 0], s: [0.08, 0.08, 1.7] });
    kit.add('box', frame, { p: [x + ux * 1.6, 6.42, z + uz * 1.6], r: [0, yaw, 0], s: [0.3, 0.12, 0.6] });
    kit.add('box', streetGlow, { p: [x + ux * 1.6, 6.35, z + uz * 1.6], r: [0, yaw, 0], s: [0.24, 0.03, 0.5] });
    poolAt.push([x + ux * 1.6, z + uz * 1.6]);
  }
  if (!low) {
    // (faint, and no wider than the lamp's reach: light on the lane, not a disc on it)
    const map = (poolGlow ??= glowMap());
    const pools = new THREE.InstancedMesh(kit.keep(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2)), kit.keep(new THREE.MeshBasicMaterial({ map, color: 0xffc680, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -2 })), poolAt.length);
    const m4 = new THREE.Matrix4();
    poolAt.forEach(([x, z], i) => pools.setMatrixAt(i, m4.makeTranslation(x, 0.04, z)));
    pools.computeBoundingSphere();
    scene.add(pools);
    extras.push(pools);
  }

  // ---- the houses’ doors and AC units, the city kit’s (the court’s houses too) ----
  const dressing = dressHouses(scene, plan.houses, COURT.houses, { detail });
  extras.push({ removeFromParent() {}, dispose: dressing.dispose });

  // ---- the trees: the nature kit’s models in the near yards, cards with their pictures for the rest ----
  const time = { value: 0 };
  const nature = loadKit('naturemega', { wind: { time }, puffs: false });
  const group = new THREE.Group();
  group.name = 'horizon trees';
  scene.add(group);
  let gone = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const byName = (list) => list.reduce((o, t) => ((o[t.name] ??= []).push(t), o), {});
  const place = (items, local = null) => (mesh) => {
    items.forEach((it, i) => {
      m.compose(p.set(it.x, 0, it.z), q.setFromAxisAngle(UP, it.yaw), s.setScalar(it.scale));
      mesh.setMatrixAt(i, local ? m.multiply(local) : m);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    extras.push(mesh);
  };
  const near = plan.yard.filter((t) => !t.far);
  const far = [...plan.yard.filter((t) => t.far), ...plan.line];
  const ready = nature.manifest
    .then(() =>
      Promise.all([
        ...Object.entries(byName(near)).map(async ([name, items]) => {
          const parts = await nature.lod1(name);
          if (gone) return;
          for (const part of parts) place(items, part.local)(new THREE.InstancedMesh(part.geometry, part.material, items.length));
        }),
        ...Object.entries(byName(far)).map(async ([name, items]) => {
          // (the far ones as two crossed cards wearing a picture of the model: ./treecards.js)
          const parts = await nature.lod1(name);
          if (gone) return;
          const cards = treeCards(parts, items.length);
          place(items)(cards.mesh);
          extras.push({ removeFromParent() {}, dispose: cards.dispose });
        }),
      ]),
    )
    .then(() => Promise.all([plastered, dressing.ready]))
    .then(() => !gone)
    .catch(() => false);

  return {
    sky,
    ready,
    update(dt, t) {
      time.value += dt;
      uniforms.time.value = t;
      // (the clouds’ undersides take the colours the dance floor’s lights are going round)
      const hue = (t * 0.07) % 1;
      uniforms.partyA.value.setHSL(hue, 1, 0.5);
      uniforms.partyB.value.setHSL((hue + 0.5) % 1, 1, 0.5);
    },
    dispose() {
      gone = true;
      for (const x of extras) {
        x.removeFromParent();
        x.dispose();
      }
      group.removeFromParent();
      nature.dispose();
    },
  };
}
