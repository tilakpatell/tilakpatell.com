// A generated TIE hull put in the Imperial fleet's frame (its lane's
// src/lib/three/imperial.js reads it so): nose along +Z, up +Y, wings along
// X, in metres at the hull it replaces' nose-to-tail length, centred on its
// bounding box; the top node named "Imperial <class>" (no exhaust or fill is
// attached without it) and its one material named "hull" (the flight fill's).
//
//   SIZE[name] → [x, y, z], the hull it replaces' extent in metres
//   shape(doc, nodeName, name, { yaw }) → { scale, size }: turned by yaw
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

export function shape(doc, nodeName, name, { yaw = 0 } = {}) {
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
  const scale = SIZE[name][2] / size[2];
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
//       fleet's paint, keeping its variation)
export const rough = (g, lo, hi) => Math.round(255 * (lo + (hi - lo) * (g / 255)));

export async function painted(doc, sharp, { lo, hi, lamps = false, metal = 1, grey = 0 }) {
  const seen = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    if (m.getName() === 'viewport') {
      m.setBaseColorFactor([0.02, 0.025, 0.03, 0.6]).setAlphaMode('BLEND').setMetallicFactor(0).setRoughnessFactor(0.05);
      continue;
    }
    // (a hull part with lamps of its own keeps them: the fleet's fill lights
    // every "hull" from its colour map; a part with no colour map is trim)
    if (lamps && m.getEmissiveTexture()) m.setName('lamps');
    else if (!m.getBaseColorTexture() && !['hull', 'solar'].includes(m.getName())) m.setName('trim');
    const c = m.getBaseColorTexture();
    if (grey && c && !seen.has(c)) {
      seen.add(c);
      const { data, info } = await sharp(Buffer.from(c.getImage())).raw().toBuffer({ resolveWithObject: true });
      let sum = 0, n = 0;
      for (let i = 0; i < data.length; i += info.channels) { sum += data[i] + data[i + 1] + data[i + 2]; n += 3; }
      const k = (grey * 255) / (sum / n);
      for (let i = 0; i < data.length; i += info.channels) for (let j = 0; j < 3; j++) data[i + j] = Math.min(255, Math.round(data[i + j] * k));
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
