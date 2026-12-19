// Whether a gun house is seated over the drum it stands on: the capital ships manager's test for a gun on a drum
// (#3001, 7800491937), in place of a level footprint. Pure. scripts/capital-house-seated.mjs reads the Star
// Destroyer's eight houses and their drums from the files.
//
//   seatedOf({ outline, height, rim, drum, details, yaws }) → { shows, standOff, overhang }
//     outline: the house's shell seen from above, [[x, z]] about its turning axis at rest (any points; their outline is
//       taken); height: the shell's height over its rim; rim: the rim's height; drum: { at: [x, z] its axis, radius,
//       top } its top face; details: [[x, y, z]] the points of whatever the drum carries above its top face, about the
//       same axis; yaws: the turns of the house to try (its arc)
//     shows: how many of the details stand outside the shell's outline, or above its top, at any of those turns
//       (a drum showing through the house: a fault)
//     standOff: (rim − drum top) / the house's longer side: above 0 the house floats, below it sinks into the drum
//     overhang: how far the shell's outline reaches past the drum's edge at the worst turn, over the house's longer side
//   hull2d(points) → their convex outline, counter-clockwise; inside(outline, [x, z]) → whether a point is within it

export function hull2d(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export function inside(outline, [x, z]) {
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < -1e-9) return false;
  }
  return true;
}

const turn = ([x, z], a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

export function seatedOf({ outline, height, rim, drum, details, yaws }) {
  const shell = hull2d(outline);
  const xs = shell.map((p) => p[0]), zs = shell.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  let shows = 0;
  for (const [x, y, z] of details) {
    if (y <= drum.top + 1e-9) continue;
    // (in the house's own frame at each turn: a detail outside the shell, or over its top, shows at that turn)
    if (y > rim + height || yaws.some((a) => !inside(shell, turn([x - drum.at[0], z - drum.at[1]], -a)))) shows++;
  }
  let reach = 0;
  for (const a of yaws) for (const p of shell) reach = Math.max(reach, Math.hypot(...turn(p, a)));
  return { shows, standOff: (rim - drum.top) / span, overhang: Math.max(0, reach - drum.radius) / span };
}
