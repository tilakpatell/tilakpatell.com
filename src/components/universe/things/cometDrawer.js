// The comets near the ship drawn photoreal (cometPhoto.js), through
// drawers.js's drawer for the comet kind when `?comets=photo`
// asks: one comet a near entry, made as it comes and let go as it leaves,
// each moved and turned every frame by its path (its tail from its star,
// curved behind its motion) and lit by its star as a planet there would be
// (lib/space/starlight.js). Houdini's bakes come from the bucket once, shared
// by every comet; till then each draws its coma alone.
//
// COMET_BAKES: { nucleus, tail, meta, ions } (the bakes' paths)
// parseNucleus(buffer) → THREE.BufferGeometry (comet_nucleus.py's .mesh.bin)
// parseTail(buffer) → Float32Array (comet_tail.py's .bin: x, y, z, weight, beta, age a grain;
//   comet_ion.py's: x, y, z, s, weight a point)
// createCometDrawer(group, { load }) → { update(entries, camera, t), shown(), dispose() }
//   load: () → Promise<{ grains, reach, ions, nucleus }> (the bucket's, by default)

import * as THREE from 'three';
import { assetUrl } from '../../../lib/assetBase';
import { lightShare } from '../../../lib/space/starlight';
import { rowAt } from '../../expanse/shared/gen';
import { cometParts } from './layout';
import { createCometPhoto } from './cometPhoto';

export const COMET_BAKES = Object.freeze({
  nucleus: '/space/comets/nucleus-1.mesh.bin',
  tail: '/space/comets/tail-1.bin',
  meta: '/space/comets/tail-1.json',
  ions: '/space/comets/ion-1.bin',
});

export function parseNucleus(buffer) {
  const head = new Uint32Array(buffer, 0, 2);
  const [np, nt] = head;
  let at = 8;
  const pos = new Float32Array(buffer.slice(at, at + np * 12));
  at += np * 12;
  const n8 = new Int8Array(buffer, at, np * 3);
  const nrm = new Float32Array(np * 3);
  for (let i = 0; i < n8.length; i++) nrm[i] = n8[i] / 127;
  at += np * 3 + ((4 - ((np * 3) % 4)) % 4);
  const idx = new Uint32Array(buffer.slice(at, at + nt * 12));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

export const parseTail = (buffer) => new Float32Array(buffer);

async function fromBucket() {
  const get = async (path, as) => {
    const r = await fetch(assetUrl(path));
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return as === 'json' ? r.json() : r.arrayBuffer();
  };
  const [mesh, tail, meta, ions] = await Promise.all([get(COMET_BAKES.nucleus), get(COMET_BAKES.tail), get(COMET_BAKES.meta, 'json'), get(COMET_BAKES.ions)]);
  return { nucleus: parseNucleus(mesh), grains: parseTail(tail), reach: meta.reach95, ions: parseTail(ions) };
}

// (how far out the comet's star lights it at full strength: about its perihelion's 3.5, a sun-like star's 5.5 radii)
const fullOf = (row) => 3.5 * (row.path?.q ?? 1);

export function createCometDrawer(group, { load = fromBucket } = {}) {
  const comets = new Map(); // seed → { photo, bakes }
  let bakes = null;
  let asked = false;
  let shown = 0;
  const head = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const motion = new THREE.Vector3();
  const colour = new THREE.Color();
  const ask = () => {
    asked = true;
    load()
      .then((b) => (bakes = b))
      .catch(() => (bakes = { grains: null, nucleus: null, reach: 1 }));
  };
  const make = (row) => {
    const photo = createCometPhoto({ size: row.size, tailLength: row.tail * row.size, grains: bakes?.grains, reach: bakes?.reach ?? 1, ions: bakes?.ions ?? null, nucleus: bakes?.nucleus ?? null });
    group.add(photo.group);
    return { photo, bakes };
  };
  return {
    update(entries, camera, t) {
      if (!asked) ask();
      const here = new Set();
      shown = 0;
      for (const e of entries) {
        const row = e.row;
        if (!row?.path) continue;
        const key = String(row.seed);
        here.add(key);
        let c = comets.get(key);
        // (made again once the bakes come, so a comet drawn coma-alone takes its tail)
        if (c && c.bakes !== bakes && bakes) {
          c.photo.dispose();
          c = null;
        }
        if (!c) comets.set(key, (c = make(row)));
        const { head: at, tail } = cometParts(row, t);
        const next = rowAt(row, t + 1);
        head.fromArray(at);
        dir.fromArray(tail.dir);
        motion.set(next[0] - at[0], next[1] - at[1], next[2] - at[2]);
        const dist = Math.hypot(at[0] - row.star[0], at[1] - row.star[1], at[2] - row.star[2]);
        colour.setScalar(lightShare(dist, fullOf(row)));
        c.photo.update({ head, dir, motion, colour, camera, t });
        shown++;
      }
      for (const [key, c] of comets) {
        if (here.has(key)) continue;
        c.photo.dispose();
        comets.delete(key);
      }
    },
    shown: () => shown,
    dispose() {
      for (const c of comets.values()) c.photo.dispose();
      comets.clear();
      bakes?.nucleus?.dispose?.();
    },
  };
}
