// The gaming world's zones, held in one place (the design: docs/superpowers/
// specs/2026-12-15-dot-matrix-gaming-world-design.md, "The zones"). A zone is
// a folder, zones/<zone>/, whose index hands defineZone one plain object;
// the registry checks them all together and answers where each one is and
// what its ground is made of. The ground (../ground/carve.js) reads its masks,
// the drawing its surfaces, the HUD and the music zoneAt.
//
// A zone:
//   id, name: its key and the name the HUD shows (the site's own, never a game's)
//   centre: [x, z], m in the page's frame (x east, z south; the origin the patch's anchor)
//   plaza: { shape: 'disc', radius } or { shape: 'box', half: [hx, hz] }, with `level` (m: the
//     ground's height inside it) and `edge` (m: how far out the ground blends back; 16 by default)
//   paths: [{ points: [[x, z], …], width }] (m), the ground smoothed along them
//   water: [{ shape: 'disc', centre, radius, depth } | { shape: 'line', points, width, depth }]
//   surface: { plaza, path }: scan roles (src/lib/three/scans.js) its ground is painted with
//   reach: m from its centre at which it loads (its plaza's size and 400 by default)
//   build(ctx) → Promise<{ group, update(dt, state), dispose() }>: the one part that draws
//
// Pure: no three.js.
//
//   defineZone(zone) → the zone, checked, filled in and frozen
//   createRegistry(zones) → { zones, get(id), zoneAt(x, z), surfaceAt(x, z), masksOf() }

const SHAPES = new Set(['disc', 'box']);
const EDGE = 16;

// how far out a plaza's own shape reaches from its centre, in the largest direction
const extent = (p) => (p.shape === 'disc' ? p.radius : Math.hypot(p.half[0], p.half[1]));

export function defineZone(zone) {
  const { id, name, centre, plaza } = zone ?? {};
  if (typeof id !== 'string' || !id) throw new Error('a zone needs an id');
  if (!Array.isArray(centre) || centre.length !== 2 || !centre.every(Number.isFinite)) throw new Error(`zone ${id} needs a centre [x, z]`);
  if (!plaza || typeof plaza !== 'object') throw new Error(`zone ${id} needs a plaza`);
  if (!SHAPES.has(plaza.shape)) throw new Error(`zone ${id}'s plaza has no shape it knows (disc or box)`);
  if (!Number.isFinite(plaza.level)) throw new Error(`zone ${id}'s plaza needs a level`);
  const filled = {
    ...zone,
    name: name ?? id,
    plaza: Object.freeze({ ...plaza, edge: plaza.edge ?? EDGE }),
    paths: Object.freeze([...(zone.paths ?? [])]),
    water: Object.freeze([...(zone.water ?? [])]),
    surface: Object.freeze({ ...(zone.surface ?? {}) }),
  };
  filled.reach = zone.reach ?? extent(filled.plaza) + filled.plaza.edge + 400;
  return Object.freeze(filled);
}

// how far (x, z) is outside a zone's plaza: ≤ 0 inside it
export function outside(zone, x, z) {
  const dx = x - zone.centre[0];
  const dz = z - zone.centre[1];
  const p = zone.plaza;
  if (p.shape === 'disc') return Math.hypot(dx, dz) - p.radius;
  const qx = Math.abs(dx) - p.half[0];
  const qz = Math.abs(dz) - p.half[1];
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

export function createRegistry(list) {
  const zones = Object.freeze([...list]);
  const byId = new Map();
  for (const z of zones) {
    if (byId.has(z.id)) throw new Error(`zone ${z.id} is registered twice`);
    byId.set(z.id, z);
  }
  for (let i = 0; i < zones.length; i++)
    for (let k = i + 1; k < zones.length; k++) {
      const a = zones[i];
      const b = zones[k];
      const gap = Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]);
      if (gap < extent(a.plaza) + a.plaza.edge + extent(b.plaza) + b.plaza.edge) throw new Error(`zones ${a.id} and ${b.id} overlap`);
    }

  const zoneAt = (x, z) => zones.find((zone) => outside(zone, x, z) <= zone.plaza.edge) ?? null;

  return {
    zones,
    get: (id) => byId.get(id) ?? null,
    zoneAt,
    surfaceAt(x, z) {
      const zone = zoneAt(x, z);
      return zone?.surface.plaza ?? null;
    },
    masksOf: () => ({
      plazas: zones.map((z) => ({ id: z.id, centre: z.centre, ...z.plaza })),
      paths: zones.flatMap((z) => z.paths),
      water: zones.flatMap((z) => z.water),
    }),
  };
}
