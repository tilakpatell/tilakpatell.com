// The universe map's regions. Pure numbers, tested in Node: waypoints.js
// sits its beacons at their hubs, the director (where you are) and the
// roster (“Universe · Hero Reach”) read them.
//
// The fandoms live in neighbourhoods out in the Expanse (neighbourhoods.js),
// and each neighbourhood is a region, named for it. The wonders left round
// the Core (the Maw, Aurelia, Glacia, the Wanderer, the Graveyard) are
// grouped by complete linkage, the two groups whose furthest members are
// nearest merging again and again until CORE_GROUPS are left, each named
// for its biggest member (“Near the Maw”).
//
// Each region has a hub, its beacon: the middle of its members weighted by
// how far each reaches (the big ones pull it), lifted HUB_LIFT off the disc
// (up and down by turns), and
// pushed straight out of anything it lands in (the Veil is 700 across; a
// sun's planets reach further). The home system is a region of its own, its
// beacon just past its edge on the side the ship starts.
//
// regionAt(x, y, z) says which region a point is in: the region of the
// nearest member within LINK of it (past that member's own reach), or null
// out in the void between them.

import { EARTH, HOME_RADIUS, ORDER, POSITIONS, REACH, SUN, mapSectorOf } from './layout';
import { DEEP_SOLIDS, PLACES, WONDERS, wonderById } from './deep';
import { byId } from './universes';
import { NEIGHBOURHOODS, NEIGHBOURHOOD_OF } from './neighbourhoods';

export const LINK = 2600;
export const HUB_LIFT = 90;
const CLEAR = 1.5; // a hub stays this many of a place's reaches from its middle

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// the main sector's places out past the home system: the fandoms' planets
// (the Star Wars gate one of them) and the wonders (the portal and the Maw
// among them); the Rick and Morty sector is through its portal
// (the Vault is left out: a sealed pocket is in no region and has no beacon, so the Core's two groups, their hubs
// and the lanes laid from them are as they were before it was put there)
// (Earth is home: the middle of the stations' ring, layout.js's EARTH, a member of the home system and no far place)
// (an open nebula, deep.js's `open`, is alone in open space and no region's place: its old region holds it as it
// was, OPEN_WAS below, so no beacon moves or is renamed)
const FAR = PLACES.filter((p) => p.kind !== 'station' && p.kind !== 'vault' && p.id !== EARTH && mapSectorOf(...p.at) === 'main' && !wonderById(p.id)?.open);
const STATIONS = [...ORDER.filter((id) => byId(id).kind === 'core'), EARTH];

// what a hub must stay out of: every place by CLEAR of its reach, and
// everything solid (a sun's planets, the binary's second sun, the Citadel's
// parts are in DEEP_SOLIDS) by its own reach. (Not ship.js's SOLIDS, which
// would import this file's users back: the same list, built from the same
// sources.)
const KEEP_OUT = [
  ...FAR.map((p) => ({ at: p.at, r: p.reach * CLEAR })),
  { at: SUN.at, r: SUN.r * 1.4 },
  ...DEEP_SOLIDS.map((o) => ({ at: o.at, r: o.reach })),
];

// complete linkage down to `count` groups (each an array of places)
function cluster(places, count) {
  let groups = places.map((p) => [p]);
  const span = (a, b) => {
    let m = 0;
    for (const p of a) for (const q of b) m = Math.max(m, dist(p.at, q.at));
    return m;
  };
  while (groups.length > count) {
    let best = null;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = span(groups[i], groups[j]);
        if (!best || d < best.d) best = { d, i, j };
      }
    }
    const merged = [...groups[best.i], ...groups[best.j]];
    groups = groups.filter((_, k) => k !== best.i && k !== best.j);
    groups.push(merged);
  }
  return groups;
}

// the middle of a group, each member weighted by its reach
function centroid(group) {
  const w = group.reduce((s, p) => s + p.reach, 0);
  return [0, 1, 2].map((i) => group.reduce((s, p) => s + p.at[i] * p.reach, 0) / w);
}

// how far a lone place's hub is past its reach, toward home
const ALONE = 600;
const toward = (p, d) => {
  const k = (p.reach * CLEAR + d) / Math.hypot(p.at[0], p.at[2]);
  return [p.at[0] * (1 - k), p.at[1], p.at[2] * (1 - k)];
};

// out of everything it's inside: straight away from that thing's middle to
// just past its edge, round again until nothing holds it (a few rounds at
// most: the places are thousands apart)
function clearOf(at) {
  const p = [...at];
  for (let round = 0; round < 12; round++) {
    const o = KEEP_OUT.find((k) => dist(p, k.at) <= k.r + 1);
    if (!o) break;
    const d = dist(p, o.at);
    const u = d > 1e-6 ? p.map((v, i) => (v - o.at[i]) / d) : [0, 1, 0];
    for (let i = 0; i < 3; i++) p[i] = o.at[i] + u[i] * (o.r + 20);
  }
  return p;
}

// a world by its world's name (Middle-earth, not The Lord of the Rings), a wonder by its own
const nameOf = (id) => byId(id)?.world ?? byId(id)?.label ?? wonderById(id)?.name ?? id;

// The regions: the home system first, then a region per neighbourhood
// (neighbourhoods.js: its members and its landmarks, named for it), then the
// places left round the Core grouped by complete linkage. A region's id is
// its biggest member's, as it always was (the fleet war's fronts and the far
// fights are shared online by the beacons' ids: waypoints.js); its hub is
// its members' middle, lifted and pushed clear (a region of one: out from
// its place toward home).
// where Earth was laid while it was Earthside's world (neighbourhoods.js had it at the centre and this offset)
const EARTH_WAS = (() => {
  const n = NEIGHBOURHOODS.find((x) => x.id === 'earthside');
  return { id: EARTH, neighbourhood: n.id, at: [n.centre[0] + 3640, n.centre[1] + 560, n.centre[2] - 7280], reach: REACH[EARTH] };
})();
// The open nebulae where their regions were laid with them, 2026-12-16: the Veil in the Old Roads, the Cradle at the
// Stage's middle, each its region's biggest place, so its id and name. At their true sizes they lie alone in open
// space (deep.js's `open`), and the beacons the fleet war's fronts and far fights are shared online by must not move
// or be renamed: each is weighed in its region as it was, its old point and its old reach, for the region's id, its
// name and its hub, as Earth's is for Earthside's hub. Nothing reads where the clouds are now.
const OPEN_WAS = Object.freeze([
  Object.freeze({ id: 'veil', neighbourhood: 'oldroads', at: Object.freeze([-272800, -250, 119200]), reach: 700 }),
  Object.freeze({ id: 'cradle', neighbourhood: 'stage', at: Object.freeze([-58000, 175, 295000]), reach: 600 }),
]);
const LAID_ORDER = new Map(PLACES.map((p, k) => [p.id, k]));
const CORE_GROUPS = 2; // how many regions the places left round the Core make
export const REGION_COUNT = NEIGHBOURHOODS.length + CORE_GROUPS; // (besides the home system's)

// (a sun given to a neighbourhood after its region was made, deep.js's `sun`: one of the region's members, but its
// id, its name and its hub are reckoned without it, so the beacon the far fights are shared by stays what and where it was)
const LATER_SUNS = new Set(WONDERS.filter((w) => w.sun).map((w) => w.id));
// (`by`: the landmark a neighbourhood's beacon stands by, neighbourhoods.js's `beacon`: out from it toward home, as a
// lone place's is, where the middle of its members would stand on the ring one of them goes round)
// (`was`: places that stood in the region when its beacon was laid and have left it, weighed in its middle still, so
// the beacon stays where it was: Earth, which was Earthside's and is home now)
// (`held`: an open nebula weighed where it was, as a member, for the id, the name and the middle: OPEN_WAS)
function regionOf(all, name, i, by = null, was = [], held = []) {
  if (held.length) all = [...held, ...all].sort((a, b) => LAID_ORDER.get(a.id) - LAID_ORDER.get(b.id)); // (in the map's order, the cloud where it stood)
  const first = all.filter((p) => !LATER_SUNS.has(p.id));
  const g = first.length ? first : all;
  const biggest = g.reduce((a, b) => (b.reach > a.reach ? b : a));
  const mark = by && all.find((p) => p.id === by);
  const at = mark ? toward(mark, ALONE) : g.length + was.length > 1 ? centroid([...g, ...was]) : toward(g[0], ALONE);
  const lifted = [at[0], at[1] + (i % 2 ? -HUB_LIFT : HUB_LIFT), at[2]];
  return { id: biggest.id, name: name ?? `Near ${nameOf(biggest.id).replace(/^The /, 'the ')}`, members: all.map((p) => p.id), hub: clearOf(lifted) };
}

function build() {
  const rows = NEIGHBOURHOODS.map((n) => ({ name: n.name, neighbourhood: n.id, by: n.beacon ?? null, g: FAR.filter((p) => NEIGHBOURHOOD_OF[p.id] === n.id || (p.id === 'rmportal' && n.id === 'rift')) }));
  const left = FAR.filter((p) => !rows.some((r) => r.g.includes(p)));
  rows.push(...cluster(left, CORE_GROUPS).map((g) => ({ name: null, neighbourhood: null, g })));
  const rest = rows
    .map((r) => ({ ...r, mid: centroid([...r.g, ...OPEN_WAS.filter((o) => o.neighbourhood === r.neighbourhood)]) })) // (in the order they were laid)
    .sort((a, b) => Math.atan2(a.mid[2], a.mid[0]) - Math.atan2(b.mid[2], b.mid[0]))
    .map((r, i) => ({ ...regionOf(r.g, r.name, i, r.by, r.neighbourhood === EARTH_WAS.neighbourhood ? [EARTH_WAS] : [], OPEN_WAS.filter((o) => o.neighbourhood === r.neighbourhood)), neighbourhood: r.neighbourhood }));
  const home = { id: 'home', name: 'The home system', members: STATIONS, hub: [0, 0, HOME_RADIUS + 240], neighbourhood: null };
  return [home, ...rest];
}

export const REGIONS = build();
const BY_ID = new Map(REGIONS.map((r) => [r.id, r]));
export const regionById = (id) => BY_ID.get(id) ?? null;

// every member as { at, reach, region }, for regionAt
const MEMBERS = REGIONS.flatMap((r) =>
  r.members.map((id) => {
    const p = PLACES.find((x) => x.id === id);
    return { at: p?.at ?? POSITIONS[id], reach: p?.reach ?? REACH[id], region: r };
  }),
);

// the region (x, y, z) is in: the nearest member's, if it's within LINK of
// that member's reach; null in the void
export function regionAt(x, y, z) {
  let best = null;
  let gap = Infinity;
  for (const m of MEMBERS) {
    const g = Math.hypot(x - m.at[0], y - m.at[1], z - m.at[2]) - m.reach;
    if (g < gap) {
      gap = g;
      best = m.region;
    }
  }
  return gap <= LINK ? best : null;
}
