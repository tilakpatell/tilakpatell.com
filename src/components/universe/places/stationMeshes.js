// A planned station made into meshes: one instanced mesh a slot of its hull
// (stationPlans.js's buildStation, lib/three/hull's materials) and one for
// its rocks, so every station of a model in view is the same few draws.
//
// DETAIL: { [level]: the plan's detail }; FAR: the far cut's; SHADOW: { cast, receive }: the slots that throw
// the key's shadow and take it
// stationMeshes(model, { level, far, max, renderer, materials, build }) → Promise<{ meshes, blink, triangles, dispose() }>
//   meshes: InstancedMesh[], each with an instanceColor, count 0, hidden, not culled as one (its
//   instances are a system apart); blink: the running lights' mesh, whose material stationLook.js dims
//   and lights; materials: a test's stand-in for hullMaterials; build: (model, { detail }) → the plan built,
//   or a promise of it (stationLook.js's, in a worker; here, on the page)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRIME, RoomMaterial, hullGeometry, hullMaterials } from '../../../lib/three/hull/materials';
import { glintGeometry, glintMaterial } from './stationGlints';
import { PART } from './stationKitSizes';
import { stone } from '../../../lib/three/stone';
import { FINE } from '../../../lib/three/hull/build';
import { buildStation } from './stationPlans';

// (Low builds the same parts as the rest, its fine ones too: lib/three/hull's FINE, fewer segments round; the rule
// that every level is the same picture, measured at 63,400 triangles a station against 14,900 at 0.45)
export const DETAIL = Object.freeze({ low: FINE, mid: 0.75, high: 1, ultra: 1 });
export const FAR = 0.3;
// the key's shadow (spaceLight.js's, framed round the ship and a station by it): the hull's solid slots throw it
// and take it, the bay only takes it (its light is its own strips'), glass, rooms and lamps neither
export const SHADOW = Object.freeze({ cast: Object.freeze(['plating', 'worn', 'dark', 'rust', 'rock']), receive: Object.freeze(['plating', 'worn', 'dark', 'rust', 'rock', 'bay']) });
const ROCK = 0x8d857c; // (a grey-brown stone under the hull's pale plates)
export const MACRO_READ = 13.7; // (a station's plating read again this many times coarser far off: lib/three/hull's `macro`)
export const FINE_READ = 6; // (a station's plating read again this many times finer, close to: lib/three/hull's `fine`)
const ROCK_TILE = 22; // (a repeat of the stone's scan, in a station's own units)

// The rocks a station stands on: lib/three/stone's lumps, each face given a flat UV across the way it
// looks (a tile a `tile` of the station's frame), so the stone's scan lies on it at one size all over.
function rockGeometry(rocks, far, tile) {
  const parts = rocks.map((r) => {
    const g = stone(r.seed, { detail: far ? 3 : 5 }).toNonIndexed();
    g.deleteAttribute('color');
    g.scale(r.r, r.r, r.r);
    g.translate(r.at[0], r.at[1], r.at[2]);
    const pos = g.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      n.copy(b).sub(a).cross(c.sub(a));
      c.fromBufferAttribute(pos, i + 2);
      const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      const [u, v] = ax >= ay && ax >= az ? ['z', 'y'] : ay >= az ? ['x', 'z'] : ['x', 'y'];
      for (const [k, p] of [a, b, c].entries()) {
        uv[(i + k) * 2] = p[u] / tile;
        uv[(i + k) * 2 + 1] = p[v] / tile;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  });
  if (parts.length === 1) return parts[0];
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export async function stationMeshes(model, { level = 'high', far = false, max = 8, renderer = null, materials = hullMaterials, build = buildStation } = {}) {
  const [built, loaded] = await Promise.all([build(model, { detail: far ? FAR : (DETAIL[level] ?? 1) }), materials({ renderer, level })]);
  // (a facade's window rows: a band of cells, each a pane on a room (lib/three/hull's RoomMaterial with cells))
  const mats = { ...loaded, rows: loaded.rows ?? new RoomMaterial({ cells: { pane: PART.windowBand.pane, cell: PART.windowBand.cell, lit: 0.62 } }) };
  if (!built) return null;
  const meshes = [];
  let blink = null;
  const add = (geometry, material, name) => {
    const m = new THREE.InstancedMesh(geometry, material, max);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.name = name;
    meshes.push(m);
    return m;
  };
  for (const [slot, buffers] of Object.entries(built.slots)) {
    if (!mats[slot] || !buffers.position.length) continue;
    // (its own material, the maps shared: a station's blink and tint are its model's, not every hull's)
    const m = add(hullGeometry(buffers), mats[slot].clone(), `${model}:${slot}`);
    m.castShadow = SHADOW.cast.includes(slot);
    m.receiveShadow = SHADOW.receive.includes(slot);
    // (weathered as its family is: the worked stations the grubbiest; the material its own, its grime with it)
    if (m.material.grime) m.material.grime.value = GRIME[model.split('-')[1]] ?? GRIME.own;
    // (and its maps read again finer from close by: one tile of its plating is many metres of hull)
    if (m.material.grime && !far) m.material.fine = FINE_READ;
    // (and coarser far off, so its few metres' repeat never reads as a tile; its weathering laid by its length)
    if (m.material.grime) Object.assign(m.material, { macro: MACRO_READ, place: 1 / built.length });
    if (slot === 'blink') blink = m;
  }
  // (its lamps' light, by the law every far body's is drawn by: stationGlints.js)
  if (built.lamps?.length) {
    const g = add(glintGeometry(built.lamps), glintMaterial(), `${model}:glints`);
    const size = new THREE.Vector2();
    g.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size);
      g.material.uniforms.uHeight.value = size.y;
      g.material.uniforms.uRes.value.copy(size);
    };
  }
  if (built.rocks.length && mats.rock) {
    const rock = mats.rock.clone();
    rock.color.set(ROCK);
    const r = add(rockGeometry(built.rocks, far, ROCK_TILE * built.scale), rock, `${model}:rock`);
    r.castShadow = r.receiveShadow = true;
  }
  return {
    meshes,
    blink,
    triangles: built.triangles,
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
    },
  };
}
