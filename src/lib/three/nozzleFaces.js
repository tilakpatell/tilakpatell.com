// Which faces of a ship's own model are inside its nozzles: the faces the
// engine's glow is drawn on (nozzleGlow.js), picked off the geometry by where
// they are, so no model is remodelled, repainted or given a card. The owner,
// 2026-12-15: “proper lighting in the exhaust directly mapped to the model
// area, not just a round light”. Pure: numbers in, numbers out; tested.
//
// A nozzle is { at: [x, y, z], aft: [x, y, z], r, depth?, side?, wide? } (`side` and `wide` for a slot: the way it
// runs, unit, and its half-length; the Falcon's grille is thirteen end to end): the middle of its
// mouth (the plane of its lip), the way its exhaust leaves (unit), its
// mouth's radius, and how far down the bell its throat is, in radii (DEPTH
// by default). A point's place in it is its radius from the axis in mouth
// radii (`rho`: 0 on the axis, 1 at the lip) and its depth down the bell in
// radii (`down`: 0 at the mouth, `depth` at the throat, under 0 past the lip).
//
// DEPTH: how deep a bell is taken to be when its nozzle does not say, in radii
// SLACK: { rho, out, in }: how far past the lip's radius, out past the mouth and in past the throat a
//   face may sit and still be the nozzle's (a modelled lip is a little proud; a throat plate a little deep)
// placeIn(p, nozzle) → { rho, down }
// inside(p, nozzle) → whether a point is in the nozzle's bell
// nearest(p, nozzles) → the index of the nozzle a point is nearest to, by its place in it (−1 with none)
// facesIn(positions, index, nozzles, { matrix? }) → { faces: Uint32Array of triangle numbers,
//   of: Uint16Array (each one's nozzle), count: per nozzle }: the triangles whose middle is inside a
//   nozzle; `positions` a flat xyz array, `index` a flat index or null, `matrix` 16 numbers (column
//   major, as three's) taking the geometry into the nozzles' space
// mapped(nozzles, found) → the nozzles (by index) that no face was found in: a nozzle that hangs in
//   empty space, or a mount that does not fit its model

export const DEPTH = 1.4;
export const SLACK = Object.freeze({ rho: 1.06, out: 0.12, in: 0.25, span: 1.02 });

export function placeIn(p, n) {
  const dx = p[0] - n.at[0];
  const dy = p[1] - n.at[1];
  const dz = p[2] - n.at[2];
  const along = dx * n.aft[0] + dy * n.aft[1] + dz * n.aft[2]; // (aft of the mouth is positive)
  const rx = dx - along * n.aft[0];
  const ry = dy - along * n.aft[1];
  const rz = dz - along * n.aft[2];
  // (a slot: `side` the way it runs, `wide` its half-length; its radius is then across it alone, and `span` is the
  // point's place along it, 1 at either end)
  if (n.wide > 0 && n.side) {
    const u = rx * n.side[0] + ry * n.side[1] + rz * n.side[2];
    return { rho: Math.hypot(rx - u * n.side[0], ry - u * n.side[1], rz - u * n.side[2]) / n.r, down: -along / n.r, span: Math.abs(u) / n.wide };
  }
  return { rho: Math.hypot(rx, ry, rz) / n.r, down: -along / n.r, span: 0 };
}

export function inside(p, n) {
  const { rho, down, span } = placeIn(p, n);
  return rho <= SLACK.rho && span <= SLACK.span && down >= -SLACK.out && down <= (n.depth ?? DEPTH) + SLACK.in;
}

export function nearest(p, nozzles) {
  let best = -1;
  let least = Infinity;
  for (let i = 0; i < nozzles.length; i++) {
    const { rho, down } = placeIn(p, nozzles[i]);
    const d = Math.hypot(rho, down / (nozzles[i].depth ?? DEPTH));
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

export function facesIn(positions, index, nozzles, { matrix = null } = {}) {
  const count = new Array(nozzles.length).fill(0);
  const faces = [];
  const of = [];
  const triangles = (index ? index.length : positions.length / 3) / 3;
  const m = matrix;
  const p = [0, 0, 0];
  const mid = [0, 0, 0];
  for (let t = 0; t < triangles; t++) {
    mid[0] = mid[1] = mid[2] = 0;
    for (let c = 0; c < 3; c++) {
      const v = (index ? index[t * 3 + c] : t * 3 + c) * 3;
      const [x, y, z] = [positions[v], positions[v + 1], positions[v + 2]];
      if (m) {
        p[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
        p[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        p[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      } else {
        p[0] = x;
        p[1] = y;
        p[2] = z;
      }
      mid[0] += p[0] / 3;
      mid[1] += p[1] / 3;
      mid[2] += p[2] / 3;
    }
    for (let i = 0; i < nozzles.length; i++) {
      if (!inside(mid, nozzles[i])) continue;
      faces.push(t);
      of.push(i);
      count[i]++;
      break;
    }
  }
  return { faces: Uint32Array.from(faces), of: Uint16Array.from(of), count };
}

export const mapped = (nozzles, found) => nozzles.map((_, i) => i).filter((i) => !(found.count[i] > 0));
