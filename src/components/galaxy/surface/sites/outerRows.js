// Stands as scatter rows, for the Outer Rim worlds' sites (sites/outer.js,
// sites/nevarro.js): a place's trees, shards, lamps or houses said one by
// one (stand.js's grove, a ring, a street) and drawn as a row a kind, one
// instanced draw each (placer.js's scatter, a row's `items`), not a model
// put for every one of them. A thing put on its own is solid over its whole
// box, so a tree was a wall as wide as its crown; a row says how wide each
// kind stands (`solid`).
// A row is for the light and many (3,000 triangles and under: trees, ferns,
// shards, rocks, lamps): it is drawn whole wherever you look, where a thing
// put on its own is drawn only in view, so a row of houses costs more
// triangles than the draws it saves (evidence/sw-audit-outer).
//
//   standRows(things, { at, yaw, solid, opts, shadow, canopy }) → rows
//     things  [{ kind, at: [x, z], yaw?, scale?, sink? }], in the frame of
//             `at` turned `yaw` (a place's own, as sites/index.js turns its
//             things); a thing hung at a height (`y`) or with a pose of its
//             own is not a row's: it is refused, loudly
//     solid   false (walked through), true (the placer's own guess), a
//             radius in metres, or { [kind]: any of those }
//     opts    { [kind]: a built kind's options }
//     shadow, canopy   { [kind]: … } or one for all: whether it throws a
//             shadow, how wide its crown shades the ground (metres at scale 1)
// A row holds one kind at one sink (a row's sink is all its items').

const turn = ([x, z], yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)];
const r2 = (v) => Math.round(v * 100) / 100;
const pick = (v, kind) => (v && typeof v === 'object' && !Array.isArray(v) ? v[kind] : v);
const POSED = ['y', 'abs', 'pitch', 'roll', 'model', 'url'];

export function standRows(things, { at = [0, 0], yaw = 0, solid = true, opts, shadow, canopy } = {}) {
  const rows = new Map();
  for (const t of things) {
    const posed = POSED.find((k) => t[k] !== undefined);
    if (posed) throw new Error(`standRows: ${t.kind} has a ${posed} of its own, which a row can't keep`);
    const sink = t.sink ?? 0.1;
    const key = `${t.kind}|${sink}`;
    if (!rows.has(key)) {
      const row = { kind: t.kind, items: [], sink, solid: pick(solid, t.kind) ?? true };
      if (opts?.[t.kind]) row.opts = opts[t.kind];
      if (pick(shadow, t.kind) === false) row.shadow = false;
      const c = pick(canopy, t.kind);
      if (c) row.canopy = c;
      rows.set(key, row);
    }
    const [x, z] = turn(t.at, yaw);
    rows.get(key).items.push({ at: [r2(at[0] + x), r2(at[1] + z)], yaw: r2((t.yaw ?? 0) + yaw), scale: t.scale ?? 1 });
  }
  return [...rows.values()];
}
