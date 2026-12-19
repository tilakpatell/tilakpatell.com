// Nothing on the bridge stands in anything else: the pits’ stairs, wall consoles, jambs, corner posts,
// gussets, workstations and chairs, the wall lamps on their faces, the viewports’ struts against the
// glass, the frames, the sill and the header, and the watch against all of it and the Command walk’s
// eye. Pure: each solid is its footprint on the deck (a convex polygon in x, z) and its height
// (y from, to), read from the plan and the arch’s placements (./bridgePlan.js, ./bridgeArch.js) and the
// room’s own numbers (./bridge.js, quoted where they are not exported); two solids clash when their
// heights and their footprints both overlap by more than a tenth of a millimetre.
import { describe, expect, it } from 'vitest';
import { GUSSETS, JAMB, LUMINAIRES, MULLIONS, PIT_CORNERS, PIT_RUNS, PROUD, STAIRS } from './bridgeArch';
import { BRIDGE_CREW, PIT_WALL, PLAN, VIEWPORTS } from './bridgePlan';
import { START } from './people';

const EPS = 1e-4;
const D = PIT_WALL.depth;

// convex polygons in (x, z): the separating axis test, overlap deeper than EPS on every axis
function axesOf(poly) {
  return poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];
  });
}
function overlaps(a, b) {
  for (const [nx, nz] of [...axesOf(a), ...axesOf(b)]) {
    const pa = a.map(([x, z]) => x * nx + z * nz), pb = b.map(([x, z]) => x * nx + z * nz);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= EPS) return false;
  }
  return true;
}
const clash = (a, b) => Math.min(a.y[1], b.y[1]) - Math.max(a.y[0], b.y[0]) > EPS && overlaps(a.poly, b.poly);
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const mirror = (poly) => poly.map(([x, z]) => [-x, z]).reverse();
const sides = (solid) => [solid, { ...solid, id: solid.id.replace('starboard', 'port'), poly: mirror(solid.poly) }];
function distanceToPoly(x, z, poly) {
  let inside = false, best = Infinity;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if ((p[1] > z) !== (q[1] > z) && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside;
    const dx = q[0] - p[0], dz = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - p[0] - t * dx, z - p[1] - t * dz));
  });
  return inside ? -best : best;
}

// The starboard pit’s solids (the port pit is its mirror).
const centre = PLAN.outline.reduce(([a, b], [x, z]) => [a + x / PLAN.outline.length, b + z / PLAN.outline.length], [0, 0]);
function wallBand(run, p, q, depth = D) {
  const [fx, fz] = run.from, dx = (run.to[0] - fx) / run.length, dz = (run.to[1] - fz) / run.length;
  // (the inward normal: toward the pit’s middle)
  let [nx, nz] = [-dz, dx];
  if ((centre[0] - fx) * nx + (centre[1] - fz) * nz < 0) [nx, nz] = [-nx, -nz];
  const at = (u, w) => [fx + dx * u + nx * w, fz + dz * u + nz * w];
  return [at(p, 0), at(q, 0), at(q, depth), at(p, depth)];
}
// each wall’s consoles: between its corners’ insets, less the stairs’ bays (as bridge.js lays them)
const spansOf = (run) => run.gaps.reduce((all, [a, b]) => all.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]]), [[run.start, run.length - run.end]]).filter(([p, q]) => q - p > 0.02);
const WALL_Y = [PLAN.pit.floor, 0];
const consoles = PIT_RUNS.flatMap((run, j) => spansOf(run).map(([p, q], k) => ({ id: `wall-${j}-${k}-starboard`, poly: wallBand(run, p, q), y: WALL_Y })));
const jambs = PIT_RUNS.flatMap((run, j) => run.gaps.flatMap(([a, b]) => [[a, a + JAMB], [b - JAMB, b]].map(([p, q], k) => ({ id: `jamb-${j}-${k}-starboard`, poly: wallBand(run, p, q), y: WALL_Y }))));
const posts = PIT_CORNERS.filter((c) => Math.abs(c.angle - Math.PI / 2) < 1e-6).map((c, k) => {
  const [x, z] = c.at, sx = Math.sign(c.bisector[0]), sz = Math.sign(c.bisector[1]);
  return { id: `post-${k}-starboard`, poly: rect(Math.min(x, x + sx * D), Math.max(x, x + sx * D), Math.min(z, z + sz * D), Math.max(z, z + sz * D)), y: [PLAN.pit.floor, -0.146] };
});
// the six workstations a pit and their chairs (bridge.js: x 2.52 + 1.4 j, z −1.737 + 2.87 i, the
// chair 0.88 aft; a desk ±0.5725 across and ±0.47 fore and aft with its screens, a chair ±0.311
// with its arms, from 0.273 forward of its middle to its backrest 0.29 aft)
const desks = [], chairs = [];
for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
  const x = 2.52 + 1.4 * j, z = -1.737 + i * 2.87;
  desks.push({ id: `desk-${i}-${j}-starboard`, poly: rect(x - 0.5725, x + 0.5725, z - 0.47, z + 0.47), y: [PLAN.pit.floor, -0.791 + 0.62] });
  chairs.push({ id: `chair-${i}-${j}-starboard`, poly: rect(x - 0.311, x + 0.311, z + 0.88 - 0.273, z + 0.88 + 0.29), y: [PLAN.pit.floor, -0.53] });
}
// the kit’s stair: 0.64 m across, from its lip at the aft wall 1.12 m forward to its foot, from the
// pit’s floor to the top of its handrails (its anchors behind the wall’s face, under the deck, are
// in the wall and out of sight: not counted)
const stairs = STAIRS.filter((st) => st.x > 0).map((st) => ({ id: `${st.id}`, poly: rect(st.x - st.width / 2, st.x + st.width / 2, st.foot, st.top), y: [PLAN.pit.floor, 0.937] }));
// a gusset: its plate 0.3 m along the corner’s bisector, 28 mm thick with its bevel, and its rivet
const gussets = GUSSETS.map((g, k) => {
  const [bx, bz] = g.toward, [px, pz] = [-bz, bx], t = 0.014, [x, z] = g.at;
  const plate = [[x + px * t, z + pz * t], [x + bx * g.size + px * t, z + bz * g.size + pz * t], [x + bx * g.size - px * t, z + bz * g.size - pz * t], [x - px * t, z - pz * t]];
  return [
    { id: `gusset-${k}-starboard`, poly: plate, y: [PLAN.pit.floor, PLAN.pit.floor + g.size] },
    // (a round rivet 50 mm across: the eighteen-sided cylinder inside this octagon)
    { id: `rivet-${k}-starboard`, poly: Array.from({ length: 8 }, (_, n) => [x + 0.0271 * Math.cos((n * Math.PI) / 4), z + 0.0271 * Math.sin((n * Math.PI) / 4)]), y: [PLAN.pit.floor, PLAN.pit.floor + 0.04] },
  ];
}).flat();

const pit = (list) => list.flatMap(sides);
const crowd = (lists) => lists.flatMap(pit);

describe('the crew pits: nothing in anything', () => {
  it('opens a framed bay in the aft wall’s consoles where each stair goes down, and lays no console in it', () => {
    const aft = PIT_RUNS.find((r) => r.from[1] === PLAN.pit.aft && r.to[1] === PLAN.pit.aft);
    expect(aft.gaps).toHaveLength(1);
    const st = STAIRS.find((s) => s.x > 0);
    const [a, b] = aft.gaps[0];
    // (the gap’s edges, as |x|: a jamb outside a centimetre’s clearance each side of the stair)
    const xs = [aft.from[0] - b, aft.from[0] - a];
    expect(xs[0]).toBeCloseTo(st.x - st.width / 2 - 0.01 - JAMB, 9);
    expect(xs[1]).toBeCloseTo(st.x + st.width / 2 + 0.01 + JAMB, 9);
    for (const c of consoles) expect(clash(c, stairs[0]), c.id).toBe(false);
  });
  it('stands each stair clear of every console, jamb, corner post, desk and chair, in both pits', () => {
    const others = crowd([consoles, jambs, posts, desks, chairs, gussets]);
    for (const st of pit(stairs)) for (const o of others) expect(clash(st, o), `${st.id} in ${o.id}`).toBe(false);
    for (const st of STAIRS) {
      // clear of the outboard wall’s consoles and of the aftmost chair by the ruling’s margins
      expect(Math.abs(st.x) + st.width / 2).toBeLessThanOrEqual(5.08);
      expect(Math.abs(st.x) - st.width / 2).toBeGreaterThanOrEqual(4.42);
      // seated on the pit’s floor and the deck, its lip at the aft wall
      expect(st.top).toBe(PLAN.pit.aft);
      expect(st.top - st.foot).toBeCloseTo(1.12, 9);
    }
  });
  it('meets each pair of walls’ consoles on the corner’s bisector, never one in the other', () => {
    const walls = [...consoles, ...jambs, ...posts];
    for (let i = 0; i < walls.length; i++) for (let k = i + 1; k < walls.length; k++) expect(clash(walls[i], walls[k]), `${walls[i].id} in ${walls[k].id}`).toBe(false);
  });
  it('stands every gusset and its rivet clear of the consoles, the stairs, the desks and the chairs', () => {
    expect(GUSSETS).toHaveLength(PIT_CORNERS.length - 1);
    const others = crowd([consoles, jambs, posts, desks, chairs, stairs]);
    for (const g of pit(gussets)) for (const o of others) expect(clash(g, o), `${g.id} in ${o.id}`).toBe(false);
  });
  it('keeps the desks and chairs clear of the walls and of each other', () => {
    const fixed = [...desks, ...chairs];
    for (const f of fixed) for (const w of [...consoles, ...jambs, ...posts]) expect(clash(f, w), `${f.id} in ${w.id}`).toBe(false);
  });
});

describe('the wall lamps on their faces', () => {
  it('hangs each housing inside the flat of its face, proud of it, nothing over the bevels', () => {
    expect(LUMINAIRES).toHaveLength(6);
    for (const l of LUMINAIRES) {
      const [w, h] = l.outer;
      expect(w, l.id).toBeLessThanOrEqual(l.face.width);
      expect(l.at[1] - h / 2, l.id).toBeGreaterThanOrEqual(l.face.y - l.face.height / 2);
      expect(l.at[1] + h / 2, l.id).toBeLessThanOrEqual(l.face.y + l.face.height / 2);
      // (its back a few millimetres off the face, on the room’s side)
      const off = l.kit === 'WallLampAft' ? l.face.at - l.at[2] : Math.abs(l.face.at) - Math.abs(l.at[0]);
      expect(off, l.id).toBeCloseTo(PROUD, 9);
      expect(PROUD).toBeGreaterThan(0.002);
      // (the arch’s own lamp, where the kit will not load, inside the kit’s housing: ring and caps)
      expect(l.w + 0.09 + 0.024, l.id).toBeLessThanOrEqual(w);
      expect(l.h + 2 * (0.07 + 0.025), l.id).toBeLessThanOrEqual(h + 1e-9);
    }
    // the aft lamps centred on their cabinets
    for (const l of LUMINAIRES.filter((x) => x.kit === 'WallLampAft')) expect(l.at[0]).toBe(l.face.x);
  });
});

describe('the viewports’ struts', () => {
  // A bay is a plane 9 m out; its frame’s face stands 0.136 m in front of it, its glass 0.172 m
  // behind. The sill consoles’ crest (their tilted slab and the panels on it) is under 0.97 m, the
  // header’s underside at 3.62 m (bridge.js’s viewport()).
  const FRAME = 0.136, GLASS = -0.172, SILL = 0.97, HEADER = 3.62;
  // the kit’s strut: ±0.128 across, 0.105 back and 0.12 forward of its line
  const corners = (mu) => {
    const out = [];
    for (const y of [mu.foot, mu.head]) for (const x of [-0.128, 0.128]) for (const z of [-0.105, 0.12]) {
      const lx = x + mu.along(y), c = Math.cos(mu.yaw), s = Math.sin(mu.yaw);
      // (its frame turned by its yaw: local x along (cos, −sin), local z along (sin, cos))
      out.push([mu.at[0] + c * lx + s * z, y, mu.at[2] - s * lx + c * z]);
    }
    return out;
  };
  // how far a point stands in front of the bay plane it is over (+: on the room’s side)
  const inFront = ([x, , z]) => {
    const angle = Math.atan2(x, -z), bay = Math.round(angle / VIEWPORTS.step), a = bay * VIEWPORTS.step;
    return VIEWPORTS.radius - (x * Math.sin(a) - z * Math.cos(a));
  };
  it('stands every strut in front of both bays’ frames, never in the glass', () => {
    for (const mu of MULLIONS) for (const p of corners(mu)) {
      expect(inFront(p), `strut at ${mu.angle.toFixed(3)}`).toBeGreaterThan(FRAME + 0.003);
      expect(inFront(p)).toBeGreaterThan(GLASS);
    }
  });
  it('stands each on the sill consoles’ crest and meets the header’s underside', () => {
    for (const mu of MULLIONS) {
      expect(mu.foot).toBeGreaterThan(SILL + 0.01);
      expect(mu.head).toBeLessThanOrEqual(HEADER);
      expect(mu.foot).toBeGreaterThan(VIEWPORTS.sill);
    }
  });
  it('follows the frame between its bays: where the two bays’ glass meets, at its middle, it is on the shared edge', () => {
    for (const mu of MULLIONS) {
      // (the glass of the bay its foot leans into ends `taper` past the edge at the glass’s foot)
      const glassFoot = VIEWPORTS.middle - VIEWPORTS.glass / 2;
      expect(mu.along(glassFoot)).toBeCloseTo(mu.sign * VIEWPORTS.taper, 9);
      expect(mu.along(VIEWPORTS.middle + VIEWPORTS.glass / 2)).toBeCloseTo(-mu.sign * VIEWPORTS.taper, 9);
    }
  });
});

describe('the watch', () => {
  const R = 0.25;
  const solids = crowd([consoles, jambs, posts, desks, chairs, stairs, gussets]);
  const clear = (x, z, y = 0) => solids.filter((o) => y < o.y[1] && y + 1.8 > o.y[0]).every((o) => distanceToPoly(x, z, o.poly) >= R);
  it('stands every post clear of the pits’ walls, their stairs, desks and chairs', () => {
    for (const c of BRIDGE_CREW) {
      const y = c.y ?? 0;
      const where = c.beat ?? [c.at];
      for (let k = 0; k < where.length; k++) expect(clear(where[k][0], where[k][1], y), c.id).toBe(true);
    }
  });
  it('turns the walk’s watch about short of the Command walk’s eye, never through it', () => {
    const watch = BRIDGE_CREW.find((c) => c.id === 'watch-walk');
    const aft = Math.max(...watch.beat.map((p) => p[1]));
    expect(aft).toBe(3.6);
    expect(START.vader.z - aft).toBeGreaterThan(1.5);
    // along the whole beat, clear of the eye and on the walk
    const [a, b] = watch.beat;
    for (let t = 0; t <= 1; t += 0.05) {
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      expect(Math.hypot(x - START.vader.x, z - START.vader.z)).toBeGreaterThan(1.5);
      expect(Math.abs(x) + R).toBeLessThan(PLAN.walk);
    }
  });
  it('stands the door’s troopers clear of the aft cabinets and the pits’ rim', () => {
    for (const c of BRIDGE_CREW.filter((x) => x.kind === 'trooper')) {
      // the cabinets’ faces at z 8.55 and over; the pits’ aft rim at 6.5, the stairs’ plates to 6.68
      expect(c.at[1] + 0.3).toBeLessThan(8.55);
      expect(c.at[1] - 0.3).toBeGreaterThan(PLAN.pit.aft + 0.18);
    }
  });
});
