// The pure half of a ship's fracture: the frames, the cuts and the counts,
// with no file and no Houdini in it, so the tests can hold them.
//
// A ship's file is drawn in its own frame (the GLB's scene, "file units");
// lib/combat/shipParts.js measures the same ship in its unit frame (nose +z,
// 1 long along z, the box's middle at the origin: scripts/lib/ship-model.mjs).
//   toFile(frame, p) / toUnit(frame, p) → a point from one frame to the other
//   breakTable(row, { metres, kg }) → [{ id, kind, root, seam, share, mass (kg),
//     collider: { at, size } (unit frame), metres }]: what each piece must carry,
//     read off the parts row exactly as lib/combat/flight/breakup.js reads it
//   CUTS: the four cuts the site loads (scripts/gen3d/budget.mjs), and which
//     pieces each keeps: Low fuses a wing with its pylon and the small parts
//     with the ball, so it has fewer and bigger pieces of the same break
//   piecesFor(table, cut) → [{ id, parts: [part ids it carries] }]
//   bodyName(id) / tornName(id) → the node names docs/assets/colliders.md asks for

export const LEAST_SHARE = 0.02; // lib/combat/flight/breakup.js's BREAKUP.least: no piece is lighter than this share
export const HULLS_PER_BREAK = 8; // lib/physics/breaks.js's BREAK.hullsPerBreak
export const LIVE = 64; // lib/physics/breaks.js's BREAK.live

export const toUnit = ({ mid, length }, p) => p.map((v, k) => (v - mid[k]) / length);
export const toFile = ({ mid, length }, p) => p.map((v, k) => v * length + mid[k]);

const middle = (b) => [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2);
const volume = (b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);

export function breakTable(row, { metres, kg }) {
  return row.parts.filter((p) => p.break).map((p) => {
    const share = Math.max(LEAST_SHARE, p.break.mass);
    return {
      id: p.id,
      kind: p.kind,
      root: p.break.root,
      seam: p.break.seam,
      share,
      mass: kg * share,
      collider: { at: p.break.collider.at, size: p.break.collider.size },
      metres: p.break.collider.size.map((v) => v * metres),
    };
  });
}

// what is left when every breakable part has gone: the body's box, and its share
// as lib/combat/flight/breakup.js's `halves` reckons it (what the parts leave of one)
export function bodyEntry(row, { metres, kg }) {
  const body = row.parts.find((p) => p.kind === 'body');
  const parts = row.parts.filter((p) => p.break);
  const share = Math.max(0, 1 - parts.reduce((s, p) => s + Math.max(LEAST_SHARE, p.break.mass), 0));
  const size = [0, 1, 2].map((k) => body.box[k + 3] - body.box[k]);
  return { id: 'body', kind: 'body', share, mass: kg * share, collider: { at: middle(body.box), size }, metres: size.map((v) => v * metres), volume: volume(body.box) };
}

export const CUTS = Object.freeze({
  ultra: { suffix: '.ultra', fuse: false },
  hq: { suffix: '.hq', fuse: false },
  mid: { suffix: '', fuse: false },
  lo: { suffix: '.lo', fuse: true },
});

// Low's pieces: each wing goes with its pylon (one big piece a side), and the
// parts too small to read at Low's distance (the hatch, the engines' bells)
// stay on the ball: the same break, in fewer and bigger pieces
export function piecesFor(table, cut, { fuse = { wing: 'pylon', small: 0.05 } } = {}) {
  const ids = table.map((t) => t.id);
  if (!CUTS[cut]?.fuse) return [...ids.map((id) => ({ id, parts: [id] })), { id: 'body', parts: [] }];
  const out = [];
  const taken = new Set();
  for (const t of table) {
    if (taken.has(t.id) || t.kind !== 'wing') continue;
    const side = t.id.split('-').pop();
    const partner = table.find((u) => u.id === `${fuse.wing}-${side}`);
    const parts = partner ? [t.id, partner.id] : [t.id];
    for (const id of parts) taken.add(id);
    out.push({ id: t.id, parts });
  }
  const small = table.filter((t) => !taken.has(t.id) && Math.max(...t.collider.size) < fuse.small);
  for (const t of table) if (!taken.has(t.id) && !small.includes(t)) { taken.add(t.id); out.push({ id: t.id, parts: [t.id] }); }
  out.push({ id: 'body', parts: small.map((t) => t.id) });
  return out;
}

export const bodyName = (id) => (id === 'body' ? 'part_body_physical_fixed' : `part_${id}_physical_dynamic`);
export const tornName = (id) => `part_${id}_torn`;

// One of Low's fused pieces, as one body: the parts' masses summed, and a box
// holding all their boxes; the ball keeps its own box (the small parts ride
// inside it) and takes their mass
export function fuseEntry(e, others) {
  if (!others.length) return e;
  const share = e.share + others.reduce((s, o) => s + o.share, 0);
  const mass = e.mass + others.reduce((s, o) => s + o.mass, 0);
  if (e.id === 'body') return { ...e, share, mass };
  const boxes = [e, ...others].map(({ collider: { at, size } }) => [0, 1, 2].map((k) => at[k] - size[k] / 2).concat([0, 1, 2].map((k) => at[k] + size[k] / 2)));
  const b = [0, 1, 2].map((k) => Math.min(...boxes.map((x) => x[k]))).concat([3, 4, 5].map((k) => Math.max(...boxes.map((x) => x[k]))));
  const collider = { at: [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2), size: [0, 1, 2].map((k) => b[k + 3] - b[k]) };
  return { ...e, share, mass, collider };
}
