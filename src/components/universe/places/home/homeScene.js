// Home’s own scene: what moves and what is built in code in the concourse
// (home.js says where; places/homeDress.js finds this by its name and steps
// it with who walks).
//
// The atrium: a false ceiling with a dome let into it, the sun in the dome
// among stars behind bronze ribs (one shader on the dome’s cap); downlights
// in the ceiling, a pool of light on the floor under each; and the orrery
// hung under the dome, over the way to the screen: the home sun, three
// armillary rings turning about it, and every world of the home system on
// its ring, the six stations each a lit pod in its own colour on an arm.
// Each hangs on the bearing it has from the sun on the map this moment
// (systems.js’s worldAt on worldsNow.js’s clock), so the six go round here as
// they do out there. Under it, the system drawn on the floor.
// The cantina: the bar (the inside kit’s), a glow under every hung lamp and
// its pool on the table. The garden: a pool with ripples going out from the
// bronze in its middle, four raised beds, grow lamps overhead and fireflies.
// The gallery: a globe of light turning on its stand. And the CC0 furniture
// everywhere (home.js’s furnitureOf, scripts/home-home-models.mjs), one
// instanced mesh a part of each model a room.
//
// Lit by the scene’s own lights; what glows here is unlit, past white for
// the bloom. Every object is given to its room (inRoom), so a room out of
// sight draws none of it, and nothing here is stepped while its room is not
// shown.
//
// The things to do (home.js’s todo): the postcards from the worlds lie on the tables, a card each, and E at
// one says what it says.
//
//   createScene({ tier, plan, inRoom, keep, load, shows }) → { ready, update(dt, me), use(spot), dispose() }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { partsOf } from '../insideDress';
import { SYSTEMS, systemOf, worldAt } from '../../systems';
import { worldsTime } from '../../worldsNow';
import { byId } from '../../universes';
import { ATRIUM, BAR, BED, GLOBE, ORRERY, POOL, barOf, bedsOf, furnitureOf, orreryPlace, postcardsOf } from './home';

const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
const WARM = [1.9, 1.5, 0.95];
const BRASS = '#c9a24a';
const UP = new THREE.Vector3(0, 1, 0);
const LAMP_H = 1.3; // a hung lamp’s own height, its rod above that
// the worlds of the home system that are no station, where the map gives one no colour of its own
const WORLD_HUES = ['#7fd4c8', '#bfe3ff', '#c9a0ff', '#ffb38a'];

// a soft round glow, white at its middle, for the pools of light and the sun’s halo
function glowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// the home system drawn on the floor under the orrery: its rings, a tick a twelfth, the sun’s rays
function inlayTexture(size, rings) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const m = size / 2;
  g.translate(m, m);
  g.strokeStyle = 'rgba(255,214,140,0.9)';
  g.lineCap = 'round';
  for (const [r, w] of rings) {
    g.lineWidth = w * size;
    g.beginPath();
    g.arc(0, 0, r * m, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 6 === 0;
    g.lineWidth = (long ? 0.006 : 0.003) * size;
    g.beginPath();
    g.moveTo(Math.sin(a) * m * (long ? 0.86 : 0.9), Math.cos(a) * m * (long ? 0.86 : 0.9));
    g.lineTo(Math.sin(a) * m * 0.94, Math.cos(a) * m * 0.94);
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.lineWidth = 0.004 * size;
    g.beginPath();
    g.moveTo(Math.sin(a) * m * 0.07, Math.cos(a) * m * 0.07);
    g.lineTo(Math.sin(a) * m * (i % 2 ? 0.12 : 0.17), Math.cos(a) * m * (i % 2 ? 0.12 : 0.17));
    g.stroke();
  }
  g.fillStyle = 'rgba(255,214,140,0.95)';
  g.beginPath();
  g.arc(0, 0, m * 0.05, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const DOME_FRAG = /* glsl */ `
uniform vec3 uSun;
uniform float uTime;
uniform float uSpan;
varying vec3 vDir;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = mix(vec3(0.02, 0.026, 0.06), vec3(0.07, 0.045, 0.07), d.y);
  vec3 cell = floor(d * 70.0);
  float h = hash(cell);
  float star = step(0.975, h) * smoothstep(0.42, 0.0, length(fract(d * 70.0) - 0.5));
  col += star * (0.65 + 0.35 * sin(uTime * 1.3 + h * 40.0)) * vec3(0.9, 0.95, 1.0) * 1.7;
  float c = max(dot(d, uSun), 0.0);
  float disc = smoothstep(0.9955, 0.9975, c);
  col += vec3(1.0, 0.7, 0.34) * (pow(c, 70.0) * 1.1 + pow(c, 9.0) * 0.32) + vec3(2.8, 2.2, 1.3) * disc;
  // the ribs: twelve meridians and three hoops, each a hand’s breadth, and the boss at the crown
  float theta = acos(clamp(d.y, -1.0, 1.0));
  float az = atan(d.x, d.z);
  float mer = abs(fract(az / 6.2831853 * 12.0) - 0.5) * (6.2831853 / 12.0) * length(d.xz);
  float hoop = abs(fract(theta / uSpan * 3.0 + 0.5) - 0.5) * (uSpan / 3.0);
  float rib = max(1.0 - smoothstep(0.011, 0.017, mer), 1.0 - smoothstep(0.011, 0.017, hoop));
  rib = max(rib, 1.0 - smoothstep(0.05, 0.06, theta));
  vec3 bronze = vec3(0.2, 0.14, 0.075) + vec3(0.5, 0.33, 0.14) * pow(c, 4.0);
  col = mix(col, bronze, rib);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const WATER_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const WATER_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float w = sin(r * 30.0 - uTime * 1.7) * 0.5 + 0.5;
  float w2 = sin(vUv.x * 19.0 + vUv.y * 13.0 + uTime * 0.8) * 0.5 + 0.5;
  vec3 col = mix(vec3(0.015, 0.09, 0.12), vec3(0.07, 0.3, 0.34), w * 0.4 + w2 * 0.25);
  col += vec3(1.0, 0.84, 0.55) * pow(w * w2, 5.0) * 0.8;
  gl_FragColor = vec4(col, 0.94);
  #include <colorspace_fragment>
}`;

const FLY_VERT = /* glsl */ `
attribute vec3 seed;
uniform float uTime;
uniform float uSize;
varying float vTwinkle;
void main() {
  vec3 p = position + vec3(sin(uTime * 0.31 * (0.5 + seed.x) + seed.y * 6.28), sin(uTime * 0.23 * (0.5 + seed.z) + seed.x * 6.28) * 0.6, cos(uTime * 0.27 * (0.5 + seed.y) + seed.z * 6.28)) * 0.9;
  vTwinkle = 0.55 + 0.45 * sin(uTime * (1.0 + seed.x * 2.0) + seed.z * 30.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.6 + seed.x) / max(0.5, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FLY_FRAG = /* glsl */ `
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vec3(1.5, 1.6, 0.7) * a * a * vTwinkle, 1.0);
  #include <colorspace_fragment>
}`;

export function createScene({ tier = 'high', plan, inRoom, keep, load, shows }) {
  const low = tier === 'low';
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h }]));
  const H = B.hall;
  const hz = (H.z0 + H.z1) / 2;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sv = new THREE.Vector3();
  let gone = false;
  const instanced = [];
  const mesh = (geometry, material, room, name, order = 0) => {
    const m = new THREE.Mesh(keep(geometry), material);
    m.name = name;
    if (order) m.renderOrder = order;
    return inRoom(room, m);
  };
  // one instanced mesh of `list` ([{ x, y, z, yaw?, s? | sx, sy, sz }]) in a room
  const many = (geometry, material, list, room, name) => {
    const m = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((f, i) => {
      q.setFromAxisAngle(UP, f.yaw ?? 0);
      m.setMatrixAt(i, m4.compose(v.set(f.x, f.y ?? 0, f.z), q, f.sx ? sv.set(f.sx, f.sy ?? 1, f.sz ?? f.sx) : sv.setScalar(f.s ?? 1)));
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.name = name;
    instanced.push(m);
    return inRoom(room, m);
  };
  const glowMap = keep(glowTexture(low ? 64 : 128));
  const warm = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(...WARM), toneMapped: false }));
  const pool = keep(new THREE.MeshBasicMaterial({ map: glowMap, color: new THREE.Color(1, 0.78, 0.5), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const stone = keep(new THREE.MeshStandardMaterial({ color: '#b9b2a4', roughness: 0.82, metalness: 0.05 }));
  const brass = keep(new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.32, metalness: 0.9 }));

  // ── the atrium’s ceiling: the soffit, the dome let into it, the lit ring round its mouth, the downlights ──
  const { soffit, dome } = ATRIUM;
  {
    const shape = new THREE.Shape();
    shape.moveTo(H.x0, H.z0);
    shape.lineTo(H.x1, H.z0);
    shape.lineTo(H.x1, H.z1);
    shape.lineTo(H.x0, H.z1);
    shape.closePath();
    shape.holes.push(new THREE.Path().absarc(0, hz, dome.r, 0, Math.PI * 2, true));
    const g = new THREE.ShapeGeometry(shape, low ? 24 : 48).rotateX(Math.PI / 2).translate(0, soffit, 0);
    mesh(g, keep(new THREE.MeshStandardMaterial({ color: '#cfc8ba', roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide })), 'hall', 'home-soffit');
    // (the drum from the soffit’s hole up to the dome’s foot, and the lit ring at the mouth)
    mesh(new THREE.TorusGeometry(dome.r, 0.16, 8, low ? 32 : 64).rotateX(Math.PI / 2).translate(0, soffit - 0.02, hz), warm, 'hall', 'home-dome-ring');
  }
  const R = (dome.r * dome.r + dome.rise * dome.rise) / (2 * dome.rise);
  const span = Math.asin(Math.min(1, dome.r / R));
  const domeMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide,
      uniforms: { uSun: { value: new THREE.Vector3(0.06, 0.94, -0.34).normalize() }, uTime: { value: 0 }, uSpan: { value: span } },
    }),
  );
  const domeMesh = mesh(new THREE.SphereGeometry(R, low ? 32 : 64, low ? 10 : 20, 0, Math.PI * 2, 0, span), domeMat, 'hall', 'home-dome');
  domeMesh.position.set(0, soffit + dome.rise - R, hz);
  {
    const lights = [];
    for (let x = H.x0 + 4; x < H.x1; x += 8)
      for (const z of [H.z0 + 3, hz, H.z1 - 3]) if (Math.hypot(x, z - hz) > dome.r + 1.5) lights.push({ x, z });
    many(keep(new THREE.CircleGeometry(0.42, 20).rotateX(Math.PI / 2)), warm, lights.map((l) => ({ ...l, y: soffit - 0.03 })), 'hall', 'home-downlights');
    many(flat, pool, [...lights.map((l) => ({ ...l, y: 0.045, s: 6.5 })), { x: 0, y: 0.045, z: hz, s: 19 }], 'hall', 'home-light-pools').renderOrder = 2;
  }

  // ── the orrery ──
  const system = SYSTEMS.find((s) => s.worlds.includes('home'));
  const stations = system.worlds.filter((id) => byId(id)?.kind === 'core');
  const others = system.worlds.filter((id) => byId(id)?.kind !== 'core').slice(0, 4);
  const centre = systemOf('home').ring.centre;
  const orrery = new THREE.Group();
  orrery.name = 'home-orrery';
  orrery.position.set(0, ORRERY.y, hz);
  inRoom('hall', orrery);
  const sun = new THREE.Mesh(keep(new THREE.SphereGeometry(ORRERY.sun, 32, 20)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.85), toneMapped: false })));
  const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowMap, color: new THREE.Color(1.3, 0.85, 0.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  halo.scale.setScalar(ORRERY.sun * 7);
  orrery.add(sun, halo);
  const seg = low ? 48 : 96;
  const armillary = [1.15, 1.45, 1.75].map((r, i) => {
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(r, 0.035 + i * 0.006, 8, seg)), brass);
    ring.rotation.set(0.5 + i * 0.9, i * 1.1, 0);
    orrery.add(ring);
    return ring;
  });
  // (what holds still: every world’s ring, the hub, and the rod up into the dome’s crown)
  const outs = others.map((_, i) => ORRERY.ring + ORRERY.step * (i + 1));
  const top = soffit + dome.rise - ORRERY.y;
  orrery.add(
    new THREE.Mesh(
      keep(
        mergeGeometries(
          [
            ...[ORRERY.ring, ...outs].map((r) => new THREE.TorusGeometry(r, 0.028, 6, seg).rotateX(Math.PI / 2)),
            new THREE.CylinderGeometry(0.05, 0.05, top - ORRERY.sun, 8).translate(0, ORRERY.sun + (top - ORRERY.sun) / 2, 0),
            new THREE.CylinderGeometry(0.3, 0.42, 0.22, 20).translate(0, top - 0.11, 0),
            new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16).translate(0, -ORRERY.sun - 0.1, 0),
          ].map((g) => (g.index ? g.toNonIndexed() : g)),
          false,
        ),
      ),
      brass,
    ),
  );
  // (what goes round: an arm and a pod a station, a globe a world beyond them)
  const armGeo = keep(new THREE.CylinderGeometry(0.02, 0.02, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5));
  const arms = new THREE.InstancedMesh(armGeo, brass, stations.length + others.length);
  const podGeo = keep(
    mergeGeometries(
      [new THREE.CylinderGeometry(0.2, 0.2, 0.07, 20), new THREE.TorusGeometry(0.27, 0.03, 6, 24).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8)].map((g) => g.toNonIndexed()),
      false,
    ),
  );
  const pods = new THREE.InstancedMesh(podGeo, brass, stations.length);
  const lampGeo = keep(new THREE.SphereGeometry(0.1, 12, 8));
  const lampMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, stations.length * 2);
  const colour = new THREE.Color();
  stations.forEach((id, i) => {
    colour.set(byId(id).accent ?? '#ffd27a').multiplyScalar(2.2);
    lamps.setColorAt(i * 2, colour);
    lamps.setColorAt(i * 2 + 1, colour);
  });
  const globes = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.2, 20, 14)), keep(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 })), Math.max(1, others.length));
  others.forEach((id, i) => globes.setColorAt(i, colour.set(byId(id)?.swatch ?? WORLD_HUES[i % WORLD_HUES.length])));
  globes.count = others.length;
  for (const o of [arms, pods, lamps, globes]) {
    o.frustumCulled = false;
    orrery.add(o);
  }
  const at = [0, 0, 0];
  const one = new THREE.Vector3(1, 1, 1);
  const flatQ = new THREE.Quaternion();
  function turnOrrery(t, clock) {
    let k = 0;
    const arm = (x, z, r) => {
      q.setFromAxisAngle(UP, Math.atan2(x, z));
      arms.setMatrixAt(k++, m4.compose(v.set(0, 0, 0), q, sv.set(1, 1, r)));
    };
    stations.forEach((id, i) => {
      const [x, z] = orreryPlace(worldAt(id, t, at), centre, ORRERY.ring);
      arm(x, z, ORRERY.ring - 0.2);
      q.setFromAxisAngle(UP, clock * 0.5 + i);
      pods.setMatrixAt(i, m4.compose(v.set(x, 0, z), q, one));
      lamps.setMatrixAt(i * 2, m4.compose(v.set(x, 0.3, z), flatQ, one));
      lamps.setMatrixAt(i * 2 + 1, m4.compose(v.set(x, -0.3, z), flatQ, one));
    });
    others.forEach((id, i) => {
      const [x, z] = orreryPlace(worldAt(id, t, at), centre, outs[i]);
      arm(x, z, outs[i] - 0.2);
      globes.setMatrixAt(i, m4.compose(v.set(x, 0, z), flatQ, sv.setScalar(1 + (i % 2) * 0.35)));
    });
    for (const o of [arms, pods, lamps, globes]) o.instanceMatrix.needsUpdate = true;
    armillary.forEach((ring, i) => {
      ring.rotation.set(0.5 + i * 0.9 + clock * (0.21 - i * 0.05), i * 1.1 + clock * (0.13 + i * 0.07), 0);
    });
  }
  // (the system on the floor under it)
  {
    const reach = ORRERY.ring + ORRERY.step * (others.length + 1.2);
    const rings = [[ORRERY.ring / reach, 0.006], ...outs.map((r) => [r / reach, 0.0035]), [0.97, 0.008]];
    const mat = keep(new THREE.MeshBasicMaterial({ map: keep(inlayTexture(low ? 512 : 1024, rings)), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    const m = mesh(new THREE.PlaneGeometry(reach * 2, reach * 2).rotateX(-Math.PI / 2), mat, 'hall', 'home-orrery-floor', 3);
    m.position.set(0, 0.05, hz);
  }

  // ── the cantina: the bar, and each hung lamp’s glow and its pool below ──
  const C = B.cantina;
  const furniture = furnitureOf(B);
  {
    const hung = furniture.filter((f) => f.piece === 'lamp');
    many(keep(new THREE.SphereGeometry(0.11, 12, 8)), warm, hung.map((f) => ({ x: f.x, y: f.y + 0.16, z: f.z })), 'cantina', 'home-lamp-bulbs');
    many(flat, pool, hung.map((f) => ({ x: f.x, y: 1.06, z: f.z, s: 2.6 })).concat(hung.map((f) => ({ x: f.x, y: 0.045, z: f.z, s: 5.5 }))), 'cantina', 'home-lamp-pools').renderOrder = 2;
    // (a line of light along the foot of the bar and along the ceiling over it)
    const bar = barOf(B);
    const strip = mergeGeometries([new THREE.BoxGeometry(0.06, 0.06, BAR.w - 0.3).translate(bar.x + BAR.d / 2 + 0.02, 0.09, bar.z), new THREE.BoxGeometry(0.08, 0.05, BAR.w + 2).translate(bar.x + 0.4, C.h - 0.06, bar.z)], false);
    // (and the rod each lamp hangs by)
    many(keep(new THREE.CylinderGeometry(0.018, 0.018, 1, 6).translate(0, 0.5, 0)), brass, hung.map((f) => ({ x: f.x, y: f.y + LAMP_H, z: f.z, sx: 1, sy: Math.max(0.01, C.h - f.y - LAMP_H), sz: 1 })), 'cantina', 'home-lamp-rods');
    mesh(strip, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.1, 0.35), toneMapped: false })), 'cantina', 'home-bar-strip');
  }
  const barIn = load(`/models/universe/inside/own-bar${low ? 'lo' : ''}.glb`)
    .then((gltf) => {
      const got = !gone && gltf && partsOf(gltf.scene);
      if (!got) return;
      const bar = barOf(B);
      // (as long as home.js’s BAR, whatever its file’s own length)
      const s = BAR.w / got.size[0];
      for (const part of got.parts) many(keep(part.geometry), keep(part.material), [{ x: bar.x, z: bar.z, yaw: bar.yaw, s }], 'cantina', 'home-bar');
    })
    .catch(() => null);

  // ── the garden: the pool and its plinth, the beds, the grow lamps, the fireflies ──
  const G = B.garden;
  const [gx, gz] = [(G.x0 + G.x1) / 2, (G.z0 + G.z1) / 2];
  const beds = bedsOf(B);
  const waterMat = keep(new THREE.ShaderMaterial({ vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, uniforms: { uTime: { value: 0 } } }));
  {
    const rim = (r, h, t) =>
      new THREE.LatheGeometry(
        [
          [r + t, 0],
          [r + t, h * 0.8],
          [r + t * 0.7, h],
          [r + t * 0.2, h],
          [r, h * 0.82],
          [r, 0],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        low ? 24 : 48,
      );
    const [px, pz] = [gx + POOL.x, gz + POOL.z];
    const stones = [rim(POOL.r - 0.3, POOL.rim, 0.3).translate(px, 0, pz), new THREE.CylinderGeometry(0.5, 0.72, 0.95, 24).translate(px, 0.475, pz), ...beds.map((b) => rim(BED.r - 0.25, BED.h + 0.08, 0.25).translate(b.x, 0, b.z))];
    mesh(mergeGeometries(stones.map((g) => (g.index ? g.toNonIndexed() : g)), false), stone, 'garden', 'home-garden-stone');
    mesh(mergeGeometries(beds.map((b) => new THREE.CircleGeometry(BED.r - 0.2, 32).rotateX(-Math.PI / 2).translate(b.x, BED.h, b.z)), false), keep(new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 1 })), 'garden', 'home-garden-soil');
    const water = mesh(new THREE.CircleGeometry(POOL.r - 0.3, 48).rotateX(-Math.PI / 2), waterMat, 'garden', 'home-pool');
    water.position.set(px, POOL.rim * 0.72, pz);
    // (grow lamps: a lit bar over each bed, and its pool on the leaves below)
    many(keep(new THREE.BoxGeometry(3.2, 0.08, 0.3)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.9, 1.5), toneMapped: false })), beds.map((b, i) => ({ x: b.x, y: G.h - 0.5, z: b.z, yaw: i % 2 ? 0.4 : -0.4 })), 'garden', 'home-grow-lamps');
    many(flat, pool, [...beds.map((b) => ({ x: b.x, y: 0.045, z: b.z, s: 8 })), { x: px, y: 0.045, z: pz, s: 10 }], 'garden', 'home-garden-pools').renderOrder = 2;
  }
  const flyMat = keep(new THREE.ShaderMaterial({ vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uSize: { value: 70 } } }));
  {
    const n = low ? 50 : 140;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 3);
    // (a fixed scatter: the same garden every visit)
    let s = 20261213;
    const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      pos.set([G.x0 + 1.5 + rand() * (G.x1 - G.x0 - 3), 0.6 + rand() * 4.2, G.z0 + 1.5 + rand() * (G.z1 - G.z0 - 3)], i * 3);
      seed.set([rand(), rand(), rand()], i * 3);
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(gx, 3, gz), 16);
    const points = new THREE.Points(g, flyMat);
    points.name = 'home-fireflies';
    inRoom('garden', points);
  }

  // ── the gallery: a globe of light on its stand, turning ──
  const O = B.gallery;
  const globeAt = [(O.x0 + O.x1) / 2, O.z1 - GLOBE.z];
  mesh(mergeGeometries([new THREE.CylinderGeometry(0.5, 0.62, 0.5, 24).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.09, 0.14, GLOBE.y - GLOBE.r - 0.5, 12).translate(0, 0.5 + (GLOBE.y - GLOBE.r - 0.5) / 2, 0), new THREE.TorusGeometry(GLOBE.r + 0.1, 0.035, 8, 48).translate(0, GLOBE.y, 0)].map((g) => g.toNonIndexed()), false), brass, 'gallery', 'home-globe-stand').position.set(globeAt[0], 0, globeAt[1]);
  const globe = new THREE.LineSegments(keep(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(GLOBE.r, low ? 2 : 3))), keep(new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 1.25, 1.7), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
  globe.name = 'home-globe';
  globe.position.set(globeAt[0], GLOBE.y, globeAt[1]);
  inRoom('gallery', globe);
  const core = mesh(new THREE.SphereGeometry(GLOBE.r * 0.32, 20, 14), warm, 'gallery', 'home-globe-core');
  core.position.copy(globe.position);
  many(flat, pool, [{ x: globeAt[0], y: 0.045, z: globeAt[1], s: 7 }], 'gallery', 'home-globe-pool').renderOrder = 2;

  // ── the furniture: one instanced mesh a part of each model a room ──
  const byPiece = new Map();
  for (const f of furniture) {
    if (!byPiece.has(f.piece)) byPiece.set(f.piece, []);
    byPiece.get(f.piece).push(f);
  }
  const furnished = Promise.all(
    [...byPiece].map(async ([piece, list]) => {
      const gltf = await load(`/models/universe/home/home/${piece}${CUTS[tier] ?? ''}.glb`).catch(() => null);
      const got = !gone && gltf && partsOf(gltf.scene);
      if (!got) return;
      const rooms = new Map();
      for (const f of list) {
        if (!rooms.has(f.room)) rooms.set(f.room, []);
        rooms.get(f.room).push(f);
      }
      for (const part of got.parts) {
        keep(part.geometry);
        keep(part.material);
        for (const [room, items] of rooms) many(part.geometry, part.material, items, room, `home-${piece}`);
      }
    }),
  );

  // ── the postcards (home.js’s postcardsOf): a card flat on its table, a little askew, its face the colour
  // of its world’s side of the card ──
  const cards = postcardsOf(B);
  const lines = new Map(cards.map((c) => [c.id, c.line]));
  const cardGeo = keep(new THREE.BoxGeometry(0.16, 0.006, 0.11));
  const cardMat = keep(new THREE.MeshStandardMaterial({ color: '#f1e6cf', roughness: 0.8, emissive: '#3a2f1c', emissiveIntensity: 0.6 }));
  const cardRooms = new Map();
  cards.forEach((c, i) => {
    if (!cardRooms.has(c.room)) cardRooms.set(c.room, []);
    cardRooms.get(c.room).push({ x: c.x, y: c.y, z: c.z, yaw: 0.4 + i * 1.1 });
  });
  for (const [room, list] of cardRooms) many(cardGeo, cardMat, list, room, 'home-postcards');

  let clock = 0;
  turnOrrery(worldsTime(), 0);
  return {
    ready: Promise.all([furnished, barIn]).then(() => undefined),
    // E at a postcard: what it says (the course and the bar open their sheets, homeSheets.jsx)
    use: (spot) => (lines.has(spot.use) ? { say: lines.get(spot.use) } : undefined),
    update(dt) {
      clock += dt;
      if (shows('hall')) {
        domeMat.uniforms.uTime.value = clock;
        turnOrrery(worldsTime(), clock);
      }
      if (shows('garden')) waterMat.uniforms.uTime.value = flyMat.uniforms.uTime.value = clock;
      if (shows('gallery')) globe.rotation.y = clock * 0.22;
    },
    dispose() {
      gone = true;
      for (const o of [arms, pods, lamps, globes, ...instanced]) o.dispose();
    },
  };
}
