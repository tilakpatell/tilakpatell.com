// Contact’s inside: the comms array, an embassy and a post office. Its hall
// is the control room, 40 m across the spine, its whole east wall a window
// on the great dish (insideKit.js’s SPACE_KINDS; the dish itself is its
// scene’s, contactScene.js): a bank of consoles facing the glass, the
// array’s model on its dais, a panel a channel. Five wings off it: embassy
// row to the west (a booth a world, along both walls), the envoys’ lounge
// and the post room either side of the lobby (the post room’s second door
// is the lobby’s own), the listening post and the observation deck either
// side of the screen room. The way from the ship to the screen is the
// spine’s, straight ahead and no longer than it was: the hall is as deep as
// before, and nothing stands in its aisle. Its words are homeWords.js’s, by
// slot. Pure: the contract is index.js’s, the tools are homePlan.js’s.
//
//   WORLDS: the worlds with a booth on embassy row, in the map’s order: [{ id, accent }]
//   boothsOf(row) → [{ id, accent, x, z, yaw, side }]   where each booth stands in the row’s box, its
//     counter’s middle, facing (sin yaw, cos yaw) into the row
//   BOOTH = { w, d, h }: a booth’s box, metres; TUBES: the post room’s three tube heads’ channels
//   tubesOf(post) → [{ slot, x, z }]: where each tube’s head stands, against the post room’s north wall
//   listenDesk(listen) → { x, z }: the listening post’s desk’s middle, against its east wall
//   ENVOYS: a world → who stands for it at its booth (an id of homeCast.js’s FOLK; one of the universe’s
//     own, or an outpost hand, for a world with nobody of its own in the table)
//   envoyAt(booth, row) → [x, z, yaw]: where its envoy stands, beside its booth on the row’s middle side, a
//     step out from the counter, facing across the row (clear of the booth’s card: you face one or the other)
//   coordsOf(id) → { bearing, mark, range, text }: a world’s place on the map from the home sun (layout.js’s
//     POSITIONS): its bearing and mark in degrees, its range in thousands of the map’s units
//   CHANNEL_NAMES: a tube’s channel → its name
//   DISH: the great dish out of the hall’s east glass, metres east of the glass; dishTurn(t), beamTurn(t):
//     how it is turned at its scene’s clock t (radians), and its beacon’s beam, folded to the arm toward the
//     hull (0 straight at the glass)
//   beaconAt(t, hall) → { at, to, k }: the beacon’s beam as a lamp inside the glass (its `lights` row’s path):
//     where it comes in, where it lands on the floor, and how much of it shows (none while it points away)

import { FOLK } from '../homeCast';
import { POSITIONS } from '../../layout';
import { UNIVERSES, byId } from '../../universes';

export const WORLDS = Object.freeze(UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => Object.freeze({ id: u.id, accent: u.accent })));
export const BOOTH = Object.freeze({ w: 3.2, d: 2.2, h: 2.6 });
export const TUBES = Object.freeze(['email', 'github', 'linkedin']);
export const CHANNEL_NAMES = Object.freeze({ email: 'Email', github: 'GitHub', linkedin: 'LinkedIn' });
export const ENVOYS = Object.freeze({
  starwars: 'rodian',
  music: 'flitwick',
  middleearth: 'elrond',
  transformers: 'orrin',
  marvel: 'sable',
  breakingbad: 'saul',
  office: 'dwight',
  rickmorty: 'meeseeks',
  gaming: 'vex',
  travel: 'lumen',
  caribbean: 'fernando',
  invincible: 'mossa',
  potter: 'mcgonagall',
});
// (the folk table’s worlds, by the map’s world: an envoy from the table’s own world speaks as themselves)
// (the row is held to its frame: its envoys are the table’s lighter figures, 8,000 to 14,500 triangles each,
// so Invincible’s three, at 31,000, give way to one of the universe’s own)
const FOLK_WORLD = Object.freeze({ starwars: 'galaxy', middleearth: 'middleearth', breakingbad: 'albuquerque', office: 'office', rickmorty: 'c137', potter: 'hogwarts' });
// (the worlds whose envoys stay on the low tier, which keeps every second row: the lightest figures, so the
// row keeps to low’s frame; their rows go first of each pair)
export const LOW_ENVOYS = Object.freeze(['music', 'potter', 'marvel', 'gaming', 'travel', 'transformers', 'caribbean']);
const ENVOY_OUT = 1.6; // metres an envoy stands out from its booth’s middle, toward the row’s middle
const ENVOY_ALONG = 2.3; // and along the wall from it, toward the row’s middle: past the booth’s end
const SUN = '#ffd9a0'; // the sun’s light in through the glass
const SCREEN_GLOW = '#7fd4ff'; // a console’s screens on whoever stands at it
const AISLE = 2.5; // metres either side of the spine kept clear in the hall
const OUT = 0.9; // a booth’s back from the row’s edge (homePlan.js’s PROP_OUT)
const HALL_DOOR = 3.6; // metres either side of the hall’s door on the row’s east wall kept clear (its surround)
const HALL = Object.freeze({ kind: 'comms', w: 40, d: 16, h: 10 });
const ROW = Object.freeze({ w: 12, north: 16, south: 8 }); // the row’s width, and how far it runs on past the hall’s north and south walls

export function boothsOf(R) {
  const mid = R.z0 + ROW.north + HALL.d / 2; // (the hall’s door)
  const west = WORLDS.length - 6;
  const zs = Array.from({ length: west }, (_, i) => R.z0 + ((R.z1 - R.z0) * (i + 0.5)) / west);
  // (the east wall: four north of the hall’s door, two south of it)
  const north = Array.from({ length: 4 }, (_, i) => R.z0 + ((mid - HALL_DOOR - R.z0) * (i + 0.5)) / 4);
  const south = Array.from({ length: 2 }, (_, i) => mid + HALL_DOOR + ((R.z1 - mid - HALL_DOOR) * (i + 0.5)) / 2);
  const at = [...zs.map((z) => ['w', z]), ...[...north, ...south].map((z) => ['e', z])];
  // (dealt across the row in turn, so the map’s neighbours face each other)
  const order = [];
  for (let i = 0; i < west; i++) {
    order.push(at[i]);
    if (i < 6) order.push(at[west + i]);
  }
  return WORLDS.map((w, i) => {
    const [side, z] = order[i];
    const x = side === 'w' ? R.x0 + OUT + BOOTH.d / 2 : R.x1 - OUT - BOOTH.d / 2;
    return { id: w.id, accent: w.accent, x, z, yaw: side === 'w' ? Math.PI / 2 : -Math.PI / 2, side };
  });
}

export function envoyAt(b, R) {
  const fx = Math.sin(b.yaw);
  const k = b.z < (R.z0 + R.z1) / 2 ? 1 : -1;
  // (facing across the row, turned a little toward its booth)
  return [b.x + fx * ENVOY_OUT, b.z + k * ENVOY_ALONG, b.yaw - fx * k * 0.5];
}

export function coordsOf(id) {
  const [x, y, z] = POSITIONS[id] ?? [0, 0, 0];
  const bearing = Math.round(((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360) % 360;
  const mark = Math.round((Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI);
  const range = Math.round(Math.hypot(x, y, z) / 100) / 10;
  const text = `bearing ${String(bearing).padStart(3, '0')}, mark ${mark < 0 ? '−' : '+'}${String(Math.abs(mark)).padStart(2, '0')}, range ${range}k`;
  return { bearing, mark, range, text };
}

// the listening post’s desk (its middle), along its east wall under the panel, its width along z
export const DISH = Object.freeze({ out: 20, spin: 1.1 });
export const dishTurn = (t) => 1.15 + Math.sin(t * 0.11) * 0.6;
export function beamTurn(t) {
  const a = (((t * DISH.spin + dishTurn(t)) % Math.PI) + Math.PI) % Math.PI;
  return a - Math.PI / 2;
}
const ease = (x) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
export function beaconAt(t, H) {
  const a = beamTurn(t);
  const mid = (H.z0 + H.z1) / 2;
  const zAt = (x) => mid + (H.x1 + DISH.out - x) * Math.tan(a);
  const [x0, x1] = [H.x1 - 0.6, H.x1 - 14];
  const [z0, z1] = [H.z0 + 0.9, H.z1 - 0.9];
  const clamp = (z) => Math.min(z1, Math.max(z0, z));
  const zw = zAt(x0);
  // (in through the glass only while it points at the hull, and fading at the glass’s ends)
  const k = Math.abs(a) < 1.2 ? ease((0.6 - Math.abs(a)) / 0.12) * ease((zw - z0) / 0.8) * ease((z1 - zw) / 0.8) : 0;
  return { at: [x0, 3.4, clamp(zw)], to: [x1, 0, clamp(zAt(x1))], k };
}
export const listenDesk = (N) => ({ x: N.x1 - 0.9 - 0.48, z: N.z0 + 6.4 });
export const tubesOf = (P) => TUBES.map((slot, i) => ({ slot, x: P.x0 + 13 + i * 3.6, z: P.z0 + 1.6 }));

export default Object.freeze({
  id: 'contact',
  hall: HALL,
  kinds: Object.freeze(['embassy', 'lounge', 'post', 'listening', 'observation']),
  wings({ room, door, at }) {
    const { hall: H, lobby: L, screen: S } = at;
    const mid = (H.z0 + H.z1) / 2;
    room('row', 'embassy', 'Embassy row', H.x0 - ROW.w, H.z0 - ROW.north, ROW.w, ROW.north + HALL.d + ROW.south, 7);
    door('hall-row', 'hall', 'row', H.x0, mid, { axis: 'z', w: 4 });
    room('lounge', 'lounge', 'The envoys’ lounge', H.x0, L.z0, L.x0 - H.x0, L.z1 - L.z0, 5);
    door('hall-lounge', 'hall', 'lounge', -13, H.z1);
    room('post', 'post', 'The post room', L.x1, L.z0, 24, L.z1 - L.z0, 6);
    door('hall-post', 'hall', 'post', 13, H.z1, { w: 3 });
    door('lobby-post', 'lobby', 'post', L.x1, (L.z0 + L.z1) / 2, { axis: 'z' });
    room('listen', 'listening', 'The listening post', H.x0, S.z0, S.x0 - H.x0, S.z1 - S.z0, 5);
    door('hall-listen', 'hall', 'listen', -14, H.z0);
    room('deck', 'observation', 'The observation deck', S.x1, S.z0, H.x1 - S.x1, S.z1 - S.z0, 6);
    door('hall-deck', 'hall', 'deck', 14, H.z0);
  },
  things({ H, B, panel, prop, solids, spots, YAW }) {
    const mid = (H.z0 + H.z1) / 2;
    // ── the control room: the consoles face the glass and the dish beyond it, the aisle clear ──
    for (const dz of [-4, 0, 4]) prop('console', 'hall', [12.5, mid + dz], YAW.e, 2.6, [2.6, 1.2], { free: true, h: 1.4, slot: dz ? null : 'console' });
    for (const dz of [-2, 2]) prop('console', 'hall', [7, mid + dz], YAW.e, 2.6, [2.6, 1.2], { free: true, h: 1.4 });
    // (the array’s model on its dais, west of the aisle; the scene draws the dais and what turns over it)
    prop('dish', 'hall', [-10, mid], Math.PI / 2 + 0.5, 3.2, [2.4, 2.4], { free: true, h: 3.2 });
    spots.push({ id: 'hall-array', kind: 'read', room: 'hall', x: -10 + AISLE + 0.3, z: mid, px: -10, pz: mid, reach: 1.9, slot: 'array' });
    panel('email', 'hall', 'n', -7.9, { y: 3, w: 3.6, h: 2.2 });
    panel('github', 'hall', 'n', 7.9, { y: 3, w: 3.6, h: 2.2 });
    panel('linkedin', 'hall', 's', -7.4, { y: 3, w: 3.6, h: 2.2 });
    panel('site', 'hall', 's', 7, { y: 3, w: 3.6, h: 2.2 });
    panel('rowsign', 'hall', 'w', mid, { y: 5.4, w: 4.4, h: 1.5, read: false });

    // ── embassy row: a booth a world (its counter and its colours are the scene’s), its sign over it ──
    const R = B.row;
    for (const b of boothsOf(R)) {
      const slot = `embassy-${b.id}`;
      const fx = Math.sin(b.yaw);
      solids.push({ room: 'row', box: { x0: b.x - BOOTH.d / 2, x1: b.x + BOOTH.d / 2, z0: b.z - BOOTH.w / 2, z1: b.z + BOOTH.w / 2, y0: 0, y1: BOOTH.h } });
      spots.push({ id: `row-${slot}`, kind: 'read', room: 'row', x: b.x + fx * (BOOTH.d / 2 + 1.1), z: b.z, px: b.x, pz: b.z, reach: 1.9, slot });
      panel(slot, 'row', b.side, b.z, { y: 3.9, w: 3, h: 1.3, read: false });
    }
    panel('rowsign', 'row', 'n', (R.x0 + R.x1) / 2, { y: 4.4, w: 6, h: 2, read: false });
    panel('rowsign', 'row', 's', (R.x0 + R.x1) / 2, { y: 4.4, w: 6, h: 2, read: false });

    // ── the envoys’ lounge: two sofas round a table, a shelf, why it is open ──
    const G = B.lounge;
    const gx = G.x0 + 4.4;
    const gz = (G.z0 + G.z1) / 2 - 0.2;
    prop('holotable', 'lounge', [gx, gz], 0, 2.4, [2.4, 2.4], { free: true, h: 1.2 });
    prop('sofa', 'lounge', ['s', gx], 0, 3.2, [3.2, 1.6], { h: 1 });
    prop('sofa', 'lounge', ['w', gz], 0, 3.2, [3.2, 1.6], { h: 1 });
    prop('shelf', 'lounge', ['e', gz + 0.4], 0, 2.4, [2.4, 1.1], { h: 3.3 });
    panel('lounge', 'lounge', 's', G.x1 - 5, { y: 2.5, w: 3.4, h: 1.9 });

    // ── the post room: pigeonholes, the sorting bench, a tube a channel (the tubes are the scene’s) ──
    const P = B.post;
    for (const x of [P.x0 + 5.2, P.x0 + 7.6, P.x0 + 10]) prop('cabinet', 'post', ['s', x], 0, 2.2, [2.1, 0.6], { h: 2.2 });
    prop('bench', 'post', ['s', P.x1 - 6], 0, 2.6, [2.6, 1.2], { h: 1.2 });
    prop('case', 'post', ['e', (P.z0 + P.z1) / 2], 0, 1.7, [1.3, 1.1], { h: 1.8 });
    for (const t of tubesOf(P)) {
      solids.push({ room: 'post', box: { x0: t.x - 0.6, x1: t.x + 0.6, z0: P.z0, z1: t.z + 0.45, y0: 0, y1: 2.4 } });
      panel(t.slot, 'post', 'n', t.x, { y: 3.9, w: 2.6, h: 1.3, read: false });
    }
    panel('post', 'post', 'n', P.x0 + 2.9, { y: 2.6, w: 2.8, h: 1.8 });

    // ── the listening post: a console under the wall of scopes (the scene’s), a scope a world ──
    const N = B.listen;
    prop('console', 'listen', [(N.x0 + N.x1) / 2, N.z0 + 4.6], 0, 2.6, [2.6, 1.2], { free: true, h: 1.4, slot: 'listen' });
    prop('crt', 'listen', ['w', N.z0 + 7], 0, 1.8, [1.8, 1], { h: 1.6 });
    panel('listen', 'listen', 'e', N.z0 + 6.4, { y: 2.6, w: 3.4, h: 2 });
    const desk = listenDesk(N);
    solids.push({ room: 'listen', box: { x0: desk.x - 0.48, x1: desk.x + 0.48, z0: desk.z - 1, z1: desk.z + 1, y0: 0, y1: 0.8 } });
    // (the bank of round scopes on the west wall, its middle 3.6 m along it: the scene’s, the station’s own model)
    solids.push({ room: 'listen', box: { x0: N.x0, x1: N.x0 + 0.7, z0: N.z0 + 1.9, z1: N.z0 + 5.3, y0: 0, y1: 3.1 } });

    // ── the observation deck: glass north and east, a seat before each, the telescope (the scene’s) ──
    const D = B.deck;
    prop('sofa', 'deck', [(D.x0 + D.x1) / 2 - 1.2, D.z0 + 4.4], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
    solids.push({ room: 'deck', box: { x0: D.x1 - 4.1, x1: D.x1 - 2.7, z0: D.z0 + 2.7, z1: D.z0 + 4.1, y0: 0, y1: 2 } });
    panel('view', 'deck', 'w', D.z0 + 6, { y: 2.6, w: 3.4, h: 2 });
  },
  // ── the night watch: blue under a low roof light, each console’s glow, a lamp where someone works, a
  // spot a booth, and the sun in through the east glass (the dish’s beacon, which moves, is the scene’s) ──
  lights({ B, H, things, glow }) {
    const rows = [];
    const mid = (H.z0 + H.z1) / 2;
    // (the sun through the hall’s glass, two shafts across the consoles; and through the deck’s)
    for (const dz of [-4.5, 4.5]) rows.push({ kind: 'spot', room: 'hall', at: [H.x1 - 1.2, 3.7, mid + dz], to: [H.x1 - 12, 0, mid + dz * 0.8], colour: SUN, strength: 420, reach: 20, angle: 0.5, soft: 0.85, cone: 1, fitting: false });
    const D = B.deck;
    rows.push({ kind: 'spot', room: 'deck', at: [D.x1 - 1.2, 3.6, (D.z0 + D.z1) / 2], to: [D.x0 + 3.5, 0, (D.z0 + D.z1) / 2 + 1], colour: SUN, strength: 300, reach: 16, angle: 0.5, soft: 0.85, cone: 1, fitting: false });
    // (a console lights whoever stands at it)
    for (const c of things.props.filter((p) => p.piece === 'console')) rows.push({ kind: 'point', room: c.room, at: [c.x + Math.sin(c.yaw) * 0.5, 1.55, c.z + Math.cos(c.yaw) * 0.5], colour: SCREEN_GLOW, strength: 7, reach: 5, glow: 0.01, pool: 0.5 });
    // (the array’s model under its own spot, the aisle’s edges in the station’s colour)
    rows.push({ kind: 'spot', room: 'hall', at: [-7.4, H.h - 0.6, mid], to: [-10, 1.6, mid], colour: '#dfe8ff', strength: 300, reach: 14, angle: 0.36, cone: 0.8 });
    for (const k of [-1, 1]) rows.push({ kind: 'strip', room: 'hall', from: [k * 2.6, H.z0 + 0.7], to: [k * 2.6, H.z1 - 0.7], colour: glow, strength: 3, reach: 6, w: 0.08, spill: 1 });
    // (the dish’s beacon, in through the glass as its beam comes round: a narrow spot along the beam, onto the
    // floor where the scene lays its band; the scene draws the beam, so the row draws nothing)
    const beam = beaconAt(0, H);
    rows.push({ kind: 'spot', room: 'hall', at: beam.at, to: beam.to, colour: glow, strength: 650, reach: 22, angle: 0.09, soft: 0.5, fitting: false, cone: 0, pool: 0, path: (t) => beaconAt(t, H) });
    // (a warm spot a booth, from a track down the row’s middle)
    const R = B.row;
    for (const b of boothsOf(R)) rows.push({ kind: 'spot', room: 'row', at: [(R.x0 + R.x1) / 2 + Math.sin(b.yaw) * -1.2, R.h - 0.5, b.z], to: [b.x, 1.2, b.z], colour: '#ffe2bd', strength: 170, reach: 11, angle: 0.4, soft: 0.7, cone: 0.7 });
    // (the post room’s working lamps: over the bench, over the pigeonholes, at each tube)
    const P = B.post;
    for (const x of [P.x0 + 7.6, P.x1 - 6]) rows.push({ kind: 'spot', room: 'post', at: [x, P.h - 0.5, P.z1 - 3.2], to: [x, 1, P.z1 - 1.3], colour: '#ffdcae', strength: 150, reach: 9, angle: 0.5, cone: 0.7 });
    for (const t of tubesOf(P)) rows.push({ kind: 'point', room: 'post', at: [t.x, 2.75, t.z + 0.5], colour: '#ffd9b0', strength: 5, reach: 4.5, glow: 0.05 });
    // (a low lamp over the lounge’s table; the listening post lit by its scopes)
    const G = B.lounge;
    rows.push({ kind: 'point', room: 'lounge', at: [G.x0 + 4.4, 3.1, (G.z0 + G.z1) / 2 - 0.2], colour: '#ffcf99', strength: 16, reach: 8, glow: 0.14 });
    const N = B.listen;
    rows.push({ kind: 'point', room: 'listen', at: [(N.x0 + N.x1) / 2, 2.8, N.z0 + 2.4], colour: '#9fd0ff', strength: 12, reach: 8, glow: 0.01, pool: 0.6 });
    // (and the lamp on its desk, warm on the radio)
    const desk = listenDesk(N);
    rows.push({ kind: 'point', room: 'listen', at: [desk.x - 0.05, 1.45, desk.z + 0.6], colour: '#ffcc8a', strength: 4, reach: 4, glow: 0.05, pool: 0.8 });
    return rows;
  },
  grade: Object.freeze({
    base: Object.freeze({ key: 1.05, keyColour: '#b9caff', fill: 0.5, ambient: 0.24, ambientColour: '#56689a', haze: 0.5, hazeColour: '#a9c0ff', strips: 0.22, reflections: 0.4 }),
    rooms: Object.freeze({
      hall: Object.freeze({ key: 0.7, haze: 0.65 }),
      row: Object.freeze({ key: 1.05, keyColour: '#c9d2ff', haze: 0.55 }),
      post: Object.freeze({ key: 0.85, keyColour: '#ffe8cc', ambientColour: '#7a7384', haze: 0.4 }),
      lounge: Object.freeze({ key: 0.5, keyColour: '#ffe0bd', ambientColour: '#75697a', strips: 0.1 }),
      listen: Object.freeze({ key: 0.24, fill: 0.22, ambient: 0.1, strips: 0.03, reflections: 0.15, haze: 0.3 }),
      deck: Object.freeze({ key: 0.3, fill: 0.25, ambient: 0.1, strips: 0.06, reflections: 0.25, haze: 0.7, hazeColour: '#ffe2b8' }),
    }),
    reflect: Object.freeze({ walls: '#080b13', deck: '#06080e', strips: '#cfe0ff' }),
  }),
  // ── who is in it (places/homeCast.js says the shape): an envoy at every booth on embassy row, each with
  // their world’s coordinates; a protocol aide in the lobby, couriers on their rounds, the post room’s
  // hands and droids, an officer at the consoles ──
  cast({ B }) {
    const envoys = boothsOf(B.row).map((b) => {
      const u = byId(b.id);
      const world = u?.world ?? u?.label ?? b.id;
      const who = ENVOYS[b.id];
      const own = FOLK[who]?.world === FOLK_WORLD[b.id];
      const [x, z, yaw] = envoyAt(b, B.row);
      return {
        who,
        room: 'row',
        at: [x, z],
        yaw,
        ...(own ? {} : { name: `${FOLK[who]?.name ?? 'An envoy'}, for ${world}` }),
        line: [`${world} sends its regards. Our coordinates from the home sun: ${coordsOf(b.id).text}.`, `Every booth on this row is a world on the map, in the map’s order. Ours is the ${u?.label ?? world} one.`],
        world: b.id,
      };
    });
    // (a light envoy, then a heavy one, and so on: the low tier keeps the first of each pair)
    const light = envoys.filter((e) => LOW_ENVOYS.includes(e.world));
    const heavy = envoys.filter((e) => !LOW_ENVOYS.includes(e.world));
    const rows = light.flatMap((e, i) => [e, heavy[i]].filter(Boolean)).map((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'world')));
    return [
      ...rows,
      { who: 'lobot', room: 'lobby', core: true, name: 'A protocol aide', line: ['Protocol: the envoys are on embassy row, through the control room and west.', 'The post room is east of here. Word goes out by tube.'] },
      { who: 'ackbar', room: 'hall', does: 'work', line: ['The dish hears every world at once. The listening post sorts them out.', 'The quickest way to say hello is the middle console: email.'] },
      { who: 'astromech', room: 'hall' },
      { who: 'finn', room: 'post', does: 'work', core: true, line: 'Pick a tube and send your word. It goes the moment you do.' },
      { who: 'gonk', room: 'post' },
      { who: 'rae', does: 'walk', to: ['post', 'hall', 'row', 'hall'], core: true, line: 'Couriers carry what the tubes cannot. Not much, these days.' },
      { who: 'barbara', does: 'walk', to: ['lobby', 'hall', 'lounge', 'hall'], line: 'Every envoy on embassy row knows where their world is. Ask them.' },
      { who: 'twilek', room: 'lounge', does: 'sit', line: 'The envoys rest here between audiences.' },
    ];
  },
  // ── its things to do (places/homeDo.js): tune the dish at the listening post, send word from the post
  // room, take the envoys’ coordinates ──
  todo({ B, usable }) {
    const N = B.listen;
    // (you stand before the wall of scopes, west of the console, and the dial is in a sheet)
    usable('dish', 'listen', [N.x0 + 3.2, N.z0 + 2.6], [N.x0 + 3.2, N.z0 + 0.9], { verb: 'Tune', sign: 'The dish', sheet: 'dish' });
    // (a tube a channel: E at its head opens the sheet on it, where the word is sent)
    for (const t of tubesOf(B.post)) usable(`tube-${t.slot}`, 'post', [t.x, t.z + 1.7], [t.x, t.z], { verb: 'Send', sign: CHANNEL_NAMES[t.slot], sheet: 'send' });
    return [
      { id: 'tune', name: 'Tune the dish to three worlds', where: 'The listening post', blurb: 'Find each world’s signal on the dial', by: 'use', of: WORLDS.map((w) => `tune-${w.id}`), need: 3, via: 'dish', prize: 2 },
      { id: 'send', name: 'Send word', where: 'The post room', blurb: 'Pick a channel at its tube: it leaves as a probe', by: 'use', of: TUBES.map((c) => `send-${c}`), need: 1, via: 'tube-email' },
      { id: 'coords', name: 'Take five envoys’ coordinates', where: 'Embassy row', blurb: 'Talk to the envoys at their booths', by: 'talk', of: WORLDS.map((w) => ENVOYS[w.id]), need: 5 },
      { id: 'hello', name: 'Find the quickest way to say hello', where: 'The control room', blurb: 'The middle console, facing the dish', by: 'read', of: ['console'] },
    ];
  },
});
