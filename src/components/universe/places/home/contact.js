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

import { UNIVERSES } from '../../universes';

export const WORLDS = Object.freeze(UNIVERSES.filter((u) => u.kind === 'fandom').map((u) => Object.freeze({ id: u.id, accent: u.accent })));
export const BOOTH = Object.freeze({ w: 3.2, d: 2.2, h: 2.6 });
export const TUBES = Object.freeze(['email', 'github', 'linkedin']);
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
      spots.push({ id: `post-${t.slot}`, kind: 'read', room: 'post', x: t.x, z: t.z + 1.7, px: t.x, pz: t.z, reach: 1.9, slot: t.slot });
    }
    panel('post', 'post', 'n', P.x0 + 2.9, { y: 2.6, w: 2.8, h: 1.8 });

    // ── the listening post: a console under the wall of scopes (the scene’s), a scope a world ──
    const N = B.listen;
    prop('console', 'listen', [(N.x0 + N.x1) / 2, N.z0 + 4.6], 0, 2.6, [2.6, 1.2], { free: true, h: 1.4, slot: 'listen' });
    prop('crt', 'listen', ['w', N.z0 + 7], 0, 1.8, [1.8, 1], { h: 1.6 });
    panel('listen', 'listen', 'e', N.z0 + 6.4, { y: 2.6, w: 3.4, h: 2 });

    // ── the observation deck: glass north and east, a seat before each, the telescope (the scene’s) ──
    const D = B.deck;
    prop('sofa', 'deck', [(D.x0 + D.x1) / 2 - 1.2, D.z0 + 4.4], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
    solids.push({ room: 'deck', box: { x0: D.x1 - 4.1, x1: D.x1 - 2.7, z0: D.z0 + 2.7, z1: D.z0 + 4.1, y0: 0, y1: 2 } });
    panel('view', 'deck', 'w', D.z0 + 6, { y: 2.6, w: 3.4, h: 2 });
  },
});
