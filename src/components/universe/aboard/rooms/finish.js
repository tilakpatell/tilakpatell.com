// A walked ship's rooms brought to the Star Destroyer decks' finish: every plain metal, paint and rubber the rooms
// were built from (a MeshStandardMaterial with no map of its own) takes the decks' scanned plate as relief, a
// roughness that varies sheet to sheet and wear where boots and hands go (src/runtime/imperial/deckSurface.js's
// `dress`), so no surface of the room is one flat colour at one roughness. What already has its own scans, a glow or
// a shader of its own is left as made.
//
//   kindOf(material) → 'bare' | 'dark' | 'rubber' | 'painted'   (pure: which of the decks' surfaces a finish is)
//   plainOf(material, skip) → boolean                            (pure: whether a material is one to dress)
//   finishRoom(root, { scan, floors, skip }) → count of materials dressed
//     scan: the decks' plate (models/imperial/interior/bridge-metal[-sm].webp); floors: the walked floors' heights;
//     skip: materials not to touch (the glows, the glass)
import { dress } from '../../../../runtime/imperial/deckSurface';

const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export function kindOf(material) {
  const l = luma(material.color);
  if ((material.metalness ?? 0) < 0.15 && (material.roughness ?? 1) > 0.65 && l < 0.05) return 'rubber';
  if (l < 0.06) return 'dark';
  if ((material.metalness ?? 0) >= 0.5) return 'bare';
  return 'painted';
}

export function plainOf(material, skip = new Set()) {
  if (!material?.isMeshStandardMaterial || skip.has(material)) return false;
  if (material.map || material.normalMap || material.roughnessMap) return false;
  if (material.transparent || material.userData?.deckSurface) return false;
  if (material.emissive && luma(material.emissive) * (material.emissiveIntensity ?? 1) > 0.02) return false;
  // (a material with a shader of its own already: its patch is kept, not replaced)
  return !Object.hasOwn(material, 'onBeforeCompile');
}

export function finishRoom(root, { scan, floors = [0], skip = new Set() } = {}) {
  if (!scan) return 0;
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material ?? [])) {
      if (seen.has(m) || !plainOf(m, skip)) continue;
      seen.add(m);
      dress(m, kindOf(m), { scan, floors });
    }
  });
  return seen.size;
}
