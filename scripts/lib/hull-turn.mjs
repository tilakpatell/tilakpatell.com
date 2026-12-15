// A kind's hull bin turned a half turn about y, as its model was
// (scripts/bf2017-hull-turn.mjs): (x, y, z) → (−x, y, −z) for every hull's
// and mesh's points, a capsule's two ends and a sphere's centre; radii,
// indices, parts and properties as they were. A hull's winding stays
// outward: a half turn about an axis is a rotation, not a mirror.
//
// halfTurn(hull) → the same { version, radius, parts, shapes }, turned

const turnPoints = (p) => {
  const out = Float32Array.from(p);
  for (let i = 0; i < out.length; i += 3) {
    out[i] = -out[i];
    out[i + 2] = -out[i + 2];
  }
  return out;
};
const turn3 = ([x, y, z]) => [-x, y, -z];

export function halfTurn(hull) {
  return {
    ...hull,
    shapes: hull.shapes.map((s) => {
      if (s.kind === 'hull' || s.kind === 'mesh') return { ...s, points: turnPoints(s.points) };
      if (s.kind === 'capsule') return { ...s, a: turn3(s.a), b: turn3(s.b) };
      return { ...s, centre: turn3(s.centre) };
    }),
  };
}
