// Seeing out of a 2017 figure's own eyes (lane A of docs/superpowers/specs/
// 2026-10-10-bf2017-every-asset-design.md): the camera at its Head bone, a
// little ahead, its head and hair (where they are parts of their own) taken out of sight and the rest of the
// body drawn whole (the drop has no arms-only mesh), its arms in the game's
// first-person poses (walrusSets/firstPerson.js). Not on a phone, nor in a
// seat or on a ride: there the camera stays behind (Review Focus 4).
//
// A figure that isn't the 2017 game's (no Head bone to stand the camera on,
// no first-person poses) is seen out of all the same: none of it drawn, the
// camera at the height of its eyes (canLookOut, eyeOver, hideAll).
//
//   canFirstPerson(fig, { phone, seated }) → bool
//   canLookOut(fig, { phone, seated }) → bool: any figure with a model, on foot, on a computer
//   eyeUp(fig) → how high over its feet its eyes are, in the world's metres
//   eyeOver(fig, up, forward, out) → the eye in the world, `up` over its feet
//   hideAll(fig) → () => void: the whole figure hidden; the call puts it back
//   eyeOf(fig, forward, out) → the eye in the world (the head bone's, EYE ahead along `forward`)
//   headParts(fig) → the meshes of its head and hair (by their materials' names), seen or not
//   hideHead(fig) → () => void: the head's parts hidden; the call puts them back (its `count`:
//     how many parts it hid, none for a figure whose head is not a part of its own)

import * as THREE from 'three';

// metres ahead of the head bone the eye is: past the face, since most of the
// game's people come with the head joined into the body (scripts/
// bf2017-import.mjs --join: a part a material), so a helmet that can't be
// hidden is behind the camera's near plane instead
export const EYE = 0.22;

// a part of the head, by its material's name (the game's: mat_head, M_Headgear_05, *_hair_*)
const HEAD_PARTS = /(head|hair|eye|lash|teeth|tongue|face|helmet|hood|beard|mask)/i;
const headOf = (fig) => fig?.model?.getObjectByName('Head') ?? null;

export function canFirstPerson(fig, { phone = false, seated = false } = {}) {
  return !phone && !seated && fig?.rig === 'walrus' && Boolean(headOf(fig));
}

export function canLookOut(fig, { phone = false, seated = false } = {}) {
  return !phone && !seated && Boolean(fig?.model);
}

// (hand: the eyes' share of a figure's height, and how far ahead of its middle they are)
const EYE_SHARE = 0.92;
const EYE_OUT = 0.12;
const _box = new THREE.Box3();
const _p = new THREE.Vector3();
export function eyeUp(fig) {
  if (!fig?.model) return 0;
  fig.model.updateWorldMatrix(true, true);
  _box.setFromObject(fig.model);
  if (_box.isEmpty()) return 0;
  fig.model.getWorldPosition(_p);
  return Math.max(0, _box.max.y - _p.y) * EYE_SHARE;
}

export function eyeOver(fig, up, forward, out = new THREE.Vector3()) {
  if (!fig?.model) return null;
  fig.model.getWorldPosition(out);
  out.y += up;
  return out.addScaledVector(forward, EYE_OUT);
}

export function hideAll(fig) {
  const model = fig?.model;
  if (!model || !model.visible) return () => {};
  model.visible = false;
  return () => (model.visible = true);
}

export function eyeOf(fig, forward, out = new THREE.Vector3()) {
  const head = headOf(fig);
  if (!head) return null;
  head.getWorldPosition(_p);
  return out.copy(_p).addScaledVector(forward, EYE);
}

export function headParts(fig) {
  const out = [];
  fig?.model?.traverse((o) => {
    if (o.isMesh && [].concat(o.material).some((m) => HEAD_PARTS.test(m?.name ?? ''))) out.push(o);
  });
  return out;
}

export function hideHead(fig) {
  const hid = headParts(fig).filter((o) => o.visible);
  for (const o of hid) o.visible = false;
  const back = () => hid.forEach((o) => (o.visible = true));
  back.count = hid.length;
  return back;
}
