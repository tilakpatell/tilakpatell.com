import * as THREE from "three";

// A forearm that rolls with its hand. A clip that turns the hand about the
// forearm's own length (a sword turned over in a cut: the Seven Forms clips
// turn it up to 158° from the bind) puts the whole turn at the wrist, and
// linear skinning pinches the wrist to a third of its girth there (a candy
// wrapper). A file made by scripts/rig-hilt-grip.mjs --roll carries a roll
// bone half way down each forearm (`<forearm>Roll`, extras
// `{ roll: { hand, share, bind } }`: its hand's name, the share of the turn
// it takes, the hand's rotation at the bind), the forearm's skin eased onto
// it toward the wrist; this turns each roll by `share` of its hand's turn
// about the forearm since the bind, once a frame after the pose is set, so
// the turn is spread along the forearm as a real one is. A body without
// roll bones is left alone.
//
//   rollsOf(root) → [{ roll, hand, axis, share, bind }]   found once, after loading
//   rollForearms(rolls) → the same rolls, each set for this frame's hand
//   twistAngle(q, axis) → radians q turns about axis (its swing-twist twist), -π … π

const _v = new THREE.Vector3();
const _d = new THREE.Quaternion();

export function twistAngle(q, axis) {
  _v.set(q.x, q.y, q.z);
  const along = _v.dot(axis);
  // (the shorter way round: q and -q are the same turn)
  const sgn = q.w < 0 ? -1 : 1;
  return 2 * Math.atan2(along * sgn, Math.abs(q.w));
}

export function rollsOf(root) {
  const rolls = [];
  root.traverse((o) => {
    const spec = o.userData?.roll;
    if (!spec || !o.parent) return;
    const bare = (n) => n.replace(/[:]/g, "");
    const hand = o.parent.children.find(
      (c) => bare(c.name) === bare(spec.hand),
    );
    if (!hand) return;
    // the forearm's length, in its own frame: from its head toward the hand's
    const axis = hand.position.clone().normalize();
    const bind = spec.bind
      ? new THREE.Quaternion().fromArray(spec.bind)
      : hand.quaternion.clone();
    rolls.push({
      roll: o,
      hand,
      axis,
      share: spec.share ?? 0.5,
      bind,
      rest: o.quaternion.clone(),
    });
  });
  return rolls;
}

export function rollForearms(rolls) {
  for (const r of rolls) {
    // the hand's turn since the bind, in the forearm's frame, and the part of it about the forearm
    _d.copy(r.bind).invert().premultiply(r.hand.quaternion);
    r.roll.quaternion
      .setFromAxisAngle(r.axis, r.share * twistAngle(_d, r.axis))
      .multiply(r.rest);
  }
  return rolls;
}
