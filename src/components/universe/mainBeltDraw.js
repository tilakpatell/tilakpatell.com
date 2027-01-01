// The main belt and the Trojans, drawn (mainBelt.js says where their orbits are; solarSystem.js's SOLAR_MINOR where
// Ceres, Vesta, Pallas and Hygiea are).
//
// From afar the belt is a band: thousands of its orbits, each a point at its place on its ellipse, faint and many,
// so the thick torus reads as a cloud round the Sun and the Trojans as two clouds on Jupiter's orbit. Close in a
// point is not drawn (a body there is a rock or nothing). Round the ship the belt is rocks, as sparse as the belt
// is there: a tile of rocks repeated in a 3 × 3 × 3 block about the ship (the block steps a tile at a time, and the
// tile is the same in every step, so nothing seen moves), each rock shown only where a draw against the density at
// its place on the map says a body is (densityField: the belt's middle the fullest, its edges and out of its
// thickness next to none, the Trojans' clouds about L4 and L5). The rocks are belt.js's (its shapes, the hero rocks,
// their spin and light), the four largest bodies spheres of their measured size, flattening and albedo. About those
// rocks, and a few on their own, small debris (tilePebbles) that the ship passes through: a second field of belt.js's
// in the same block, shown where its rock is, wearing the baked archetypes' far rung.
//
// createMainBelt(map, { tier, detail, small, jupiterAt, sunAt }) (`detail` the quality level in force, device()'s: the hero
//   rocks' rung, heroRocks.js;
//   `prepare(root)`, belt.js's: the scene compiles the hero rocks' shaders as they come) → { group, rocks, field, frame, update(cam, t, viewProjection,
//   focal), dispose() }: `rocks` and `frame` are the rock field the ship can hit (rockHits.js), `field` the
//   rocks' draw (hide, show)
// tileRocks({ size, count, seed }) → the tile's rocks, in the block's 27 copies (pure)
// shownAt(rock, corner, density, size) → whether a rock of the block, its middle at `corner`, is a body there (pure):
//   its draw against the density is a hash of the tile of the world it stands in and its place in the tile, so a rock
//   is the same, shown or not, whichever copy of the tile it is as the block steps (a draw a copy flipped about half
//   the rocks within 2,000 units of the ship at every step: scripts/belt-pop-count.mjs)
// tilePebbles(tile) → the debris of the block's 27 copies (pure): none bigger than PEBBLES.max, each with the rock
//   it goes with (its draw, and where it is shown from) or its own
// MAIN_TILE: the tile's side and rocks per tile; PEBBLES: the debris per tile; BAND_POINTS: the far band's points by level

import * as THREE from 'three';
import { createBelt, TONES } from './belt';
import { heroMaterial, loadBody } from './heroRocks';
import { densityField, eclipticAt, onMap, sampleBelt, sampleTrojans, longitudeOnMap, seeded } from './mainBelt';
import { SOLAR_MINOR } from './solarSystem';
import { SKY_FAR } from './deepspace';
import { sphereGeometry } from '../../lib/three/sphere';
import { loadTexture } from '../../lib/three/textures';
import { afterForeground } from './startAhead';

// (a tile 4,000 units on a side with 60 rocks: one about every 1,000 units where the belt is fullest, about a
// million kilometres on the site's law at 2.7 AU, as far apart as the kilometre-sized bodies are there)
export const MAIN_TILE = Object.freeze({ size: 4000, count: 60 });
export const BAND_POINTS = Object.freeze({ low: 16000, mid: 28000, high: 40000, ultra: 60000 });
// the bodies' shapes, flattened at the pole as measured (polar over equatorial axis)
const FLAT = { ceres: 892 / 964, vesta: 223 / 286, pallas: 448 / 550, hygiea: 0.96 };

export function tileRocks({ size = MAIN_TILE.size, count = MAIN_TILE.count, seed = 2026 } = {}) {
  const rand = seeded(seed);
  const tile = [];
  for (let i = 0; i < count; i++) {
    const shape = i % 40 === 39 ? 3 : i % 20 < 8 ? 0 : i % 20 < 15 ? 1 : 2;
    const grow = shape === 3 ? 2 : 1;
    const s = (0.15 + rand() ** 4 * 1.9) * 3 * grow;
    tile.push({ x: (rand() - 0.5) * size, y: (rand() - 0.5) * size, z: (rand() - 0.5) * size, s, sy: 0.7 + rand() * 0.6, sz: 0.8 + rand() * 0.4, rx: rand() * 6.3, ry: rand() * 6.3, rz: rand() * 6.3, shape, tone: Math.floor(rand() * TONES.length), tint: 0.75 + rand() * 0.45 });
  }
  const rocks = [];
  for (let ix = -1; ix <= 1; ix++)
    for (let iy = -1; iy <= 1; iy++)
      for (let iz = -1; iz <= 1; iz++)
        tile.forEach((o, k) => {
          // (`k` its place in the tile and `cell` its copy: shownAt draws for it by the world's tile it stands in)
          rocks.push({ x: o.x + ix * size, y: o.y + iy * size, z: o.z + iz * size, sx: o.s, sy: o.s * o.sy, sz: o.s * o.sz, rx: o.rx, ry: o.ry, rz: o.rz, shape: o.shape, tone: o.tone, tint: o.tint, r: o.s * Math.max(1, o.sy, o.sz) * 0.9, k, cell: [ix, iy, iz] });
        });
  return rocks;
}

// the debris: most of it swarming about the tile's rocks (spread evenly over a tile it would be under a pixel),
// the last few adrift on their own; `max` its largest half-axis, under the ship's length
export const PEBBLES = Object.freeze({ count: 260, loose: 20, max: 0.26, seed: 2027 });

export function tilePebbles({ size = MAIN_TILE.size, count = PEBBLES.count, loose = PEBBLES.loose, seed = PEBBLES.seed, parents = MAIN_TILE.count } = {}) {
  const rand = seeded(seed);
  const rocks = tileRocks({ size, count: parents }).filter((o) => !o.cell[0] && !o.cell[1] && !o.cell[2]);
  const tile = [];
  for (let i = 0; i < count; i++) {
    const at = i < count - loose ? rocks[i % rocks.length] : null;
    let p;
    if (at) {
      // (a direction, and a way out past the rock: thicker close in)
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const d = at.r * 2 + 1 + rand() ** 2 * 45;
      const w = Math.sqrt(1 - u * u) * d;
      p = [at.x + Math.cos(a) * w, at.y + u * d, at.z + Math.sin(a) * w];
    } else p = [(rand() - 0.5) * size, (rand() - 0.5) * size, (rand() - 0.5) * size];
    const s = 0.06 + rand() ** 3 * 0.14;
    tile.push({
      x: p[0], y: p[1], z: p[2], sx: s, sy: s * (0.7 + rand() * 0.6), sz: s * (0.8 + rand() * 0.4),
      rx: rand() * 6.3, ry: rand() * 6.3, rz: rand() * 6.3, shape: i % 3, tone: Math.floor(rand() * TONES.length), tint: 0.75 + rand() * 0.45,
      // (what shownAt draws for: its rock's place, or its own past the rocks' places in the tile)
      k: at ? at.k : parents + i, from: at ? [at.x, at.y, at.z] : p,
    });
  }
  const out = [];
  for (let ix = -1; ix <= 1; ix++)
    for (let iy = -1; iy <= 1; iy++)
      for (let iz = -1; iz <= 1; iz++)
        for (const o of tile) out.push({ ...o, x: o.x + ix * size, y: o.y + iy * size, z: o.z + iz * size, from: [o.from[0] + ix * size, o.from[1] + iy * size, o.from[2] + iz * size], r: Math.max(o.sx, o.sy, o.sz), cell: [ix, iy, iz] });
  return out;
}

// a uniform draw from whole numbers (the world's tile and a rock's place in it), the same wherever it is asked
const drawOf = (tx, ty, tz, k) => {
  let h = Math.imul(tx | 0, 374761393) ^ Math.imul(ty | 0, 668265263) ^ Math.imul(tz | 0, 1274126177) ^ Math.imul(k + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function shownAt(o, corner, density, size = MAIN_TILE.size) {
  const [cx, cy, cz] = Array.isArray(corner) ? corner : [corner.x, corner.y, corner.z];
  const u = drawOf(Math.round(cx / size) + o.cell[0], Math.round(cy / size) + o.cell[1], Math.round(cz / size) + o.cell[2], o.k);
  return u < density.at(cx + o.x, cy + o.y, cz + o.z);
}

const BAND_VERT = `
uniform vec3 uCam;
uniform float uDpr;
uniform float uSky;
attribute float aTone;
varying float vA;
varying float vTone;
void main() {
  float d = length(position - uCam);
  // (none close in, where a body is a rock or nothing; fainter with distance, as a body's light falls)
  vA = smoothstep(9000.0, 30000.0, d) * clamp(70000.0 / d, 0.0, 1.0);
  vTone = aTone;
  // (past the sky's distance a point rides in along its own direction, as deepspace.js's far places do: the camera's
  // far plane is 45,000 units, and the belt is 80,000 and more from Earth; its place on the sky is kept)
  vec3 rel = position - uCam;
  vec3 at = d > uSky ? uCam + rel * (uSky / d) : position;
  vec4 mv = modelViewMatrix * vec4(at, 1.0);
  gl_PointSize = 1.5 * uDpr;
  gl_Position = projectionMatrix * mv;
}`;
const BAND_FRAG = `
uniform float uAmount;
varying float vA;
varying float vTone;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = (1.0 - smoothstep(0.2, 0.5, length(c))) * vA * uAmount;
  if (a < 0.002) discard;
  gl_FragColor = vec4(mix(vec3(0.46, 0.44, 0.41), vec3(0.62, 0.59, 0.53), vTone) * a, 1.0);
}`;

const beltOrbits = ({ count, jupiterAt, sunAt }) => {
  const trojans = Math.round(count * 0.25);
  return [...sampleBelt(count - trojans, 4021), ...sampleTrojans(trojans, 4022, longitudeOnMap(jupiterAt, sunAt))];
};
// orbits' points, faint and many, as a band seen from afar (the Kuiper belt's too: outerDraw.js)
export function bandPoints(orbits, sunAt) {
  const pos = new Float32Array(orbits.length * 3);
  const tone = new Float32Array(orbits.length);
  const rand = seeded(4023);
  orbits.forEach((o, i) => {
    pos.set(onMap(eclipticAt(o), sunAt), i * 3);
    tone[i] = rand();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: BAND_VERT,
    fragmentShader: BAND_FRAG,
    uniforms: { uCam: { value: new THREE.Vector3() }, uDpr: { value: 1 }, uSky: { value: SKY_FAR }, uAmount: { value: 0.55 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.name = 'main-belt-band';
  points.frustumCulled = false;
  return points;
}

// the bodies drawn from a measured shape model, baked by scripts/asteroid-bake.mjs (public/models/universe/rocks/<id>-*):
// worn once its file comes, in the body's own colour, its geometry a unit sphere of equal volume scaled by its radius;
// the rest a sphere of their size, flattened as measured
export const BODY_MODELS = Object.freeze(['ceres', 'vesta', 'pallas']);
// and the bodies whose surface brightness comes from their mission's global mosaic (scripts/body-albedo.mjs:
// public/models/universe/rocks/<id>-albedo.json and its maps, 2,048 wide on Low and Mid, 4,096 from High up)
export const BODY_ALBEDO = Object.freeze(['ceres', 'vesta']);
export const albedoWidth = (detail) => (detail === 'low' || detail === 'mid' ? 2048 : 4096);

// the body's albedo map and its mean, or null where it has none or the files did not come
async function loadAlbedo(id, detail) {
  if (!BODY_ALBEDO.includes(id)) return null;
  try {
    const record = await (await fetch(`/models/universe/rocks/${id}-albedo.json`)).json();
    const level = record.levels.find((l) => l.width === albedoWidth(detail)) ?? record.levels[0];
    const map = await loadTexture(`/models/universe/rocks/${level.file}`, { color: false });
    return { map, mean: record.mean, west: record.west ?? 0 };
  } catch {
    return null;
  }
}

function minorBodies(tier, detail, prepare = null) {
  const seg = tier === 'low' ? [48, 32] : tier === 'ultra' ? [160, 100] : [96, 64];
  let gone = false;
  const bodies = SOLAR_MINOR.map((b) => {
    // (airless: lit by the Sun alone, no sky fill, as belt.js's rocks)
    const material = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.97, metalness: 0, envMapIntensity: 0 });
    const mesh = new THREE.Mesh(sphereGeometry(b.r, ...seg), material);
    mesh.name = 'minor-' + b.id;
    mesh.scale.y = FLAT[b.id] ?? 1;
    return { body: b, mesh };
  });
  const cancel = afterForeground(() => {
    if (gone) return;
    for (const one of bodies) {
      if (!BODY_MODELS.includes(one.body.id)) continue;
      // (the shape and the map together, so the body is not seen in one colour and then its own)
      Promise.all([loadBody(one.body.id, { detail }), loadAlbedo(one.body.id, detail)]).then(async ([hero, albedo]) => {
        if (gone || !hero) return;
        const { mesh, body } = one;
        const material = heroMaterial(hero, { color: body.color, still: true, albedo });
        if (prepare) {
          const stage = new THREE.Mesh(hero.geometry, material);
          stage.scale.setScalar(body.r);
          try {
            await prepare(stage);
          } catch {
            // (scene not ready to compile yet: show it and let it compile on first draw)
          }
          if (gone) {
            material.dispose();
            return;
          }
        }
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.geometry = hero.geometry;
        mesh.material = material;
        mesh.scale.setScalar(body.r);
        one.model = hero.rung;
      });
    }
  }, { priority: -2 });
  bodies.release = () => {
    gone = true;
    cancel();
  };
  return bodies;
}

export function createMainBelt(map, { tier = 'high', detail = tier, small = false, jupiterAt, sunAt, dpr = 1, prepare = null } = {}) {
  const group = new THREE.Group();
  group.name = 'main-belt';
  map.add(group);
  const band = bandPoints(beltOrbits({ count: small ? BAND_POINTS.low : BAND_POINTS[tier] ?? BAND_POINTS.high, jupiterAt, sunAt }), sunAt);
  band.material.uniforms.uDpr.value = dpr;
  group.add(band);
  const bodies = minorBodies(tier, detail, prepare);
  for (const { mesh } of bodies) group.add(mesh);
  const density = densityField({ samples: small ? 30000 : 60000, jupiterAt, sunAt });
  const rocks = tileRocks();
  const field = createBelt({ rocks, spin: 0, tier, detail, small, heroes: true, prepare });
  field.group.name = 'main-belt-rocks';
  group.add(field.group);
  // (the debris: drawn only, so never in `rocks` or the frame the ship's sweep reads; at the far rung whatever the
  // level, a pebble being a few pixels; a band of its own, so it takes none of the home belt's dust or shrinking)
  const pebbles = tilePebbles();
  const debris = createBelt({ rocks: pebbles, band: {}, spin: 0, tier: 'low', detail, small, heroes: false });
  debris.group.name = 'main-belt-debris';
  group.add(debris.group);
  const loose = new Uint8Array(pebbles.length);
  const corner = new THREE.Vector3(Infinity, 0, 0);
  const culled = new Uint8Array(rocks.length);
  const S = MAIN_TILE.size;
  // (re-dealt only as the block steps: which of its rocks a body is, by the density at each one's place)
  const deal = () => {
    let any = false;
    field.beginBatch?.();
    try {
      for (let i = 0; i < rocks.length; i++) {
        const o = rocks[i];
        const off = !shownAt(o, corner, density, S);
        if (off !== Boolean(culled[i])) (off ? field.hide : field.show)(i);
        culled[i] = off ? 1 : 0;
        if (!off) any = true;
      }
    } finally {
      field.endBatch?.();
    }
    field.group.visible = any;
    debris.beginBatch?.();
    try {
      for (let i = 0; i < pebbles.length; i++) {
        const o = pebbles[i];
        // (shown with its rock: the draw and the density both at the rock's place)
        const off = !shownAt({ x: o.from[0], y: o.from[1], z: o.from[2], k: o.k, cell: o.cell }, corner, density, S);
        if (off !== Boolean(loose[i])) (off ? debris.hide : debris.show)(i);
        loose[i] = off ? 1 : 0;
      }
    } finally {
      debris.endBatch?.();
    }
    debris.group.visible = any;
  };
  // (the rock field's frame for the ship's sweep: the block's own, its middle at `corner`)
  const frame = {
    local: (p) => ({ x: p.x - corner.x, y: p.y - corner.y, z: p.z - corner.z }),
    back: (p) => ({ x: p.x + corner.x, y: p.y + corner.y, z: p.z + corner.z }),
    near: (from) => field.group.visible && Math.abs(from.x - corner.x) < 1.5 * S && Math.abs(from.y - corner.y) < 1.5 * S && Math.abs(from.z - corner.z) < 1.5 * S,
    culled: (i) => culled[i] === 1,
  };
  return {
    group,
    rocks,
    field,
    frame,
    density,
    update(cam, t, viewProjection, focal) {
      band.material.uniforms.uCam.value.copy(cam);
      for (const { body, mesh } of bodies) mesh.position.fromArray(body.at);
      const x = Math.round(cam.x / S) * S;
      const y = Math.round(cam.y / S) * S;
      const z = Math.round(cam.z / S) * S;
      if (x !== corner.x || y !== corner.y || z !== corner.z) {
        corner.set(x, y, z);
        field.group.position.copy(corner);
        debris.group.position.copy(corner);
        deal();
      }
      if (field.group.visible) field.update(t, viewProjection, focal);
      if (debris.group.visible) debris.update(t, viewProjection, focal);
    },
    dispose() {
      field.dispose();
      debris.dispose();
      band.geometry.dispose();
      band.material.dispose();
      bodies.release();
      for (const { mesh } of bodies) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      group.removeFromParent();
    },
  };
}
