// The gateway: a South Indian temple festival at dusk, on the day Pushpa 2
// comes out. A granite mandapam of carved pillars stands on a kolam of rice
// flour, the portal to the universe swirling in its doorway; the gopuram
// rises behind it with the sun going down at its back, its storeys crowded
// with painted figures (./temple.js puts the two together). Coconut palms
// stand round the courtyard, Nandi and Ganesha keep the gate, tall brass
// lamps and a path of diyas lead up to it, jasmine and marigold hang off
// its beams and sway, a bell swings in its bay, and a cloth banner in
// Telugu (తగ్గేదే లే) lifts in the evening air over it. Sellers of flowers,
// kumkum and coconuts have their stalls along the path (./bazaar.js), the
// fan cutouts of release day tower over the courtyard (./cutouts.js), and
// embers drift up into the sky. The day's own dressing (a mango-leaf toran,
// banana plants at the door, the flag mast, a tiffin cart) is
// ./festival.js's.
//
// build({ renderer, still }) → { scene, portal, portalCenter, update(dt, t), ready, dispose }
// (`still` is a still from the film, seen through the portal.)

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { CORE, loadCore } from '../../lib/three/core';
import { loadGltf } from '../../lib/three/gltf';
import { bazaar, flutter } from './bazaar';
import { cutouts } from './cutouts';
import { CART, MAST, PLANTS, build as buildFestival } from './festival';
import { flowers } from './garlands';
import { PILLARS, flicker } from './gateplan';
import { kolam } from './kolam';
import { SCANS, scanned } from './scans';
import { WORDS, paintSign } from './signs';
import { temple } from './temple';
import { contactShade } from './terrace';
import { glowTexture, rng } from './textures';
import { markTrail } from './trailmarks';

export const ARCH = { halfWidth: 2.1, lintel: 3.5, notchHalf: 1.3, top: 4.6 }; // the doorway, in metres
const MODELS = {
  kit: '/models/dickansh/kit.glb',
  palm: '/models/dickansh/palm.glb',
  nandi: '/models/dickansh/nandi.glb',
  ganesha: '/models/dickansh/ganesha.glb',
  diya: '/models/dickansh/diya.glb',
  // Meshy's, in place of the shapes that stood for them (scripts/meshy-gate.mjs)
  cart: '/models/dickansh/gate/cart.glb',
  banana: '/models/dickansh/gate/banana.glb',
  mast: '/models/dickansh/gate/mast.glb',
  bell: '/models/dickansh/gate/bell.glb',
};
// the tiers that load a model's lighter copy (scripts/dickansh-lods.mjs:
// public/models/dickansh/lod/): the statues and the palms on low and mid, the
// diyas on every tier (a clay lamp a hand across is worth 500 triangles,
// not 3,000), and Meshy's props with smaller maps on low and mid
const LO = { ganesha: ['low', 'mid'], nandi: ['low', 'mid'], palm: ['low', 'mid'], diya: ['low', 'mid', 'high', 'ultra'], cart: ['low', 'mid'], banana: ['low', 'mid'], mast: ['low', 'mid'], bell: ['low', 'mid'] };
// (the copy sits in a lod/ folder beside its original)
const modelUrl = (name, tier) => (LO[name]?.includes(tier) ? MODELS[name].replace(/([^/]+)$/, 'lod/$1') : MODELS[name]);
// the sun, just set behind the gopuram's shoulder
const SUN = new THREE.Vector3(-0.1, 0.075, -1).normalize();

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the back
}`;
const SKY_FS = /* glsl */ `
varying vec3 vDir;
uniform vec3 sunDir;
uniform float time;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), u.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.07; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float s = max(dot(d, sunDir), 0.0);
  // dusk: gold at the horizon round the sun, rose above it, violet overhead
  vec3 horizon = mix(vec3(0.95, 0.38, 0.2), vec3(1.0, 0.62, 0.26), pow(s, 3.0));
  vec3 mid = vec3(0.74, 0.27, 0.36);
  vec3 top = vec3(0.07, 0.05, 0.19);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.1, h));
  col = mix(col, vec3(0.34, 0.14, 0.32), smoothstep(0.08, 0.22, h));
  col = mix(col, top, smoothstep(0.2, 0.6, h));
  col += vec3(1.0, 0.5, 0.18) * pow(s, 5.0) * 0.6 + vec3(1.0, 0.8, 0.5) * pow(s, 60.0) * 0.9 + vec3(1.0, 0.9, 0.7) * pow(s, 900.0) * 6.0;
  // long clouds low over the land, lit from under by the sun
  vec2 cp = d.xz / max(h + 0.12, 0.04);
  float c = fbm(cp * vec2(0.35, 1.1) + vec2(time * 0.004, 0.0));
  float band = smoothstep(0.015, 0.07, h) * smoothstep(0.36, 0.1, h);
  float cloud = smoothstep(0.48, 0.72, c) * band;
  vec3 lit = mix(vec3(0.42, 0.16, 0.26), vec3(1.0, 0.56, 0.3), pow(s, 2.0) * 0.8 + 0.2 * smoothstep(0.5, 0.8, c));
  col = mix(col, lit, cloud * 0.85);
  // the first stars
  vec3 q = floor(d * 380.0);
  float st = step(0.9975, hash(q)) * smoothstep(0.28, 0.7, h);
  col += vec3(st) * (0.6 + 0.4 * sin(time * 2.0 + hash(q + 1.0) * 40.0));
  col = mix(col, vec3(0.16, 0.08, 0.06), smoothstep(0.0, -0.06, h));
  gl_FragColor = vec4(col, 1.0);
}`;

const PORTAL_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PORTAL_FS = /* glsl */ `
varying vec2 vUv;
uniform float time;
uniform float power;
uniform sampler2D still;
uniform vec2 size; // metres
uniform vec4 arch; // halfWidth, lintel, notchHalf, top
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
float sdBox(vec2 p, vec2 c, vec2 b) { vec2 d = abs(p - c) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
void main() {
  vec2 p = vec2((vUv.x - 0.5) * size.x, vUv.y * size.y); // metres, from the threshold's middle
  float d = min(sdBox(p, vec2(0.0, arch.y * 0.5), vec2(arch.x, arch.y * 0.5)), sdBox(p, vec2(0.0, arch.w * 0.5), vec2(arch.z, arch.w * 0.5)));
  if (d > 0.02) discard;
  vec2 c = vec2(0.0, 2.1);
  vec2 q = p - c;
  float r = length(q);
  float a = atan(q.y, q.x);
  float swirl = a + 2.6 / (r + 0.35) - time * 1.4;
  vec2 sp = vec2(cos(swirl), sin(swirl)) * r;
  // noise read round a circle, so there's no seam where the angle wraps
  float n = fbm(vec2(cos(swirl), sin(swirl)) * 2.0 + vec2(log(r + 0.05) * 2.6 - time * 1.4, 0.0));
  vec3 fire = mix(vec3(0.55, 0.02, 0.04), vec3(1.0, 0.45, 0.05), n);
  fire = mix(fire, vec3(1.0, 0.85, 0.45), smoothstep(0.62, 0.9, n));
  // the other side, through the swirl: a still from the film
  vec2 suv = clamp(vec2(0.5 + sp.x * 0.2, 0.5 + sp.y * 0.24), 0.0, 1.0);
  vec3 other = texture2D(still, suv).rgb;
  float see = smoothstep(1.9, 0.2, r) * 0.75;
  vec3 col = mix(fire, other * 1.3 + fire * 0.25, see * (0.5 + 0.5 * power));
  col += vec3(1.0, 0.9, 0.7) * smoothstep(0.5, 0.0, r) * (0.6 + power * 2.0);
  // a hot rim along the stone
  col += vec3(1.0, 0.55, 0.15) * smoothstep(-0.25, 0.0, d) * 1.2;
  float alpha = smoothstep(0.02, -0.06, d);
  gl_FragColor = vec4(col * (0.75 + power * 0.7), alpha);
}`;

// a model's every mesh as one instanced mesh, stood at each of `at`
// (matrices); the mesh's own place in the model goes into each instance's
// matrix, not its corners (a model's corners are often stored as small
// integers, scaled by that matrix, and won't take a transform of their own)
function instanced(root, at, keep) {
  const group = new THREE.Group();
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mesh = new THREE.InstancedMesh(keep(o.geometry), o.material, at.length);
    at.forEach((spot, i) => mesh.setMatrixAt(i, m.multiplyMatrices(spot, o.matrixWorld)));
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}

// a model's instances fading out, one by one, by `fade` (1 drawn, 0 gone):
// screen-door, a fragment dropped in a fixed pattern, so it stays opaque and
// needs no sorting (the palms, when the camera comes in among their fronds)
function fading(group, fade, keep) {
  group.traverse((o) => {
    if (!o.isInstancedMesh) return;
    o.geometry = keep(o.geometry.clone());
    o.geometry.setAttribute('fade', fade);
    const before = o.material.onBeforeCompile;
    o.material.onBeforeCompile = (sh, r) => {
      before?.call(o.material, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace('void main() {', 'void main() {\n  if (vFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vFade) discard;');
    };
    o.material.customProgramCacheKey = () => 'dk-fade';
    o.material.needsUpdate = true;
  });
}

// the ground: sandstone flags over the courtyard (the house's scan, in
// metres), a little darker where feet don't go; red laterite beyond it
function ground(keep, jobs) {
  const court = keep(new THREE.PlaneGeometry(44, 140, 22, 70));
  const uv = court.attributes.uv;
  const pos = court.attributes.position;
  const metres = CORE.stone?.metres ?? 3;
  const col = new Float32Array(pos.count * 3);
  const r = rng(5);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * 44) / metres, (uv.getY(i) * 140) / metres);
    const edge = Math.min(1, Math.abs(pos.getX(i)) / 22) ** 2;
    const k = (0.95 - edge * 0.25) * (0.92 + r() * 0.1);
    col.set([k, k * 0.93, k * 0.86], i * 3);
  }
  court.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const courtMat = keep(new THREE.MeshStandardMaterial({ color: 0x8a6a4c, vertexColors: true, roughness: 0.88 }));
  // the laterite beyond: Poly Haven's red sand, its grains and ripples a
  // scan's relief (./scans.js), and over it, corner by corner, the ground's
  // own lie (drifts redder, hollows darker, tens of metres across), so the
  // far ground is no one picture laid edge to edge. A corner every 20 m: the
  // drifts are larger than that (75 m and 200 m), the scan's repeat (3 m) smaller
  const earthGeo = keep(new THREE.PlaneGeometry(800, 800, 40, 40));
  const eu = earthGeo.attributes.uv;
  const ep = earthGeo.attributes.position;
  const ec = new Float32Array(ep.count * 3);
  for (let i = 0; i < eu.count; i++) {
    const [x, y] = [ep.getX(i), ep.getY(i)];
    eu.setXY(i, x / SCANS.sand.metres, y / SCANS.sand.metres);
    const drift = Math.sin(x * 0.031 + 1.3) * Math.sin(y * 0.027 - 0.4) + 0.5 * Math.sin(x * 0.083 - y * 0.061 + 2.1) * Math.sin(y * 0.071 + x * 0.019);
    const k = 0.9 + 0.15 * drift + (r() - 0.5) * 0.05;
    ec.set([k * (1 + 0.04 * drift), k, k * (1 - 0.05 * drift)], i * 3);
  }
  earthGeo.setAttribute('color', new THREE.BufferAttribute(ec, 3));
  const earthMat = scanned('sand', { keep, color: 0x8a4a34, roughness: 1, normalScale: 1.2 });
  jobs.push(earthMat.userData.ready);
  const dress = (m, role, tint) =>
    jobs.push(
      // (the lowest tier wears a scan's 512 set where it has one)
      loadCore(role, { small: budget().tier === 'low' })
        .then((scan) => {
          if (!scan?.map) return;
          m.map = scan.map;
          if (budget().tier !== 'low' && scan.normalMap) m.normalMap = scan.normalMap;
          m.color.set(tint).multiplyScalar(1 / (CORE[role]?.mean ?? 0.8) ** 2.2);
          m.needsUpdate = true;
        })
        .catch(() => {}),
    );
  dress(courtMat, 'stone', 0xa88464);
  const a = new THREE.Mesh(court, courtMat);
  a.rotation.x = -Math.PI / 2;
  a.position.set(0, 0, -40);
  a.receiveShadow = true;
  const b = new THREE.Mesh(earthGeo, earthMat);
  b.rotation.x = -Math.PI / 2;
  b.position.y = -0.02;
  b.receiveShadow = true;
  return [a, b];
}

export function build({ renderer, still }) {
  const scene = new THREE.Scene();
  // (the haze the colour of the sky at the horizon behind it, so the far
  // earth melts into the dusk instead of meeting it along a line)
  scene.fog = new THREE.Fog(0xb86a52, 60, 240);
  const r = rng(21);
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const jobs = [];
  const tier = budget().tier;
  let disposed = false;

  // the sky
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(500, 48, 24)),
    keep(new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, uniforms: { sunDir: { value: SUN }, time: { value: 0 } } })),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 1; // opaque scenery can reject the sky's fragments
  scene.add(sky);

  // light: the sun low behind the gopuram, so the gate stands against it
  // and its shadow falls toward you; the sky's rose fills the front
  scene.add(new THREE.HemisphereLight(0xffa898, 0x3a1a10, 0.6));
  const sun = new THREE.DirectionalLight(0xff9a50, 1.7);
  sun.position.copy(SUN).multiplyScalar(60);
  // (the tier's shadows: none on the lowest, its map's size elsewhere)
  sun.castShadow = Boolean(budget().shadows);
  sun.shadow.autoUpdate = false; // the courtyard's shadow casters stand still
  sun.shadow.needsUpdate = true;
  sun.shadow.mapSize.setScalar(budget().shadowMap ?? 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const front = new THREE.DirectionalLight(0xffc8a8, 0.55);
  front.position.set(8, 14, 30);
  scene.add(front);

  for (const m of ground(keep, jobs)) scene.add(m);
  const floor = kolam({ keep, size: 12, low: tier === 'low' });
  floor.position.z = 9.5;
  scene.add(floor);

  // the portal, in the mandapam's doorway
  const pw = ARCH.halfWidth * 2 + 0.1;
  const ph = ARCH.top + 0.05;
  const portalMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: PORTAL_VS,
      fragmentShader: PORTAL_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: { time: { value: 0 }, power: { value: 0 }, still: { value: still }, size: { value: new THREE.Vector2(pw, ph) }, arch: { value: new THREE.Vector4(ARCH.halfWidth, ARCH.lintel, ARCH.notchHalf, ARCH.top) } },
    }),
  );
  const portal = new THREE.Mesh(keep(new THREE.PlaneGeometry(pw, ph)), portalMat);
  portal.position.set(0, ph / 2, 0);
  scene.add(portal);
  const portalLight = new THREE.PointLight(0xff7a2a, 25, 22, 2);
  portalLight.position.set(0, 2.2, 1.6);
  scene.add(portalLight);
  const portalCenter = new THREE.Vector3(0, 2.1, 0);
  keep(markTrail(scene, [['gate', [0, ph * 0.62, 2.4]]], { size: 0.6 })); // (his trail's first pin, before the portal: ./trailmarks.js)

  // the diyas: two rows up the path, one along the foot of the steps
  const diyaSpots = [];
  // (on the lowest tier every other one up the path: each is a model of 2,800 triangles)
  for (let z = 3.4; z < 20; z += tier === 'low' ? 3.4 : 1.7) for (const s of [-1, 1]) diyaSpots.push([s * 2.7, z]);
  for (let k = -3; k <= 3; k++) if (k) diyaSpots.push([k * 0.62, 3.0]);

  // the temple: the mandapam, the gopuram, the lamps; every flame drawn with theirs
  const gate = temple({ keep, wicks: diyaSpots.map(([x, z]) => [x, 0.42, z, 0.2]) });
  scene.add(gate.group);
  // (two of the lamps light the gate; more lights would cost every pixel on a phone.
  // They and the portal's fall off as real lights do, as strong as they were
  // on the arch 3 m off)
  const lampLights = gate.lights.map(([x, y, z]) => {
    const l = new THREE.PointLight(0xffa040, 5, 10, 2);
    l.position.set(x, y + 0.2, z + 0.2);
    scene.add(l);
    return l;
  });

  // the flowers: garlands swagged along the front beam and down every front
  // pillar, jasmine and marigold strands in the doorway's bays
  const bloom = flowers(keep, { low: tier === 'low' });
  const BEAM_FRONT = 1.44;
  const fronts = PILLARS.filter((p) => p.z > 0).map((p) => p.x);
  for (let i = 0; i < fronts.length - 1; i++) bloom.swag('mixed', new THREE.Vector3(fronts[i], 4.55, BEAM_FRONT), new THREE.Vector3(fronts[i + 1], 4.55, BEAM_FRONT), i === 1 ? 0.75 : 0.4);
  bloom.swag('marigold', new THREE.Vector3(fronts[0], 4.4, BEAM_FRONT + 0.04), new THREE.Vector3(fronts.at(-1), 4.4, BEAM_FRONT + 0.04), 1.2, 0.12);
  for (const x of fronts) bloom.strand('mixed', new THREE.Vector3(x, 4.55, BEAM_FRONT - 0.12), 2.1, 0.09);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) bloom.strand(k % 2 ? 'jasmine' : 'marigold', new THREE.Vector3(s * (2.85 + k * 0.3), 4.55, BEAM_FRONT - 0.1), 0.6 + (k % 2) * 0.35, k % 2 ? 0.045 : 0.1);

  const stalls = bazaar({ keep, flowers: bloom });
  scene.add(stalls.group);
  const fans = cutouts({ keep, flowers: bloom });
  scene.add(fans.group);
  scene.add(bloom.mesh());

  // the festival's own dressing: the toran under the front beam, the banana plants, the flag mast, the tiffin cart
  const festival = buildFestival({ arch: { halfWidth: 2.45, lintel: 4.6 } });
  scene.add(festival.group);

  // the banner over the gate, cloth on two bamboo poles: what Pushpa says,
  // and under it what's showing and when; it lifts in the evening air
  // (narrow enough to read whole on a phone held upright, and hung low,
  // just over the mandapam's parapet: from where you stand it covers only
  // the gopuram's granite base, and the painted storeys read over it)
  const BANNER = { w: 7.4, h: 1.32, y: 6.95, z: 2.6 };
  const bambooMat = keep(new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.8 }));
  const pole = keep(new THREE.CylinderGeometry(0.07, 0.08, 1, 8));
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(pole, bambooMat);
    p.scale.set(1.5, BANNER.y + BANNER.h / 2 + 0.3, 1.5);
    p.position.set(sx * (BANNER.w / 2 + 0.1), p.scale.y / 2, BANNER.z);
    p.castShadow = true;
    scene.add(p);
  }
  const air = { value: 0 };
  const bannerMat = keep(flutter(new THREE.MeshStandardMaterial({ color: 0xf6c21c, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 }), air));
  const bannerGeo = keep(new THREE.PlaneGeometry(BANNER.w, BANNER.h, 28, 4));
  {
    // (cloth, not board: it bellies between the poles, and is free most in its middle and along its foot)
    const bp = bannerGeo.attributes.position;
    const flap = new Float32Array(bp.count);
    for (let i = 0; i < bp.count; i++) {
      const u = bp.getX(i) / BANNER.w + 0.5;
      bp.setZ(i, Math.sin(u * Math.PI) * 0.28 + Math.sin(bp.getX(i) * 2.6) * 0.04);
      flap[i] = Math.sin(u * Math.PI) * (0.6 + 0.4 * (0.5 - bp.getY(i) / BANNER.h)) * 1.4;
    }
    bannerGeo.setAttribute('flap', new THREE.BufferAttribute(flap, 1));
    bannerGeo.computeVertexNormals();
  }
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(0, BANNER.y, BANNER.z);
  banner.castShadow = true;
  scene.add(banner);
  paintSign({
    w: 1434,
    h: 256,
    bg: '#f6c21c',
    edge: '#8f0f1a',
    lines: [
      { ...WORDS.never, y: 100, size: 140, color: '#b3122e', stroke: '#fff3c4' },
      { te: `${WORDS.film.te}  ·  ${WORDS.today.te}`, en: `${WORDS.film.en}  ·  ${WORDS.today.en}`, y: 206, size: 54, color: '#3a0408', weight: 700 },
    ],
  })
    .then((tex) => {
      if (disposed) return tex.dispose();
      keep(tex);
      bannerMat.color.set(0xffffff);
      bannerMat.map = tex;
      bannerMat.emissiveMap = tex;
      bannerMat.emissiveIntensity = 0.12;
      bannerMat.needsUpdate = true;
    })
    .catch(() => {});

  // embers, rising
  const EMBERS = tier === 'low' ? 140 : 260;
  const glowTex = keep(glowTexture());
  const emberGeo = keep(new THREE.BufferGeometry());
  const ep = new Float32Array(EMBERS * 3);
  const ev = new Float32Array(EMBERS);
  const spawn = (i, anywhere) => {
    const a = r() * Math.PI * 2;
    const rad = 2 + r() * 22;
    ep[i * 3] = Math.cos(a) * rad;
    ep[i * 3 + 1] = anywhere ? r() * 20 : 0;
    ep[i * 3 + 2] = Math.sin(a) * rad * 0.7 + 6;
    ev[i] = 0.3 + r() * 0.9;
  };
  for (let i = 0; i < EMBERS; i++) spawn(i, true);
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(emberGeo, keep(new THREE.PointsMaterial({ size: 0.16, map: glowTex, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  embers.frustumCulled = false;
  scene.add(embers);

  // the models
  const place = async (name, fn) => {
    const got = await loadGltf(modelUrl(name, tier), { renderer, fresh: true });
    if (!got || disposed) return null;
    // materials of its own (the loader's copies are shared with every visit,
    // and this tints them), and shadows cast and caught
    got.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => keep(m.clone())) : keep(o.material.clone());
      o.castShadow = o.receiveShadow = true;
    });
    fn(got.scene);
    sun.shadow.needsUpdate = true;
    return got.scene;
  };
  const PALMS = [
    [-9.5, 6.5, 1.3], [9.8, 6, 1.2], [-7.5, 15, 1.1], [8, 16, 1.25], [-16, 9, 1.5], [16.5, 10, 1.4], [-27, -4, 1.6], [27, -3, 1.7], [-9, -16, 1.8], [9.5, -17, 1.7], [-24, -30, 1.7], [24, -30, 1.6],
  ];
  const palmFade = new THREE.InstancedBufferAttribute(new Float32Array(PALMS.length).fill(1), 1);
  const crown = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = (x, y, z, s, turn) => m4.clone().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn), new THREE.Vector3(s, s, s));

  // where things stand on the ground, the ground darkened softly under and
  // round them: a plinth, a lamp's foot, a palm's crown (./terrace.js; the
  // low tier draws no shadow map, and without it everything stood on the
  // flags as if pasted there). One instanced draw.
  {
    const DARK = [
      // [x, z, across, along, turn, how dark]
      [0, 0.2, 12.5, 6.2, 0, 0.5], // the mandapam's plinth
      [-6.2, 6.5, 3.6, 4.4, Math.PI * 0.82, 0.55], // Nandi's
      [6.2, 5.6, 3.6, 3.6, 0, 0.55], // Ganesha's
      [-3.7, 2.6, 1.3, 1.3, 0, 0.5], // the tall lamps
      [3.7, 2.6, 1.3, 1.3, 0, 0.5],
      ...PLANTS.map(([x, z]) => [x, z, 1.4, 1.4, 0, 0.45]), // the banana plants
      [MAST.x, MAST.z, 2.4, 2.4, 0, 0.5], // the flag mast's base
      [CART.x, CART.z, 3.4, 2.0, CART.turn, 0.45], // the tiffin cart
      ...(tier === 'low' ? PALMS.slice(0, 8) : PALMS).map(([x, z, k]) => [x, z, 2.6 * k, 2.6 * k, 0, 0.3]), // under each palm's crown
    ];
    scene.add(contactShade(DARK, keep));
  }

  const ready = Promise.all([
    festival.ready,
    gate.ready,
    stalls.ready,
    ...jobs,
    place('kit', (m) => {
      m.scale.setScalar(1.25);
      m.position.set(0, 0, -140);
      m.rotation.y = Math.PI;
      scene.add(m);
    }),
    place('palm', (m) => {
      // (the lowest tier leaves out the palms behind the gate, in the haze)
      const trees = instanced(m, (tier === 'low' ? PALMS.slice(0, 8) : PALMS).map(([x, z, s]) => at(x, 0, z, s, r() * Math.PI * 2)), keep);
      fading(trees, palmFade, keep);
      scene.add(trees);
    }),
    place('nandi', (m) => {
      m.position.set(-6.2, 0.45, 6.5);
      m.rotation.y = Math.PI * 0.82;
      scene.add(m);
    }),
    place('ganesha', (m) => {
      m.position.set(6.2, 0.9, 5.6);
      m.rotation.y = -0.35;
      scene.add(m);
    }),
    place('diya', (m) => scene.add(instanced(m, diyaSpots.map(([x, z]) => at(x, 0, z, 1.6, r() * 6)), keep))),
    // (the banana plants, one model drawn twice, a little different in size and turn)
    place('banana', (m) => scene.add(instanced(m, PLANTS.map(([x, z], i) => at(x, 0, z, 1 - i * 0.06, i * 2.4 + 0.5)), keep))),
    place('mast', (m) => {
      m.position.set(MAST.x, 0, MAST.z);
      scene.add(m);
    }),
    place('cart', (m) => {
      m.position.set(CART.x, 0, CART.z);
      m.rotation.y = CART.turn;
      scene.add(m);
    }),
    // (the bell on the porch's swing, in place of the turned one, once it's here)
    place('bell', (m) => gate.hang(m)),
  ]);

  return {
    scene,
    portal,
    portalCenter,
    ready,
    setPower(p) {
      portalMat.uniforms.power.value = p;
      portalLight.intensity = 25 + p * 140;
    },
    update(dt, t, camera) {
      // (a palm the camera has come in among fades away, so its fronds never fill the view)
      if (camera) {
        let moved = false;
        PALMS.forEach(([x, z, s], i) => {
          const d = camera.position.distanceTo(crown.set(x, 7 * s, z));
          const f = Math.min(1, Math.max(0, (d - 3 * s) / (3.5 * s)));
          if (Math.abs(f - palmFade.array[i]) > 0.01) {
            palmFade.array[i] = f;
            moved = true;
          }
        });
        if (moved) palmFade.needsUpdate = true;
      }
      sky.material.uniforms.time.value = t;
      portalMat.uniforms.time.value = t;
      gate.update(t);
      bloom.update(t);
      stalls.update(t);
      air.value = t;
      lampLights.forEach((l, i) => (l.intensity = 5 * flicker(t, i * 3.1)));
      for (let i = 0; i < EMBERS; i++) {
        ep[i * 3 + 1] += ev[i] * dt;
        ep[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.2;
        if (ep[i * 3 + 1] > 22) spawn(i, false);
      }
      emberGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      disposed = true;
      for (const d of disposables) d.dispose?.();
      festival.dispose();
    },
  };
}
