// WebGPU has no three-component 8- or 16-bit vertex format (and no one-component 8-bit one), and a GLB
// that went through meshopt/quantize keeps its normals, tangents and packed weights that way. The renderer
// answers "Vertex format not supported yet" and the mesh never draws. These are widened to floats, once,
// on the model the loader hands back (the page's cached copy: every clone shares the geometry).
//
//   widenGeometry(geometry, { all }) → geometry: the unsupported attributes read as floats. `normalized` is
//                                      honoured (a snorm byte normal comes out as −1…1) and an interleaved
//                                      attribute is copied out of its buffer. Skin indices are left alone:
//                                      they are integers the skeleton reads as such. `all` widens every
//                                      non-float attribute (the kit's meshopt-quantized trees)
//   widenPacked(root, { all }) → root: every mesh under it
//   widenLoader(load, { all }) → (url, opts) → Promise: a loader whose models arrive widened

import * as THREE from 'three';

const PACKED = [Int8Array, Uint8Array, Int16Array, Uint16Array];
const SKIN = new Set(['skinIndex']);
const unsupported = (a) => a.itemSize === 3 || (a.itemSize === 1 && (a.array instanceof Int8Array || a.array instanceof Uint8Array));
const packed = (a) => PACKED.some((T) => a.array instanceof T) || (a.isInterleavedBufferAttribute && PACKED.some((T) => a.data.array instanceof T));

export function widenGeometry(geometry, { all = false } = {}) {
  if (!geometry?.attributes || geometry.userData.widened) return geometry;
  for (const [name, a] of Object.entries(geometry.attributes)) {
    if (SKIN.has(name)) continue;
    const float = !a.isInterleavedBufferAttribute && a.array instanceof Float32Array;
    if (float) continue;
    if (!all && !(packed(a) && unsupported(a))) continue;
    const size = a.itemSize;
    const out = new Float32Array(a.count * size);
    const get = [a.getX, a.getY, a.getZ, a.getW];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = get[k].call(a, i);
    geometry.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  geometry.userData.widened = true;
  return geometry;
}

export function widenPacked(root, opts) {
  root?.traverse?.((o) => o.geometry && widenGeometry(o.geometry, opts));
  return root;
}

export const widenLoader = (load, opts) => (url, o) => Promise.resolve(load(url, o)).then((got) => (got?.scene ? (widenPacked(got.scene, opts), got) : got));
