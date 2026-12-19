// The flight's ground in three.js: the sink ./groundCore.js drives. A leaf's
// transferred buffers are wrapped as a BufferGeometry (no normals worked out
// here: the worker's are already right at the edges), its bounds set from
// its square and its heights, under one root group the floating origin moves.
// One material for the whole planet: the walkable surfaces' own
// (lib/three/groundLook.js), the planet's palette by height and slope, its
// photo-scanned surface (sand, snow, needles, ash…) close up and seen from
// the air out to a couple of kilometres, layered on the strong tiers
// (splat), so the ground round a landing site looks as it does on foot; a generated sea's
// shore wears foam along its waterline (./shore.js). The clutter is three pools, one draw a
// kind (lib/three/pool.js), its slots taken as a leaf shows and freed as it
// hides.
//
// With `sun` (High and Ultra: ./flightLight.js's; the way to it, or for a sun
// that moves `{ ways, uniform }`, ./skyLook.js's two ways and the shader's
// uniform), each leaf comes with its
// own shade from the sun baked (./horizon.js, the `aLight` attribute), the
// material draws it (./flightShade.js), and the leaves take the sun's
// shadow map.
//
//   createGround(scene, { rt, spec, tier, palette, sun, warn, touch }) → { update(ship),
//     heightUnder(x, z), depthUnder(x, z), clear(shapes) (./groundCore.js's: no clutter in a crash's way),
//     onClear(fn) → off (another layer told the same shapes, at once with those held),
//     solidsNear(x, z, y, reach, tall) (the clutter a walker there meets: ./groundCore.js's),
//     topUnder(x, z, pad, y) (the ground and its clutter's tops:
//     ./groundCore.js's), setTime(t, at), kitsIn() → a promise (the kit's
//     models in or given up on: ./kitClutter.js's settled), stats() (groundCore's, and `geometries`: made and
//     not yet disposed), setTier(tier), materials, dispose() }

import * as THREE from 'three';
import { pool } from '../../../lib/three/pool';
import { grain, lumpy } from '../../../lib/three/grain';
import { groundMaterial as shadeGround } from '../../../lib/three/groundLook';
import { teachShade } from './flightShade';
import { codeOf } from './horizon';
import { astraSurface, scanFor, soilFor } from './astraSurface';
import { cloudWorld } from './astraGiant';
import { CLUTTER_KINDS, SOLID } from '../../../lib/land/flight/leafMesh';
import { MAX_DEPTH } from '../../../lib/land/flight/quadtree';
import { CITY_RINGS, cityLanesOf, cityModelsOf } from '../../../lib/land/flight/cityModels';
import { createCityTraffic } from './cityTraffic';
import { litWindows, weatherDown } from './cityGlow';
import { WORKER, createGroundCore, gridFor } from './groundCore';
import { createKitClutter } from './kitClutter';
import { soilPalette } from '../../../lib/land/flight/biomeTint';
import { grassRadius } from './tuftGrass';
import { createTuftField } from './tuftField';
import { shoreBand } from './shore';
import { touchScreen } from './water';
import { hostedDepth, hostedShade } from './hosted/depth';

// slots a kind, at most (halved on low)
export const CAP = { rock: 4000, spire: 600, debris: 2000, trunk: 3000, hive: 300, crystal: 800, block: 2000, tower: 6000, slab: 4000, needle: 4000, hero: 300 };
// the city kinds the film-made tower stands in for, close up
const CITY = new Set(['tower', 'needle']);
// a city kind's own models by ring, nearest first, and how many of each a level may draw: a few hundred of the
// full model, twice that of its light cut, and as many of its far cut as of the code-built shape it stands in for
const CITY_CAP = { near: (cap) => cap('hero'), mid: (cap) => cap('hero') * 2, far: (cap, kind) => cap(kind) };

// the scans close to the ground: the walking view fades them out by 90 m;
// the ship keeps them to 120 m, so they come in as it comes down to land,
// and past that the palette's own colour and noise carry the ground (a 6 m
// tile seen from a cruising ship repeats as a grid across the land)
const SCAN_FADE = { near: 20, far: 120 };

// the planet as the ground material reads a site: its ground look, its water
export function siteOf(spec) {
  const g = spec.ground ?? { palette: { ...spec.palette, hLow: 0, hHigh: 120 } };
  return { ground: { ...g, palette: soilPalette(spec, g.palette), detailLook: { ...(g.detailLook ?? {}), ...SCAN_FADE } }, water: spec.water ?? null };
}

// (a generated planet's round ground leans toward its biomes' tints, each
// leaf's vertices carrying them: lib/land/flight/biomeTint.js)
// (and a generated sea's shore, foam along the ground's own waterline: ./shore.js)
function groundMaterial(spec, tier, touch, fronts) {
  const site = siteOf(spec);
  const scans = scanFor(spec, tier, touch ?? touchScreen());
  // One scan set per flight. The older surfaces retain their own scans.
  if (scans) site.ground.detail = null;
  const { material } = shadeGround(site, { small: tier === 'low', splat: tier === 'high' || tier === 'ultra', biome: Boolean(spec.round) });
  material.name = 'flight-ground';
  if (spec.round) material.defines.HOUSE_RADIAL_FOG = 1;
  // A cloud deck has no opaque floor. Keep the leaf and its heights alive
  // for navigation while the sky integrates the gas along the whole ray.
  if (cloudWorld(spec)) material.visible = false;
  const surface = astraSurface(material, spec, { tier, scans, fronts, grass: grassRadius(tier, touch ?? touchScreen()), soil: soilFor(spec, tier, touch ?? touchScreen()) });
  const shore = shoreBand(material, spec, { tier, ...(touch === undefined ? {} : { touch }) });
  return { material, surface, shore };
}

// the clutter's shapes, code-built (a row's scale is 0.7…1.3 of each, times
// its planet's `size` for the kind). Thousands are drawn at once, so the
// low tier keeps the fewer sides they had, and a rock its twenty faces,
// shaded round (the house style's cheaper low tier); a rock is finer as
// the tier rises
function clutterGeometry(kind, tier = 'mid') {
  const low = tier === 'low';
  // a tree: a bare trunk and a crown, 80 m (Endor's redwoods; scaled down, an orchard's)
  if (kind === 'trunk') {
    const trunk = new THREE.CylinderGeometry(1.6, 2.6, 60, low ? 6 : 12);
    trunk.translate(0, 30, 0);
    const crown = new THREE.ConeGeometry(9, 30, low ? 6 : 12);
    crown.translate(0, 64, 0);
    return merge([trunk, crown]);
  }
  // a hive: a lumpy tapering tower, 60 m (Geonosis's)
  if (kind === 'hive') {
    const g = new THREE.CylinderGeometry(3, 9, 60, low ? 7 : 12, 4);
    g.translate(0, 30, 0);
    return g;
  }
  // a crystal: a long octahedron, 20 m, leaning (Cybertron's Manganese forests)
  if (kind === 'crystal') {
    // faceted: a crystal, its planes are its shape
    const g = new THREE.OctahedronGeometry(4, 0);
    g.scale(0.8, 2.6, 0.8);
    g.rotateZ(0.2);
    g.translate(0, 9, 0);
    return g;
  }
  // a city's towers, 100 m tall at scale 1 within SOLID's footprints: a
  // stepped tower with a spire, a broad slab, a round needle (Galactic City's
  // three silhouettes; the film-made tower stands in close up)
  if (kind === 'tower') {
    const r = SOLID.tower.r;
    const tiers = [
      [r * 2, 40, 0],
      [r * 1.6, 30, 40],
      [r * 1.1, 22, 70],
    ].map(([w, h, y]) => new THREE.BoxGeometry(w, h, w).translate(0, y + h / 2, 0));
    const spire = new THREE.CylinderGeometry(0.4, 1.4, 8, 6).translate(0, 96, 0);
    return merge([...tiers, spire]);
  }
  if (kind === 'slab') {
    const r = SOLID.slab.r;
    return merge([new THREE.BoxGeometry(r * 2, 70, r * 1.1).translate(0, 35, 0), new THREE.BoxGeometry(r * 1.6, 30, r * 0.8).translate(0, 85, 0)]);
  }
  if (kind === 'needle') {
    const r = SOLID.needle.r;
    return merge([new THREE.CylinderGeometry(r * 0.65, r, 88, 12).translate(0, 44, 0), new THREE.ConeGeometry(r * 0.65, 12, 12).translate(0, 94, 0)]);
  }
  // a block: a 6 m cube on the ground (the pixel world's)
  if (kind === 'block') {
    const g = new THREE.BoxGeometry(6, 6, 6);
    g.translate(0, 3, 0);
    return g;
  }
  if (kind === 'rock') {
    // (seen from the air: 20, 80 or 180 faces, by the tier)
    const g = lumpy(3, { detail: low ? 0 : tier === 'mid' ? 1 : 2, seed: 5, amount: 0.28, squash: [1.2, 0.6, 1] });
    g.translate(0, 0.6, 0);
    return g;
  }
  if (kind === 'spire') {
    const g = new THREE.ConeGeometry(3, 26, 5);
    g.translate(0, 12, 0);
    return g;
  }
  const g = new THREE.BoxGeometry(4, 1.4, 2.6);
  g.rotateZ(0.25);
  g.translate(0, 0.4, 0);
  return g;
}

// several geometries as one (each non-indexed, so their attributes line up)
function merge(parts) {
  const flat = parts.map((g) => g.toNonIndexed());
  const n = flat.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of flat) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  for (const g of parts) g.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// A city's facades: lit windows read from where a face is in the world, so
// every tower's windows are 4 × 3.5 m however tall it's scaled, and about a
// third of them lit, warm, at the city's dusk
export function cityMaterial(colour) {
  const m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.15 });
  m.name = 'flight-city';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCityW;\nvarying vec3 vCityN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
#ifdef USE_INSTANCING
vCityW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
vCityN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
vCityW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vCityN = normalize(mat3(modelMatrix) * objectNormal);
#endif`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCityW;\nvarying vec3 vCityN;\nfloat cityHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // each tower its own stone: a tint by the lot it stands on
  float t = cityHash(floor(vCityW.xz / 150.0) + 7.3);
  diffuseColor.rgb *= mix(vec3(0.82, 0.8, 0.84), vec3(1.18, 1.12, 1.04), t);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // floors 3.5 m apart, panes 4 m wide, lit in runs along a floor (an
  // office lit, the next dark) as the films' towers are at dusk; where a
  // pane is smaller than a pixel the pattern gives way to its average, so a
  // far tower glows evenly instead of shimmering
  float side = 1.0 - abs(vCityN.y);
  float u = abs(vCityN.x) > 0.5 ? vCityW.z : vCityW.x;
  vec2 cell = vec2(u / 4.0, vCityW.y / 3.5);
  vec2 f = fract(cell);
  float pane = step(0.14, f.x) * step(f.x, 0.86) * step(0.25, f.y) * step(f.y, 0.8);
  float run = cityHash(vec2(floor(cell.x / 6.0), floor(cell.y)) + floor(vCityW.xz / 150.0));
  float lit = step(0.72, run) * step(0.25, cityHash(floor(cell)));
  float near = clamp(1.6 - max(fwidth(cell.x), fwidth(cell.y)) * 2.0, 0.0, 1.0);
  float glow = mix(0.13, pane * lit, near);
  totalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * glow * side * 1.4;
  diffuseColor.rgb *= 1.0 - pane * side * 0.25 * near;
}`,
      );
  };
  m.customProgramCacheKey = () => 'flight-city';
  return m;
}

// the film-made tower (galaxy/surface/catalog's corutower) as one geometry
// standing on y = 0, 100 m tall, its material as made; null if it has none
export function heroOf(root) {
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => o.isMesh && meshes.push(o));
  if (!meshes.length) return null;
  // (read through the accessors: the made models' positions are quantised,
  // KHR_mesh_quantization's integers, which a matrix applied in place would
  // overflow; and copied a value at a time: a spread of a few hundred
  // thousand overflows the stack)
  const count = meshes.reduce((a, o) => a + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count), 0);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let hasUv = true;
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let o3 = 0;
  for (const o of meshes) {
    const g = o.geometry;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    if (!U) hasUv = false;
    nm.getNormalMatrix(o.matrixWorld);
    const n = g.index ? g.index.count : P.count;
    for (let k = 0; k < n; k++, o3++) {
      const i = g.index ? g.index.getX(k) : k;
      v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      pos[o3 * 3] = v.x;
      pos[o3 * 3 + 1] = v.y;
      pos[o3 * 3 + 2] = v.z;
      if (N) {
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[o3 * 3] = v.x;
        nor[o3 * 3 + 1] = v.y;
        nor[o3 * 3 + 2] = v.z;
      }
      if (U) {
        uv[o3 * 2] = U.getX(i);
        uv[o3 * 2 + 1] = U.getY(i);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (meshes.every((o) => o.geometry.attributes.normal)) out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  else out.computeVertexNormals();
  if (hasUv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingBox();
  const b = out.boundingBox;
  const k = 100 / Math.max(1e-3, b.max.y - b.min.y);
  out.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  out.scale(k, k, k);
  return { geometry: out, material: meshes[0].material };
}

// A pool that draws only as far as its highest slot in use: an instanced
// mesh sends every instance it counts to the graphics chip, slots scaled to
// nothing among them, and 300 empty film-made towers are 5.7 million
// triangles a frame. (lib/three/pool's take hands out the lowest free slot
// first, so the slots in use stay packed low.)
function counted(p) {
  p.mesh.count = 0;
  const take = p.take;
  const free = p.free;
  const used = new Set();
  p.take = () => {
    const i = take();
    if (i >= 0) {
      used.add(i);
      if (i + 1 > p.mesh.count) p.mesh.count = i + 1;
    }
    return i;
  };
  p.free = (i) => {
    free(i);
    used.delete(i);
    while (p.mesh.count > 0 && !used.has(p.mesh.count - 1)) p.mesh.count--;
  };
  return p;
}

// a leaf that came without its horizon, under a sun that moves: level both ways, the whole sky
function levelLight(count) {
  const out = new Uint8Array(count * 3);
  const level = codeOf(0);
  for (let i = 0; i < out.length; i += 3) {
    out[i] = out[i + 1] = level;
    out[i + 2] = 255;
  }
  return out;
}

function three(scene, spec, tier, palette, kitsOf, sun = null, touch, fronts, shade = false) {
  const root = new THREE.Group();
  root.name = 'flight-ground';
  scene.add(root);
  // (a hosted planet's leaves hold Astra's hills in the depth and draw nothing: Astra draws its ground, ./hosted/depth.js)
  // (with `shade`, the sun's shadow on Astra's ground: they take the squares and multiply Astra's colour by the light kept)
  const hostedLeaf = spec.hosted ? (shade ? hostedShade : hostedDepth)(spec.round.radius) : null;
  const { material, surface, shore } = spec.hosted ? { material: hostedLeaf, surface: null, shore: null } : groundMaterial(spec, tier, touch, fronts);
  const shaded = Boolean(spec.hosted && shade) && teachShade(material, { horizon: false });
  // (its own shade, and the shadow map's edge, before its first draw: chained after the look and the shore)
  // (a sun that moves, `{ ways, uniform }`: the leaf keeps its horizon and the shader the sun's height)
  const turning = sun && !Array.isArray(sun) ? sun : null;
  const lit = Boolean(sun) && !spec.hosted && teachShade(material, { horizon: true, sun: turning?.uniform ?? null });
  const biome = Boolean(spec.round);
  // (a named world on Astra's ground: its scattered models are the owner's and are dressed as on its hand-made
  // ground, in its own palette and none of Astra's: lib/land/flight/namedSpec.js's `dress`)
  const worn = spec.dress ? { ...spec, astra: null, hosted: null, round: null, ground: null, palette: spec.dress.palette } : spec;
  // (a generated planet's trees in the accent its ground wears, so they aren't its ground's own
  // high: an ocean's variety accent is its sea, a lava world's its glow; the fifty's in the high)
  const trunk = biome && !spec.dress ? (spec.ground?.palette ?? spec.palette).accent ?? spec.palette.high : worn.palette.high;
  const colours = { rock: worn.palette.rock, spire: worn.palette.accent, debris: palette[4], trunk, hive: worn.palette.rock, crystal: worn.palette.accent, block: worn.palette.rock };
  // a pool only for the kinds this planet names: one draw each
  const named = new Set((spec.clutter ?? []).flatMap((c) => c.kinds ?? [c.kind]));
  // (the facades lighter than the floor: Galactic City's pale stone and metal at dusk)
  const city = [...named].some((k) => SOLID[k]) ? cityMaterial(new THREE.Color(worn.palette.high).lerp(new THREE.Color('#c8bcb0'), 0.6)) : null;
  const cap = (kind) => (tier === 'low' ? CAP[kind] / 2 : CAP[kind]);
  const pools = CLUTTER_KINDS.map((kind) => {
    if (!named.has(kind)) return null;
    const material = SOLID[kind] ? city : new THREE.MeshLambertMaterial({ color: colours[kind] });
    if (cloudWorld(spec)) material.visible = false;
    if (kind === 'rock') grain(material, 'stone', { tier });
    const p = counted(pool(clutterGeometry(kind, tier), material, cap(kind), `flight-${kind}`));
    p.mesh.castShadow = p.mesh.receiveShadow = false;
    root.add(p.mesh);
    return p;
  });
  // the kits' models for the kinds the planet names one for (./kitClutter.js): the rest stay code-built
  const kits = ((!spec.hosted || spec.dress) && kitsOf?.(root, { spec: worn, tier, touch: touch ?? touchScreen() })) || null;
  // the film-made tower, once it's in (heroTower): the city's nearest leaves wear it
  let hero = null;
  // the city's own models, once each is in (cityModel): '<kind>:<ring>' → its pool. A ring is how far the leaf is:
  // near (the 256 m leaves), mid (the 512 m ones), far (the rest). A tower wears its ring's model, or the next
  // further one's while its own is not in, or the code-built shape while none is
  const cityPools = new Map();
  // (and its air traffic, lanes of lights along the lot grid's streets: ./cityTraffic.js)
  const lots = (spec.clutter ?? []).find((c) => c.grid);
  const lanes = city && lots && !cloudWorld(spec) ? cityLanesOf(spec.id) : null;
  const traffic = lanes ? createCityTraffic(root, { grid: lots.grid, heights: lanes.heights, seed: spec.seed, tier }) : null;
  let cityEpoch = 0;
  // (a kind that has a model coming is not drawn as its code-built shape meanwhile: a stand-in seen while the real
  // model loads is a fault, docs/health/GRAPHICS.md. Once the models are in or given up on (citySettled), a kind
  // with none after all wears the shape, so a city is never left bare by a model that did not come)
  const awaited = city ? cityModelsOf(spec.id) : null;
  let citySettled = false;
  const cityOf = (name, d) => {
    const from = d === MAX_DEPTH ? 0 : d === MAX_DEPTH - 1 ? 1 : 2;
    for (let i = from; i < CITY_RINGS.length; i++) if (cityPools.has(`${name}:${CITY_RINGS[i]}`)) return `${name}:${CITY_RINGS[i]}`;
    return null;
  };
  const boxes = new Map(); // kind → the code-built shape's { r, h }, a row's scale 1
  // (the pool reads plain arrays)
  const pos = [0, 0, 0];
  const q = [0, 0, 0, 1];

  let live = 0; // geometries made and not yet disposed
  return {
    root,
    shore,
    surface,
    live: () => live,
    materials: [material, ...new Set(pools.filter(Boolean).map((p) => p.mesh.material))],
    // the film-made tower's geometry and material (heroOf's): from now on the
    // city's nearest leaves stand it in for their towers and needles
    heroTower(made) {
      if (hero || !made || !city) return null;
      hero = counted(pool(made.geometry, made.material, cap('hero'), 'flight-hero'));
      hero.mesh.castShadow = hero.mesh.receiveShadow = false;
      root.add(hero.mesh);
      return hero.mesh;
    },
    // a city kind's own model for a ring (heroOf's geometry and material): from now on the leaves of that ring
    // stand it in for the code-built shape
    cityModel(kind, ring, made) {
      const key = `${kind}:${ring}`;
      if (!made || !city || !SOLID[kind] || !CITY_RINGS.includes(ring) || cityPools.has(key)) return null;
      // (its windows lit from inside: ./cityGlow.js)
      // (and its levels weathered, clean at the crown, worse by the level down)
      const p = counted(pool(weatherDown(made.geometry, made.material), litWindows(made.material), CITY_CAP[ring](cap, kind), `flight-city-${kind}-${ring}`));
      p.mesh.castShadow = p.mesh.receiveShadow = false;
      root.add(p.mesh);
      cityPools.set(key, p);
      cityEpoch++;
      return p.mesh;
    },
    // the model its nearest traffic is drawn as (./cityTraffic.js's setShips): the meshes made, to be adopted
    cityShips: (models) => traffic?.setShips(models) ?? [],
    // the city's models are all in, or given up on: from now a kind with no model wears its code-built shape
    citySettled() {
      if (citySettled) return;
      citySettled = true;
      cityEpoch++;
    },
    add(leaf, a) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.positions, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normals, 3));
      g.setIndex(new THREE.BufferAttribute(a.indices, 1));
      // (the biomes' tints, read 0…1, wrapped as they came: a Uint8BufferAttribute would copy
      // them; a leaf that came without leans nowhere, never toward black)
      if (biome) g.setAttribute('aTint', new THREE.BufferAttribute(a.tints ?? new Uint8Array((a.positions.length / 3) * 4), 4, true));
      if (surface) {
        let climate = a.climate;
        if (!climate) {
          climate = new Uint8Array((a.positions.length / 3) * 4);
          for (let i=0;i<climate.length;i+=4) climate[i]=climate[i+1]=128;
        }
        g.setAttribute('aClimate', new THREE.BufferAttribute(climate, 4, true));
      }
      // (its own shade, read 0…1; a leaf that came without is in full sun and sky, never black)
      if (lit && turning) g.setAttribute('aLight', new THREE.BufferAttribute(a.light ?? levelLight(a.positions.length / 3), 3, true));
      else if (lit) g.setAttribute('aLight', new THREE.BufferAttribute(a.light ?? new Uint8Array((a.positions.length / 3) * 2).fill(255), 2, true));
      let lo = Infinity, hi = -Infinity;
      for (const h of a.heights) {
        if (h < lo) lo = h;
        if (h > hi) hi = h;
      }
      // Include the actual edge drop, which grows with sample spacing
      // on generated worlds. The collision heights exclude those vertices.
      for (let i = a.heights.length * 3 + 1; i < a.positions.length; i += 3) lo = Math.min(lo, a.positions[i]);
      const half = leaf.size / 2, mid = (hi - lo) / 2;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(half, lo + mid, half), Math.hypot(half, half, mid));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(0, lo, 0), new THREE.Vector3(leaf.size, hi, leaf.size));
      const mesh = new THREE.Mesh(g, material);
      mesh.name = leaf.key;
      mesh.receiveShadow = lit || shaded;
      if (shaded) mesh.userData.receiveOnly = true;
      mesh.position.set(leaf.x0, 0, leaf.z0);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.visible = false;
      root.add(mesh);
      live++;
      return mesh;
    },
    show(mesh, on) {
      mesh.visible = on;
    },
    remove(mesh) {
      root.remove(mesh);
      mesh.geometry.dispose();
      live--;
    },
    clutterAdd(all, leaf) {
      const slots = [];
      const kitted = kits?.add(all);
      const rows = kitted?.key ? kitted.rest : all;
      for (let i = 0; i < (kitted?.kitted ?? 0); i++) slots.push(['kit', kitted.key]);
      const near = hero && leaf?.d === MAX_DEPTH;
      for (let r = 0; r < rows.length; r += 6) {
        const name = CLUTTER_KINDS[rows[r + 5]];
        // (the owner's film-made tower stays the nearest towers'; a needle wears it only while it has no model of its own)
        const own = SOLID[name] ? cityOf(name, leaf?.d) : null;
        const kind = near && CITY.has(name) && (name === 'tower' || !own) ? 'hero' : (own ?? rows[r + 5]);
        if (kind === rows[r + 5] && awaited?.[name] && !citySettled) continue;
        const p = kind === 'hero' ? hero : own === kind ? cityPools.get(kind) : pools[kind];
        const i = p?.take() ?? -1;
        // (a pool full: that one isn't drawn, nothing else gives)
        if (i < 0) continue;
        pos[0] = rows[r];
        pos[1] = rows[r + 1];
        pos[2] = rows[r + 2];
        // a turn about the vertical, as a quaternion
        q[1] = Math.sin(rows[r + 3] / 2);
        q[3] = Math.cos(rows[r + 3] / 2);
        p.place(i, pos, q, rows[r + 4]);
        // (one slot an entry: the core counts the clutter by them)
        slots.push([kind, i]);
      }
      return slots;
    },
    clutterFree(slots) {
      for (const [kind, i] of slots) (kind === 'kit' ? kits : kind === 'hero' ? hero : (cityPools.get(kind) ?? pools[kind])).free(i);
    },
    moveTo(at) {
      root.position.set(-at[0], -at[1], -at[2]);
    },
    tick: (ship) => {
      kits?.update(ship);
      traffic?.update(ship, performance.now() / 1000);
    },
    kitOf: (pack, name) => kits?.kit?.(pack, name) ?? null,
    kitStats: () => kits?.stats() ?? null,
    // (on by one as each kit kind comes in: the core puts shown leaves' clutter in again)
    clutterEpoch: () => (kits?.epoch?.() ?? 0) + cityEpoch,
    // a kind's footprint and height as drawn, a row's scale 1: the kit's model once it's in, else the code-built shape's box
    extentOf(kind, x, z) {
      const kit = kits?.extent?.(kind, x, z);
      if (kit) return kit;
      const p = pools[kind];
      if (!p) return null;
      if (!boxes.has(kind)) {
        const g = p.mesh.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const b = g.boundingBox;
        boxes.set(kind, { r: Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), h: b.max.y });
      }
      return boxes.get(kind);
    },
    kitsIn: () => Promise.all([kits?.settled, surface?.ready]),
    dispose() {
      scene.remove(root);
      kits?.dispose();
      surface?.dispose();
      for (const p of new Set(pools)) p?.dispose();
      // (the hero's geometry is ours, its material the loaded model's: the asset cache's to free)
      if (hero) hero.mesh.geometry.dispose();
      traffic?.dispose();
      material.dispose();
    },
  };
}

// (a hosted planet's cover is Astra's: no tufts of the site's)
const noTufts = { update() {}, clear() {}, setWind() {}, stats: () => null, dispose() {} };

// (the kits' maps are read on a canvas: with no page, in Node, the clutter stays code-built)
const pageKits = (root, opts) => (typeof document === 'undefined' ? null : createKitClutter(root, opts));

export function createGround(scene, { rt, spec, tier = 'mid', palette, sun = null, warn, kits = pageKits, touch, fronts, hostedShade: shade = false }) {
  rt.workers.define(WORKER, () => new Worker(new URL('./terrain.worker.js', import.meta.url), { type: 'module' }));
  const coarse = touch ?? touchScreen();
  const sink = three(scene, spec, tier, palette, kits, sun, coarse, fronts, shade);
  // (the worker is asked with the ways alone: the uniform is the page's)
  const core = createGroundCore({ workers: rt.workers, sink, spec, tier, touch: coarse, sun: sun && !Array.isArray(sun) ? { ways: sun.ways } : sun, warn });
  // the clearings (clear()), held for the visit, and every other layer that clears by them (onClear)
  let held = [];
  const clearers = new Set();
  core.origin(rt.origin?.at ?? [0, 0, 0]);
  // a generated world's cover thick round the eye, from the kit's own model (./tuftField.js)
  const tufts = spec.hosted ? noTufts : createTuftField(sink.root, { workers: rt.workers, spec, tier, touch: coarse, n: gridFor(tier), kitOf: sink.kitOf, depthUnder: (x, z) => core.depthUnder(x, z), heightUnder: (x, z) => core.heightUnder(x, z) });
  // (the tufts cleared by a crash's way as the clutter is: one of the layers onClear tells)
  clearers.add(tufts.clear);
  return {
    root: sink.root,
    materials: sink.materials,
    update: (ship) => {
      core.update(ship);
      sink.tick(ship);
      tufts.update(ship);
    },
    heightUnder: (x, z) => core.heightUnder(x, z),
    topUnder: (x, z, pad, y) => core.topUnder(x, z, pad, y),
    solidsNear: (x, z, y, reach, tall) => core.solidsNear(x, z, y, reach, tall),
    // a crash's way: the clutter's (./groundCore.js's clear) and every layer's that asked (onClear)
    clear(shapes = []) {
      held = shapes.map(({ a, b = a, r }) => ({ a: [a[0], a[1]], b: [b[0], b[1]], r }));
      core.clear(held);
      for (const fn of clearers) fn(held);
    },
    // another layer (a grass's tufts) cleared by the same shapes: called with each set, at once with
    // the one held if there is one; groundCore's inClearing(x, z, shapes) is the one test → off()
    onClear(fn) {
      clearers.add(fn);
      if (held.length) fn(held);
      return () => clearers.delete(fn);
    },
    depthUnder: (x, z) => core.depthUnder(x, z),
    origin: (at) => core.origin(at),
    // All three layers follow the same time and floating origin.
    setTime(t, at, sky) {
      sink.shore?.set(t, at);
      sink.surface?.set(t, at, sky);
      tufts.setWind(t, sky?.weathering?.wind);
    },
    setTier: (t) => core.setTier(t),
    heroTower: (made) => sink.heroTower(made),
    cityModel: (kind, ring, made) => sink.cityModel(kind, ring, made),
    citySettled: () => sink.citySettled(),
    cityShips: (models) => sink.cityShips(models),
    // the kit's models in, or given up on (none: at once): what prepare waits for, bounded
    kitsIn: () => sink.kitsIn(),
    stats: () => ({ ...core.stats(), geometries: sink.live(), kit: sink.kitStats(), tufts: tufts.stats() }),
    dispose() {
      tufts.dispose();
      core.dispose();
      sink.dispose();
    },
  };
}
