// A shade baked into a hull's vertex colours, lifted for the light of a star.
//
// A file may carry its occlusion as grey vertex colours (the Falcon's does: scripts/falcon-hull.mjs writes a
// tint and a 64-ray cavity into COLOR_0), and glTF multiplies those into the base colour. Occlusion is what a
// face cannot see of the sky; it says nothing of the star, which the shadow map answers. Multiplied into the
// paint it darkens the sunlit side as much as the shade: the Falcon's two decks have a mean of 0.47, so paint
// of 0.53 was drawn at 0.25 in full sun, a dark brown ship on the key's own side. Under a studio's lights all
// round that is the look; under one star and black space it is half the light gone.
//
// So for a scene lit by a star the shade is raised by a power, c^γ, with γ found for the hull so its mean comes
// to SUNLIT: black stays black and white white, no vertex is darkened, their order is kept, and the cavities
// still read (a vertex at 0.1 comes to about 0.55 on the Falcon). The file's own colours are not touched: the
// lifted colours are a geometry of their own that shares every other attribute.
//
//   SUNLIT                       the mean a lifted shade is brought to
//   shadeMean(geometry)          → the mean of its vertex colours' green, 0 … 1 (1 with none)
//   shadeGamma(values, target)   → the power, 0 … 1, that brings the values' mean to the target (1: as they are)
//   liftShade(geometry, { target, gamma }) → a geometry with the shade lifted (the same one when it has no
//                                  colours, is bright enough or was lifted before); `gamma`, another hull's power
//                                  or `scale`, a plain gain held at white, for a part whose paint is in its
//                                  colours too (a power would lift the paint with the shade)
import * as THREE from 'three';

export const SUNLIT = 0.8;

const meanOf = (values, g) => {
  let s = 0;
  for (let i = 0; i < values.length; i++) s += values[i] ** g;
  return values.length ? s / values.length : 1;
};

export function shadeGamma(values, target = SUNLIT) {
  if (!values.length || meanOf(values, 1) >= target) return 1;
  // (the mean rises as the power falls: halved till it is found)
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (meanOf(values, mid) < target) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

const greens = (attr) => {
  const out = new Float32Array(attr.count);
  for (let i = 0; i < attr.count; i++) out[i] = attr.getY(i);
  return out;
};

export function shadeMean(geometry) {
  const c = geometry?.getAttribute?.('color');
  return c ? meanOf(greens(c), 1) : 1;
}

export function liftShade(geometry, { target = SUNLIT, gamma = null, scale = null } = {}) {
  const from = geometry?.getAttribute?.('color');
  if (!from || geometry.userData.shadeLifted) return geometry;
  const g = scale ? 1 : (gamma ?? shadeGamma(greens(from), target));
  if (!(g < 1) && !(scale > 1)) return geometry;
  const k = scale > 1 ? scale : 1;
  // (in the file's own number type: a byte a channel stays a byte)
  const to = new THREE.BufferAttribute(new from.array.constructor(from.count * from.itemSize), from.itemSize, from.normalized);
  for (let i = 0; i < from.count; i++) {
    to.setXYZ(i, Math.min(1, k * from.getX(i) ** g), Math.min(1, k * from.getY(i) ** g), Math.min(1, k * from.getZ(i) ** g));
    if (from.itemSize > 3) to.setW(i, from.getW(i));
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) out.setAttribute(name, name === 'color' ? to : geometry.attributes[name]);
  out.setIndex(geometry.index);
  for (const gr of geometry.groups) out.addGroup(gr.start, gr.count, gr.materialIndex);
  out.morphAttributes = geometry.morphAttributes;
  out.boundingBox = geometry.boundingBox;
  out.boundingSphere = geometry.boundingSphere;
  out.drawRange = { ...geometry.drawRange };
  out.name = geometry.name;
  out.userData = { ...geometry.userData, shadeLifted: scale > 1 ? scale : g };
  return out;
}
