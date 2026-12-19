// The occlusion of the Imperial II, baked once in metres by
// scripts/destroyer-ao.mjs. Both texture cuts share their geometry and this
// file. The space light reads _ao and aoMean when it adopts the hull.
import { BufferAttribute, InstancedBufferAttribute } from 'three';
import url from './destroyerAO.bin?url';

let pending;
function loadBake() {
  pending ??= fetch(url)
    .then(async (r) => {
      if (!r.ok) throw new Error(`Hull occlusion: ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    })
    .finally(() => { pending = null; });
  return pending;
}

export async function applyDestroyerAO(root, load = loadBake) {
  const hull = root?.getObjectByName?.('Hull');
  if (hull?.material?.name !== 'Painted alloy' || hull.geometry.attributes._ao) return root;

  // Verify the entire table before attaching anything. A missing bake after
  // an interrupted download must not cost the pilot the ship.
  let bytes, header, offset;
  try {
    const data = await load();
    bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    offset = bytes.indexOf(10) + 1;
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset)));
  } catch {
    return root;
  }
  const { mean, rows } = header ?? {};
  if (!Number.isFinite(mean) || mean <= 0 || mean > 1 || !Array.isArray(rows)) return root;
  const parts = [];
  for (const row of rows) {
    const { name, instanced, count } = row ?? {};
    const mesh = root.getObjectByName(name);
    if (!mesh?.isMesh || Boolean(mesh.isInstancedMesh) !== instanced) return root;
    if (count !== (instanced ? mesh.count : mesh.geometry.attributes.position.count)) return root;
    const Attribute = instanced ? InstancedBufferAttribute : BufferAttribute;
    parts.push([mesh.geometry, new Attribute(bytes.subarray(offset, offset + count), 1, true)]);
    offset += count;
  }
  if (offset !== bytes.length) return root;
  for (const [geometry, attribute] of parts) {
    // A second scene can own a clone with the very same geometry. (A plating that takes its light from the
    // bake on its second UVs takes no per-vertex occlusion: ./hullLightLoad.js)
    if (geometry.attributes._ao || geometry.userData.lightBaked) continue;
    geometry.setAttribute('_ao', attribute);
    geometry.userData.aoMean = mean;
  }
  // (the model this bake was made for, kept on the plating: the light baked on its second UVs, ./hullLight.js,
  // carries the same signature, and is used only where the two agree)
  if (typeof header.signature === 'string') hull.geometry.userData.aoSignature = header.signature;
  return root;
}
