// What the Curve Rift's things are made of, as maps (portalSpill.js draws
// them; portalSpillProps.js builds them, part by part, each part with its
// own `surface`: roughness, metalness, glow). Each part is put in one of six
// kinds of stuff by that surface, and each kind wears a scanned PBR set of
// the space hull's library (scripts/space-hull-textures.mjs, lib/three/hull/
// materials.js's `hullMapUrl`): colour, normal, and occlusion, roughness and
// metalness packed, at 4,096 on High and Ultra, 2,048 on Mid, 1,024 on Low.
// The things' shapes are left as they are made; only their surfaces read
// these maps.
//
//   STUFF: [kind, …] in the order of a thing's groups (its materials' order)
//   SETS[kind] → { set, tile } (the hull library's set, null for glass's own; how many metres one repeat covers)
//   stuffOf(roughness, metalness, glow) → kind ('lit' for a part lit from inside, whatever it is made of;
//       'glass' is clear glass, drawn transmitting and refracting)
//   dressed(geo, metres) → the geometry, its triangles sorted into a group a kind (materialIndex: STUFF's
//       order), each with UVs laid flat on the face's own plane at the thing's true size (`metres` its longest
//       side), so a weave or a grain is the same size on a couch as on a box
//   glowOf(geo) → { colour: [r, g, b], at: [x, y, z], power } | null: the light a thing's lit parts give off
//       (their colours by their glow, the mean; where they are, in the geometry's unit frame; how bright)
//   stuffMaps(level, load) → { [kind]: Promise<{ map, normalMap, aoMap, roughnessMap, metalnessMap } | null> }

import * as THREE from 'three';
import { hullMapUrl } from '../../lib/three/hull/materials';

export const STUFF = Object.freeze(['fabric', 'wood', 'paint', 'composite', 'glass', 'metal', 'lit']);
export const SETS = Object.freeze({
  fabric: Object.freeze({ set: 'fabric', tile: 0.45 }), // an upholstery weave
  wood: Object.freeze({ set: 'wood', tile: 0.9 }), // varnished grain
  paint: Object.freeze({ set: 'worn', tile: 1.2 }), // painted steel, scratched through
  composite: Object.freeze({ set: 'composite', tile: 0.6 }), // moulded plastic, scuffed; a skin
  glass: Object.freeze({ set: 'worn', tile: 0.8, only: ['arm'] }), // clear: the worn plate's smudges in its roughness alone
  metal: Object.freeze({ set: 'dark', tile: 0.7 }), // bare steel, pitted
  lit: Object.freeze({ set: 'worn', tile: 0.8, only: ['arm'] }), // lit from inside (a screen, a liquid, a button): its own colour, the plate's smudges on its face
});

// the surfaces portalSpillProps.js gives its parts, read back to what they are
export function stuffOf(rough, metal, glow = 0) {
  if (glow > 0.5) return 'lit';
  if (metal >= 0.5) return 'metal';
  if (rough < 0.15) return 'glass';
  if (rough >= 0.8) return 'fabric';
  if (Math.abs(rough - 0.62) < 0.04) return 'wood';
  if (Math.abs(rough - 0.48) < 0.04) return 'paint';
  return 'composite';
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const n = new THREE.Vector3();

export function dressed(source, metres = 1) {
  const geo = source.index ? source.toNonIndexed() : source;
  const pos = geo.getAttribute('position');
  const sur = geo.getAttribute('surface');
  const tris = pos.count / 3;
  const kinds = new Uint8Array(tris);
  for (let t = 0; t < tris; t++) kinds[t] = STUFF.indexOf(stuffOf(sur.getX(t * 3), sur.getY(t * 3), sur.getZ(t * 3)));
  const order = Array.from({ length: tris }, (_, t) => t).sort((x, y) => kinds[x] - kinds[y] || x - y);
  // every attribute in the new order
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const k = attr.itemSize;
    const arr = new attr.array.constructor(attr.count * k);
    order.forEach((t, i) => {
      for (let v = 0; v < 3; v++) for (let j = 0; j < k; j++) arr[(i * 3 + v) * k + j] = attr.array[(t * 3 + v) * k + j];
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, k, attr.normalized));
  }
  // UVs laid on each face's own plane, in repeats of its stuff's tile at the thing's true size
  const p = out.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < order.length; i++) {
    const kind = STUFF[kinds[order[i]]];
    const k = metres / SETS[kind].tile;
    a.fromBufferAttribute(p, i * 3);
    b.fromBufferAttribute(p, i * 3 + 1);
    c.fromBufferAttribute(p, i * 3 + 2);
    n.subVectors(c, b).cross(a.clone().sub(b));
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    for (let v = 0; v < 3; v++) {
      const q = v === 0 ? a : v === 1 ? b : c;
      const [u, w] = ax >= ay && ax >= az ? [q.z, q.y] : ay >= az ? [q.x, q.z] : [q.x, q.y];
      uv[(i * 3 + v) * 2] = u * k;
      uv[(i * 3 + v) * 2 + 1] = w * k;
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // a group a kind of stuff, in STUFF's order
  let start = 0;
  for (let s = 0; s < STUFF.length; s++) {
    let count = 0;
    while (start + count < order.length && kinds[order[start + count]] === s) count++;
    if (count) out.addGroup(start * 3, count * 3, s);
    start += count;
  }
  out.computeBoundingBox();
  out.computeBoundingSphere();
  if (geo !== source) geo.dispose();
  source.dispose();
  return out;
}

export function glowOf(geo) {
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  const sur = geo.getAttribute('surface');
  const c = [0, 0, 0];
  const at = [0, 0, 0];
  let w = 0;
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    const g = sur.getZ(i);
    if (g <= 0.5) continue;
    c[0] += col.getX(i) * g;
    c[1] += col.getY(i) * g;
    c[2] += col.getZ(i) * g;
    at[0] += pos.getX(i);
    at[1] += pos.getY(i);
    at[2] += pos.getZ(i);
    w += g;
    n++;
  }
  if (!n) return null;
  const most = Math.max(c[0], c[1], c[2]);
  return { colour: c.map((x) => x / most), at: at.map((x) => x / n), power: w / n };
}

// the maps of each kind of stuff at the level's size, loaded once (the loader keeps one texture a file)
export function stuffMaps(level, load) {
  const out = {};
  for (const kind of STUFF) {
    const s = SETS[kind];
    const roles = s.only ?? ['color', 'normal', 'arm'];
    out[kind] = Promise.all(roles.map((role) => load(hullMapUrl(s.set, role, level), { color: role === 'color', wrap: true })))
      .then((maps) => {
        const by = Object.fromEntries(roles.map((role, i) => [role, maps[i]]));
        return {
          ...(by.color ? { map: by.color } : {}),
          ...(by.normal ? { normalMap: by.normal } : {}),
          ...(by.arm ? { aoMap: by.arm, roughnessMap: by.arm, metalnessMap: by.arm } : {}),
        };
      })
      .catch(() => null);
  }
  return out;
}
