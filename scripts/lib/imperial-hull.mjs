// A generated TIE hull put in the Imperial fleet's frame (its lane's
// src/lib/three/imperial.js reads it so): nose along +Z, up +Y, wings along
// X, in metres at the hull it replaces' nose-to-tail length, centred on its
// bounding box; the top node named "Imperial <class>" (no exhaust or fill is
// attached without it) and its one material named "hull" (the flight fill's).
//
//   SIZE[name] → [x, y, z], the hull it replaces' extent in metres
//   shape(doc, nodeName, name, { yaw, length }) → { scale, size }: turned by yaw
//       (length: nose to tail in metres, for a ship outside SIZE)
//       (radians about +Y, for a result that came out facing elsewhere),
//       scaled, centred and named in place

import { getBounds } from '@gltf-transform/functions';

export const SIZE = {
  'tie-fighter': [6.77, 7.81, 6.18],
  'tie-interceptor': [6.77, 5.23, 7.3],
  'tie-advanced': [6.77, 4.77, 5.16],
  'tie-bomber': [6.77, 4.77, 5.16],
  'tie-defender': [10.13, 8.79, 7.3],
  'tie-striker': [9.25, 2.16, 8.66],
};

export function shape(doc, nodeName, name, { yaw = 0, length = SIZE[name]?.[2] } = {}) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const top = doc.createNode(nodeName);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    top.addChild(child);
  }
  scene.addChild(top);
  top.setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
  const { min, max } = getBounds(scene);
  const size = max.map((v, i) => v - min[i]);
  const scale = length / size[2];
  top.setScale([scale, scale, scale]);
  const b = getBounds(scene);
  const c = b.max.map((v, i) => (v + b.min[i]) / 2);
  top.setTranslation(c.map((v) => -v));
  const mats = root.listMaterials();
  if (mats.length === 1) mats[0].setName('hull');
  const after = getBounds(scene);
  return { scale, size: after.max.map((v, i) => v - after.min[i]) };
}

// A found hull's material response put right for the galaxy's light, in
// place: every metal-roughness map's roughness (green) remapped to
// lo + (hi − lo) × g, so a glossy author's map reads as the films' matte
// paint and keeps its wear; metalness (blue) is left as it is unless `metal`. The glass
// (`viewport`) becomes dark, smooth, see-through glass; with `lamps` a part
// with its own emissive map is named `lamps`; one with no colour map `trim`.
//   rough(g, lo, hi) → the remapped byte
//   painted(doc, sharp, { lo, hi, lamps }) → the number of maps remapped
//       (lamps: a part with its own emissive map is a lamp, not the hull;
//       metal: metalness (blue) multiplied, for an author's bare metal where
//       the films have paint; grey: each colour map scaled to that mean, the
//       fleet's paint, keeping its variation; sat: each colour map's
//       saturation multiplied, for a colour cast the films' greys don't have)
export const rough = (g, lo, hi) => Math.round(255 * (lo + (hi - lo) * (g / 255)));

// (galaxy/models.js's tune(): /glow|light|engine/; and glass)
const LIT = /glow|light|engine|glass/i;

export async function painted(doc, sharp, { lo, hi, lamps = false, metal = 1, grey = 0, sat = 1 }) {
  const seen = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    if (m.getName() === 'viewport') {
      m.setBaseColorFactor([0.02, 0.025, 0.03, 0.6]).setAlphaMode('BLEND').setMetallicFactor(0).setRoughnessFactor(0.05);
      continue;
    }
    // (a hull part with lamps of its own keeps them: the fleet's fill lights
    // every "hull" from its colour map; a part with no colour map is trim,
    // but one named for its light or its glass, as the galaxy's tune() finds
    // a glow by name, keeps that name)
    if (lamps && m.getEmissiveTexture()) m.setName('lamps');
    else if (!m.getBaseColorTexture() && !['hull', 'solar'].includes(m.getName()) && !LIT.test(m.getName())) m.setName('trim');
    const c = m.getBaseColorTexture();
    if ((grey || sat !== 1) && c && !seen.has(c)) {
      seen.add(c);
      const { data, info } = await sharp(Buffer.from(c.getImage())).raw().toBuffer({ resolveWithObject: true });
      let sum = 0, n = 0;
      for (let i = 0; i < data.length; i += info.channels) { sum += data[i] + data[i + 1] + data[i + 2]; n += 3; }
      const k = grey ? (grey * 255) / (sum / n) : 1;
      for (let i = 0; i < data.length; i += info.channels) {
        const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        for (let j = 0; j < 3; j++) data[i + j] = Math.min(255, Math.round((y + (data[i + j] - y) * sat) * k));
      }
      c.setImage(new Uint8Array(await sharp(data, { raw: info }).png().toBuffer())).setMimeType('image/png');
    }
    const t = m.getMetallicRoughnessTexture();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    const { data, info } = await sharp(Buffer.from(t.getImage())).raw().toBuffer({ resolveWithObject: true });
    for (let i = 1; i < data.length; i += info.channels) {
      data[i] = rough(data[i], lo, hi);
      data[i + 1] = Math.round(data[i + 1] * metal);
    }
    t.setImage(new Uint8Array(await sharp(data, { raw: info }).png().toBuffer())).setMimeType('image/png');
  }
  return seen.size;
}

// The glass a retexture merged into the hull, given back: Meshy's
// /retexture returns the source mesh recentred and scaled to fit a unit box,
// all in one material. Each of its triangles is matched to the nearest
// source triangle (centroids, both put in the same box), and those that were
// one of `names` in the source move to a primitive of their own, material
// `viewport` (which painted() makes see-through glass).
//   centroids(doc) → { at: Float32Array (x, y, z per triangle, world space,
//       boxed to the unit cube), mat: the material name per triangle }
//   glassFrom(doc, src, names) → the number of triangles moved
export function centroids(doc) {
  const at = [], mat = [], tri = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const w = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      const v = [0, 0, 0];
      for (let t = 0; t < n; t += 3) {
        let x = 0, y = 0, z = 0;
        for (let k = 0; k < 3; k++) {
          pos.getElement(idx ? idx.getScalar(t + k) : t + k, v);
          x += w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12];
          y += w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13];
          z += w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14];
        }
        at.push(x / 3, y / 3, z / 3);
        mat.push(prim.getMaterial()?.getName() ?? '');
        tri.push([prim, t]);
      }
    }
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < at.length; i++) { lo[i % 3] = Math.min(lo[i % 3], at[i]); hi[i % 3] = Math.max(hi[i % 3], at[i]); }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const out = new Float32Array(at.length);
  for (let i = 0; i < at.length; i++) out[i] = (at[i] - (lo[i % 3] + hi[i % 3]) / 2) / size;
  return { at: out, mat, tri };
}

export function glassFrom(doc, src, names, { keep = false } = {}) {
  const want = new Set(names);
  const s = centroids(src), d = centroids(doc);
  const cell = 0.01, key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  const grid = new Map();
  for (let i = 0; i < s.mat.length; i++) {
    const k = key(s.at[3 * i], s.at[3 * i + 1], s.at[3 * i + 2]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  const glassy = new Map(); // primitive → triangle starts to move
  for (let i = 0; i < d.mat.length; i++) {
    const [x, y, z] = [d.at[3 * i], d.at[3 * i + 1], d.at[3 * i + 2]];
    let best = -1, bd = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const j of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) {
        const e = (s.at[3 * j] - x) ** 2 + (s.at[3 * j + 1] - y) ** 2 + (s.at[3 * j + 2] - z) ** 2;
        if (e < bd) { bd = e; best = j; }
      }
    }
    if (best >= 0 && want.has(s.mat[best])) {
      const [prim, t] = d.tri[i];
      // (`keep`: by the source material each face came from; else all as one glass)
      const as = keep ? s.mat[best] : 'viewport';
      if (!glassy.has(prim)) glassy.set(prim, new Map());
      const by = glassy.get(prim);
      if (!by.has(as)) by.set(as, new Set());
      by.get(as).add(t);
    }
  }
  // the material each part goes to: one glass, or (`keep`) a copy of the source's own,
  // its name and its values (colour, glow, metal, roughness, blending), no maps
  const made = new Map();
  const materialOf = (as) => {
    if (made.has(as)) return made.get(as);
    const m = doc.createMaterial(as);
    const from = keep && src.getRoot().listMaterials().find((x) => x.getName() === as);
    if (from) m.setBaseColorFactor(from.getBaseColorFactor()).setEmissiveFactor(from.getEmissiveFactor()).setMetallicFactor(from.getMetallicFactor()).setRoughnessFactor(from.getRoughnessFactor()).setAlphaMode(from.getAlphaMode()).setDoubleSided(from.getDoubleSided());
    made.set(as, m);
    return m;
  };
  let moved = 0;
  for (const [prim, by] of glassy) {
    const idx = prim.getIndices();
    const all = idx.getArray();
    const Arr = all.constructor;
    const taken = new Set([...by.values()].flatMap((x) => [...x]));
    const rest = [];
    for (let t = 0; t < all.length; t += 3) if (!taken.has(t)) rest.push(all[t], all[t + 1], all[t + 2]);
    for (const as of [...names, 'viewport'].filter((v) => by.has(v))) {
      const take = [];
      for (let t = 0; t < all.length; t += 3) if (by.get(as).has(t)) take.push(all[t], all[t + 1], all[t + 2]);
      const g = prim.clone().setMaterial(materialOf(as));
      g.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Arr(take)).setBuffer(idx.getBuffer()));
      for (const mesh of prim.listParents().filter((p) => p.propertyType === 'Mesh')) mesh.addPrimitive(g);
      moved += take.length / 3;
    }
    idx.setArray(new Arr(rest));
  }
  return moved;
}
