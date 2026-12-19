// A capital ship lost section by section: where each of its sections is, which one a hit falls
// in, how much each hull section has left, and the points a section's blasts go off at
// (space-combat crash and destruction design, #2822, §2 and §4). Pure: no three, no React.
//
// Every place is in the hull's own unit frame (lib/combat/shipParts.js's: nose +z, up +y, the
// ship 1 long, its box's middle at the origin); multiply by the kind's metres to have the ship's.
//
// Two kinds of section, named as the ship-parts lane names them:
//   - a system section: each of lib/capital/systems.js's ids (bridge, sensors, shields, engines,
//     hangar, tractor, battery:<id>), from a parts row's `systems`; a knock-out is its first blast
//   - a hull section: section-fore, section-mid, section-aft (and a kind's own, such as
//     section-ring-port), the row's parts of kind 'section'; its health reaching 0 is its break.
//     A row that names none yet has its body's box cut in thirds along its length (CUT), until the
//     ship-parts lane measures the model's own joins
//
//   sectionsOf(row) → { systems: { [id]: { at, box } }, hull: [{ id, box, at, break? }] } ({ } and [] for none)
//   sectionAt(sections, p) → the hull section id holding p, or the nearest one along the length
//   createSectionHealth(sections, { hull = HULL }) → { health(id), hurt(id, amount) → { left, broke }, broken() }
//     each hull section starts at `hull` and breaks once, the first time it reaches 0
//   blastPoints(sections, id) → [[x, y, z]] where a section's blasts go off: its middle, then four along
//     its top: each upper long edge at a quarter and three quarters of its length (for the damage lane's chainOf(points, { gap, seed }))

export const CUT = Object.freeze(['section-aft', 'section-mid', 'section-fore']);
export const HULL = 1;
// what one hit that gets through the shields takes off the hull section it lands in (25 hits break one)
export const SECTION_HIT = 0.04;

const mid = (b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];

function thirds(box) {
  const [x0, y0, z0, x1, y1, z1] = box;
  const step = (z1 - z0) / 3;
  return CUT.map((id, i) => {
    const b = [x0, y0, z0 + step * i, x1, y1, z0 + step * (i + 1)];
    return { id, box: b, at: mid(b) };
  });
}

export function sectionsOf(row) {
  if (!row?.parts) return { systems: {}, hull: [] };
  const systems = {};
  for (const [id, s] of Object.entries(row.systems ?? {})) systems[id] = { at: s.at ?? mid(s.box), box: s.box ?? null };
  const own = row.parts.filter((p) => p.kind === 'section');
  const body = row.parts.find((p) => p.kind === 'body');
  const hull = own.length
    ? own.map((p) => ({ id: p.id, box: [...p.box], at: mid(p.box), ...(p.break ? { break: p.break } : {}) }))
    : body ? thirds(body.box) : [];
  return { systems, hull };
}

const inside = (b, p) => p[0] >= b[0] && p[0] <= b[3] && p[1] >= b[1] && p[1] <= b[4] && p[2] >= b[2] && p[2] <= b[5];

export function sectionAt(sections, p) {
  let best = null, least = Infinity;
  for (const s of sections.hull) {
    if (inside(s.box, p)) return s.id;
    const d = Math.abs(p[2] - s.at[2]);
    if (d < least) least = d, best = s.id;
  }
  return best;
}

export function createSectionHealth(sections, { hull = HULL } = {}) {
  const left = new Map(sections.hull.map((s) => [s.id, hull]));
  const gone = new Set();
  return {
    health: (id) => left.get(id) ?? null,
    hurt(id, amount) {
      if (!left.has(id)) return { left: null, broke: false };
      const now = Math.max(0, left.get(id) - Math.max(0, amount));
      left.set(id, now);
      const broke = now === 0 && !gone.has(id);
      if (broke) gone.add(id);
      return { left: now, broke };
    },
    broken: () => [...gone],
  };
}

export function blastPoints(sections, id) {
  const s = sections.systems[id] ?? sections.hull.find((h) => h.id === id);
  if (!s) return [];
  if (!s.box) return [[...s.at]];
  const [x0, , z0, x1, y1, z1] = s.box;
  const out = [[...s.at]];
  for (const q of [0.25, 0.75]) {
    const z = z0 + (z1 - z0) * q;
    out.push([x0, y1, z], [x1, y1, z]);
  }
  return out;
}
