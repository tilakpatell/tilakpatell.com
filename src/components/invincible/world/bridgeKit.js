// The river's four bridges, drawn from ./bridges.js: the Street Pack's
// `Street_Bridge_Water` (public/kit/street, Quaternius, CC0), its tiles laid
// end to end across the river and baked into one mesh a material a bridge
// (the deck's concrete, the asphalt and its kerbs, the lane marks, the stone
// pillars; the tile's own water plate left out: the river is the city's).
// Each tile is stretched to the run's length and the road's width, and its
// heights put through `deckY`: the road at the streets' height, the deck a
// slab under it, the pillars down to the river's bed. Near, the pack's
// model; further off, its LOD1, the same shape in a quarter the triangles.
// Down both edges, a stone parapet of the City MegaKit's wall guard (in the
// same meshes); along the shoulders, the Street Pack's double lamps, lit at
// night as the streets' are (./streetKit.js).
//
//   createBridges({ tier }) → { group, ready, update(camera, dt), setNight(k), dispose() }

import * as THREE from 'three';
import { createPool, loadKit } from '../../../lib/three/kit';
import { BRIDGE, bridgeLamps, bridgeTiles, deckY, parapets, piers } from './bridges';
import { RIVER_KINDS } from './waterLife';
import { BRIDGES, RIVER } from './map';

const MODEL = 'Street_Bridge_Water';
const PILLARS = 'Stone';
// where the piers stand: the joins clear of the river's boats (./bridges.js's piers, each lane a 6 m beam's width)
const PIERS = piers(Object.values(RIVER_KINDS).map((k) => [k.lane, 6]));
const pierAt = (x) => PIERS.some((p) => Math.abs(p - x) < 0.5);
const SKIP = new Set(['Water']); // (the tile's own water plate)
const HALF_ROAD = 0.3; // the tile's asphalt, half its width in the pack's units
const NEAR = { low: 450, medium: 650, high: 900, ultra: 1200 }; // metres: the full model this close
const LAMP = 4.3; // the Street Pack's lamps are modelled about a quarter size (./streetKit.js draws them so)

// one bridge's parts, baked: each of the model's parts in the run's tiles, by material
function bake(parts, z) {
  // the model's own space: the tile ±unit across, its heights from the measured file
  const box = new THREE.Box3();
  for (const p of parts) box.union(new THREE.Box3().setFromBufferAttribute(p.geometry.attributes.position).applyMatrix4(p.local));
  const unit = (box.max.x - box.min.x) / 2;
  const across = BRIDGE.road / 2 / HALF_ROAD; // metres a unit across the road
  const along = BRIDGE.len / 2; // metres a unit along it
  const tiles = bridgeTiles().filter((t) => t.z === z);
  const byMat = new Map();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const p of parts) {
    const name = p.material.name;
    if (SKIP.has(name)) continue;
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    nm.getNormalMatrix(p.local);
    const count = pos.count;
    const out = new Float32Array(count * 3 * tiles.length);
    const outN = new Float32Array(count * 3 * tiles.length);
    const pillars = name === PILLARS;
    let w = 0; // (vertices written: the pillars that aren't piers are left out)
    tiles.forEach((t) => {
      for (let i = 0; i < count; i++) {
        if (pillars && i % 3 === 0) {
          // a pillar's triangle stays only at the tile's ends, and only where a pier stands
          let along = 0;
          for (let j = 0; j < 3; j++) along += v.fromBufferAttribute(pos, i + j).applyMatrix4(p.local).divideScalar(unit).z / 3;
          const end = t.x + (Math.sign(along) * BRIDGE.len) / 2;
          if (Math.abs(along) < 0.9 || !pierAt(end)) {
            i += 2;
            continue;
          }
        }
        v.fromBufferAttribute(pos, i).applyMatrix4(p.local).divideScalar(unit);
        // the road (the tile's z) along the world's x, across it the world's z
        const o = w++ * 3;
        out[o] = t.x + v.z * along;
        out[o + 1] = deckY(v.y);
        out[o + 2] = t.z + v.x * across;
        if (nor) {
          n.fromBufferAttribute(nor, i).applyMatrix3(nm);
          // (the normal turned with the tile; stretched faces keep the way they face)
          n.set(n.z / along, n.y, n.x / across).normalize();
          outN[o] = n.x;
          outN[o + 1] = n.y;
          outN[o + 2] = n.z;
        }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(out.subarray(0, w * 3), 3));
    if (nor) geo.setAttribute('normal', new THREE.BufferAttribute(outN.subarray(0, w * 3), 3));
    else geo.computeVertexNormals();
    if (g !== p.geometry) g.dispose();
    const list = byMat.get(name) ?? { material: p.material, geos: [] };
    list.geos.push(geo);
    byMat.set(name, list);
  }
  return byMat;
}
// a material's pieces into one mesh
function meshes(byMat) {
  const out = [];
  for (const { material, geos } of byMat.values()) {
    let n = 0;
    for (const g of geos) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    let o = 0;
    for (const g of geos) {
      pos.set(g.attributes.position.array, o);
      nor.set(g.attributes.normal.array, o);
      o += g.attributes.position.array.length;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, material);
    m.name = `bridge:${material.name}`;
    m.receiveShadow = true;
    m.castShadow = true;
    out.push(m);
  }
  return out;
}

// a kit geometry as plain floats, unindexed (the import packs its positions and normals into 16-bit
// integers, which a matrix can't be applied to in place)
function floats(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const out = new THREE.BufferGeometry();
  for (const key of ['position', 'normal']) {
    const a = g.attributes[key];
    if (!a) continue;
    const f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      f[i * 3] = a.getX(i);
      f[i * 3 + 1] = a.getY(i);
      f[i * 3 + 2] = a.getZ(i);
    }
    out.setAttribute(key, new THREE.BufferAttribute(f, 3));
  }
  if (g !== geo) g.dispose();
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}

const GUARD = 'Trim_Wall_Guard';
const GUARD_H = 1.0; // metres: the parapet, waist high
// a bridge's parapets, baked: the wall guard end to end down each run, by material
function bakeGuards(parts, z, byMat) {
  const box = new THREE.Box3();
  for (const p of parts) box.union(new THREE.Box3().setFromBufferAttribute(p.geometry.attributes.position).applyMatrix4(p.local));
  const size = box.getSize(new THREE.Vector3());
  const k = GUARD_H / size.y;
  const alongX = size.x >= size.z; // (which way the piece is long)
  const piece = (alongX ? size.x : size.z) * k;
  const M = new THREE.Matrix4();
  const T = new THREE.Matrix4();
  for (const run of parapets().filter((r) => r.bridge === z)) {
    const n = Math.round((run.x1 - run.x0) / piece);
    const len = (run.x1 - run.x0) / n;
    for (const p of parts) {
      const geos = [];
      for (let i = 0; i < n; i++) {
        // stood on the shoulder, its middle on the run, stretched a hair to close the joins
        T.makeTranslation(run.x0 + (i + 0.5) * len, run.y - box.min.y * k, run.z);
        M.copy(T).multiply(new THREE.Matrix4().makeRotationY(alongX ? 0 : Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(k * (len / piece), k, k)).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2)).multiply(p.local);
        geos.push(floats(p.geometry).applyMatrix4(M));
      }
      const list = byMat.get(`guard:${p.material.name}`) ?? { material: p.material, geos: [] };
      list.geos.push(...geos);
      byMat.set(`guard:${p.material.name}`, list);
    }
  }
  return byMat;
}

export function createBridges({ tier = 'medium' } = {}) {
  const group = new THREE.Group();
  group.name = 'bridges';
  const kit = loadKit('street');
  const city = loadKit('city');
  let lamps = null;
  let lights = []; // the lamps' globes, lit at night
  let night = 0;
  const near = NEAR[tier] ?? NEAR.medium;
  const levels = []; // per bridge: { z, full: Group, far: Group }
  let gone = false;
  const ready = Promise.all([kit.model(MODEL), kit.lod1(MODEL), city.model(GUARD), city.lod1(GUARD), kit.manifest])
    .then(([full, lod, guard, guardLod]) => {
      if (gone) return;
      for (const z of BRIDGES) {
        const at = { z, full: new THREE.Group(), far: new THREE.Group() };
        at.full.add(...meshes(bakeGuards(guard.parts, z, bake(full.parts, z))));
        at.far.add(...meshes(bakeGuards(guardLod, z, bake(lod, z))));
        at.far.visible = false;
        group.add(at.full, at.far);
        levels.push(at);
      }
      // the lamps, through the kit's pool (full near, its LOD1 further, nothing past its reach)
      lamps = createPool(kit, 'Streetlight_Double', { bands: [near * 0.15, near * 0.5], reach: near, cap: 64, shadows: tier !== 'low' });
      lamps.set('bridges', bridgeLamps().map((l) => ({ ...l, scale: LAMP })));
      group.add(lamps.group);
      for (const n of ['Light', 'Light.001', 'Light.002']) {
        try {
          lights.push(kit.material(n));
        } catch {
          // (a name the manifest has not got)
        }
      }
      setNight(night);
    })
    .catch((e) => console.warn(`bridges: ${e?.message ?? e}`));
  const mid = (RIVER.x0 + RIVER.x1) / 2;
  // the lamps' globes glow at night, as the streets' do
  function setNight(k) {
    night = k;
    for (const m of lights) m.emissive?.setHex(0xffd9a0).multiplyScalar(k * 3);
  }
  return {
    group,
    ready,
    // each bridge at the level its distance from the camera calls for
    update(camera, dt = 0) {
      lamps?.update(camera, dt);
      if (!levels.length) return;
      const { x, z } = camera.position;
      for (const L of levels) {
        // (from the run's nearest point: a bridge seen end on is near at its end)
        const dx = Math.max(0, Math.abs(x - mid) - (RIVER.x1 - RIVER.x0) / 2 - BRIDGE.over);
        const isNear = Math.hypot(dx, z - L.z) < near;
        L.full.visible = isNear;
        L.far.visible = !isNear;
      }
    },
    setNight,
    dispose() {
      gone = true;
      group.removeFromParent();
      lamps?.dispose();
      group.traverse((o) => o.isMesh && o.geometry.dispose());
      kit.dispose();
      city.dispose();
      lights = [];
    },
  };
}
