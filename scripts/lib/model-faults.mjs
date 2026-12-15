// What is wrong with a model before it is served (docs/assets/bucket-best.md,
// "Before a model is served"): the faults the max writers refuse to write
// (scripts/bf2017-space.mjs --max, scripts/bf2017-native-up.mjs) and
// scripts/bucket-best.mjs reports per model.
//
// modelFaults(doc, { bare }) → [string]: one line a fault, none for a model fit to serve
//   - with `bare` (a share, 0 to 1): more of its triangles than that in
//     materials with no colour map (a ship drawn white or flat grey)
//   - a material slot bound to a texture with no picture, or with the import's
//     1×1 stand-in for a map the bucket did not have (a missing texture)
//   - a bound map without the coordinates its shader reads, or a vertex
//     colour shader with no colour attribute on the primitive
//   - a texture no material binds (an unbound map: carried, never drawn)
//   - an alpha-tested material with no colour map: hair or cloth edges with
//     nothing to cut their edges from, drawn as a flat white sheet (Leia's
//     braids on her light cut, 2026-12-15); a blended one with none is a
//     pane of one tint, a cockpit's glass, and passes
//   - a primitive with joints and weights on a mesh no skin binds, or a skin
//     with no joints (no skin on a character)
//   - a skin whose bind pose is degenerate: an inverse bind matrix that is not
//     finite, or whose scale is out of 1/1000 to 1000 (bone lengths collapsed
//     or exploded against the rest pose)

import { layerFaults } from './model-faults-layers.mjs';
import { listTextureSlots } from '@gltf-transform/functions';

const SLOTS = ['getBaseColorTexture', 'getNormalTexture', 'getMetallicRoughnessTexture', 'getOcclusionTexture', 'getEmissiveTexture'];

// The export keeps the glTF map bindings. Source layers that may be baked
// together are checked separately by bf2017-layers-audit.mjs.
function mapInfo(info) {
  if (!info) return null;
  const transform = info.getExtension('KHR_texture_transform');
  return { index: 0, texCoord: transform?.getTexCoord() ?? info.getTexCoord() };
}

function attributesMissing(p, m) {
  const material = {
    pbrMetallicRoughness: {
      baseColorTexture: mapInfo(m.getBaseColorTextureInfo()),
      metallicRoughnessTexture: mapInfo(m.getMetallicRoughnessTextureInfo()),
    },
    normalTexture: mapInfo(m.getNormalTextureInfo()),
    occlusionTexture: mapInfo(m.getOcclusionTextureInfo()),
    emissiveTexture: mapInfo(m.getEmissiveTextureInfo()),
  };
  const attributes = Object.fromEntries(p.listSemantics().map((key) => [key, true]));
  return layerFaults({ shader: m.getExtras().shader }, { material, attributes });
}

export function modelFaults(doc, { bare = null } = {}) {
  const out = [];
  const root = doc.getRoot();
  if (bare != null) {
    let all = 0;
    let plain = 0;
    for (const mesh of root.listMeshes()) {
      for (const p of mesh.listPrimitives()) {
        const n = (p.getIndices()?.getCount() ?? p.getAttribute('POSITION')?.getCount() ?? 0) / 3;
        all += n;
        if (!p.getMaterial()?.getBaseColorTexture()) plain += n;
      }
    }
    if (all && plain / all > bare) out.push(`${Math.round((100 * plain) / all)}% of its triangles have no colour map (over ${Math.round(100 * bare)}%)`);
  }
  for (const m of root.listMaterials()) {
    for (const get of SLOTS) {
      const t = m[get]();
      if (!t) continue;
      const slot = get.slice(3, -7);
      const image = t.getImage();
      if (!image || !image.byteLength) out.push(`${m.getName()}: ${slot} bound to a texture with no picture`);
      else if (image.byteLength < 200 && (t.getSize()?.[0] ?? 2) <= 1) out.push(`${m.getName()}: ${slot} is a 1×1 stand-in (${t.getName() || 'a missing map'})`);
    }
  }
  const used = new Set(root.listMeshes().flatMap((m) => m.listPrimitives().map((p) => p.getMaterial())));
  for (const m of root.listMaterials()) if (used.has(m) && m.getAlphaMode() === 'MASK' && !m.getBaseColorTexture()) out.push(`${m.getName()}: alpha-tested with no colour map to cut its edges from`);
  for (const t of root.listTextures()) if (!listTextureSlots(t).length) out.push(`${t.getName() || t.getURI() || 'a texture'}: bound by no material`);
  const skinned = new Set();
  for (const n of root.listNodes()) if (n.getMesh() && n.getSkin()) skinned.add(n.getMesh());
  for (const mesh of root.listMeshes()) {
    for (const [i, p] of mesh.listPrimitives().entries()) {
      const m = p.getMaterial();
      if (!m) continue;
      for (const { slot, role } of attributesMissing(p, m)) {
        out.push(`${mesh.getName() || 'a mesh'} primitive ${i}: ${m.getName() || 'a material'} needs ${slot} for ${role}`);
      }
    }
    const weighted = mesh.listPrimitives().some((p) => p.getAttribute('JOINTS_0') && p.getAttribute('WEIGHTS_0'));
    if (weighted && !skinned.has(mesh)) out.push(`${mesh.getName() || 'a mesh'}: weighted to joints, but no skin binds it`);
  }
  for (const skin of root.listSkins()) {
    if (!skin.listJoints().length) out.push(`${skin.getName() || 'a skin'}: no joints`);
    const ibm = skin.getInverseBindMatrices();
    if (!ibm) continue;
    const a = ibm.getArray();
    for (let j = 0; j + 16 <= a.length; j += 16) {
      const m = a.subarray(j, j + 16);
      if (![...m].every(Number.isFinite)) {
        out.push(`${skin.getName() || 'a skin'}: joint ${j / 16}'s bind matrix is not finite`);
        continue;
      }
      const scale = Math.hypot(m[0], m[1], m[2]);
      if (scale < 1e-3 || scale > 1e3) out.push(`${skin.getName() || 'a skin'}: joint ${j / 16}'s bind scale ${scale.toPrecision(3)} is out of range`);
    }
  }
  return out;
}
