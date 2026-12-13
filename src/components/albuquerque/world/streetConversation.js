// The Aztek and a pedestrian occupy the same city plane as its colliders.
// The hash covers four metres around a point, enough for either end of a
// six-metre exchange when sampled at its midpoint.
function crosses(from, to, box) {
  let lo = 0, hi = 1;
  for (const [axis, size] of [['x', 'w'], ['z', 'd']]) {
    const step = to[axis] - from[axis], offset = box[axis] - from[axis];
    const half = box[size] / 2;
    if (step === 0) {
      if (Math.abs(offset) > half) return false;
    } else {
      const a = (offset - half) / step, b = (offset + half) / step;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
      if (lo > hi) return false;
    }
  }
  return true;
}

export function roadsideSpeaker(cast, car, collidersNear) {
  if (Math.hypot(car.speed, car.slide ?? 0) > 1.5) return null;
  let best = null, reach = 6;
  for (const { id, p } of cast) {
    const at = p.group.position;
    const dist = Math.hypot(at.x - car.x, at.z - car.z);
    if (!p.group.visible || dist >= reach) continue;
    const walls = collidersNear((at.x + car.x) / 2, (at.z + car.z) / 2);
    if (walls.some(box => crosses(car, at, box))) continue;
    best = id;
    reach = dist;
  }
  return best;
}

export const streetName = (id) => ({ pete: 'Skinny Pete', nurse: 'Nurse' })[id] ?? id[0].toUpperCase() + id.slice(1);

export function roadsideLine(places, here) {
  const door = here ?? places.find(p => !p.open) ?? places.find(p => p.open);
  return door ? `${door.name}. ${door.open ? door.sub : door.hint}` : 'Drive safely.';
}
