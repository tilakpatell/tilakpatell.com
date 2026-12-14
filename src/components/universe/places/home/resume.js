// Résumé’s inside: the archive, a library two decks tall. On the spine, the
// reading room: a nave 8 m wide straight from the lobby’s door to the
// screen’s, book walls either side with a gallery on top of them (the upper
// deck, DECK up, by the two stairs that flank the way in), the celestial
// globe and the archivist’s desk either side of the nave, reading tables,
// and the résumé’s four sections in standing frames along it. Off the
// gallery, three wings on the upper deck: the stacks to the west (two
// islands of shelves either side of an avenue), the round vault beyond them
// (the résumé under glass, the catalogue’s cabinets round its wall) and the
// print room to the east (the press, its table, the lectern with the page
// on it). A floor is solid down to the ground in the rooms library, so what
// is under a gallery is the book wall that carries it. Its words are
// homeWords.js’s, by slot; what moves (the ladders, the carts, the books)
// is resumeScene.js’s, which reads ARCHIVE and archiveOf from here. Pure:
// the shape is index.js’s, the tools are homePlan.js’s.
//
//   ARCHIVE: the plan’s numbers, metres (DECK the upper deck’s height, the galleries’ depths, the stairs)
//   CASE: the pieces’ sizes as their models came (scripts/meshy-home-resume.mjs), metres
//   archiveOf(at) → { blocks, stairs, rails, runs, racks, ladders, carts, tables, chandeliers }   (at.stacks: the stacks’ box, for its rows)   what the plan and the
//     scene both stand on, from the spine’s boxes (`at`, homePlan.js’s):
//     blocks: [{ x0, x1, z0, z1 }] the galleries (each a block from the ground to DECK)
//     stairs: [{ side, treads: [{ x0, x1, z0, z1, y }], landing }]   side −1 west, 1 east
//     rails:  [{ x0, z0, x1, z1, y }] the balustrades, along the galleries’ open edges
//     runs:   [{ room, x0, z0, x1, z1, y, yaw }] where bookcases stand in a row, their backs on the line
//     racks:  [{ room, x, y, z, yaw }] the scroll racks at the nave’s corners
//     ladders: [{ x, z0, z1, yaw }] a ladder’s rail: it rolls along z between z0 and z1, leant on a book wall
//     carts:  [{ loop: [[x, z], [x, z]] }] a cart’s way up the stacks’ avenue and back
//     tables: [{ x, z }] the reading tables; chandeliers: [{ x, y, z }]
//   bookcasesOf(runs) → [{ room, x, y, z, yaw }] a bookcase a CASE.bookcase.w of each run, centred on it
//   SECTIONS: the résumé’s four, as its frames are slotted; ASKS: what the archivist is asked, in turn: { q, a, to }
//     (q the question, a the answer, to the read spot it leads you to)
//   sealsOf(B, H, desk) → [{ id, section, room, x, y, z, stand: [x, z] }]   (desk: the stacks’ desk, as placed)   the four seals, a deck up, each on something
//     left there (a gallery’s armchair, the stacks’ desk, the print room’s cart), and where you stand to take it
//   trailOf(way, step) → [{ x, z, room }]   the archivist’s marks along a way (the rooms library’s route): one a
//     step from its start, the last at its end, each in the room of the nearer end of its leg

export const ARCHIVE = Object.freeze({ DECK: 4.4, STRIP: 5, RETURN: 4, NAVE: 4, RISERS: 12, TREAD: 0.6, STAIR: 1.6, FOOT: 5, UP: 6.6 });
// (w across its front, d front to back, h its height)
export const CASE = Object.freeze({
  bookcase: Object.freeze({ w: 4.3, d: 0.9, h: 4.3 }),
  scrollrack: Object.freeze({ w: 2.9, d: 0.8, h: 3.2 }),
  stand: Object.freeze({ w: 1.8, d: 1, h: 2.9 }),
});

const { DECK, STRIP, RETURN, NAVE, RISERS, TREAD, STAIR, FOOT, UP } = ARCHIVE;

export function archiveOf(at) {
  const H = at.hall;
  const inner = H.x1 - STRIP; // the side galleries’ open edge, either side of x = 0
  const zn = H.z0 + RETURN; // the north returns’ open edge
  const zs = H.z1 - RETURN; // the south returns’
  const blocks = [];
  const stairs = [];
  const rails = [];
  const runs = [];
  const ladders = [];
  const racks = [];
  for (const s of [-1, 1]) {
    const span = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    const [sx0, sx1] = span(inner, H.x1);
    blocks.push({ x0: sx0, x1: sx1, z0: H.z0, z1: H.z1 });
    const [rx0, rx1] = span(NAVE, inner);
    blocks.push({ x0: rx0, x1: rx1, z0: H.z0, z1: zn }, { x0: rx0, x1: rx1, z0: zs, z1: H.z1 });
    // the stair: along the south return’s face, its foot by the nave, rising outward to a landing at the side gallery
    const treads = [];
    for (let k = 1; k < RISERS; k++) {
      const [x0, x1] = span(FOOT + TREAD * (k - 1), FOOT + TREAD * k);
      treads.push({ x0, x1, z0: zs - STAIR, z1: zs, y: (DECK * k) / RISERS });
    }
    const top = FOOT + TREAD * (RISERS - 1);
    const [lx0, lx1] = span(top, inner);
    stairs.push({ side: s, treads, landing: { x0: lx0, x1: lx1, z0: zs - STAIR, z1: zs, y: DECK } });
    // the balustrades: the side gallery’s edge down to the landing, the returns’ edges, the nave’s four corners
    rails.push({ x0: s * inner, z0: zn, x1: s * inner, z1: zs - STAIR, y: DECK });
    rails.push({ x0: s * NAVE, z0: zn, x1: s * inner, z1: zn, y: DECK }, { x0: s * NAVE, z0: H.z0, x1: s * NAVE, z1: zn, y: DECK });
    rails.push({ x0: s * NAVE, z0: zs, x1: s * top, z1: zs, y: DECK }, { x0: s * NAVE, z0: zs, x1: s * NAVE, z1: H.z1, y: DECK });
    rails.push({ x0: s * top, z0: zs - STAIR, x1: s * inner, z1: zs - STAIR, y: DECK });
    // the book walls under the galleries, facing the room
    const faceIn = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    runs.push({ room: 'hall', x0: s * inner, z0: zn + CASE.bookcase.d, x1: s * inner, z1: zs - STAIR, y: 0, yaw: faceIn });
    runs.push({ room: 'hall', x0: s * NAVE, z0: zn, x1: s * inner, z1: zn, y: 0, yaw: 0 });
    // (the nave’s four corners, where the returns end: a scroll rack each, facing the way through)
    for (const z of [(H.z0 + zn) / 2, (zs + H.z1) / 2]) racks.push({ room: 'hall', x: s * (NAVE - CASE.scrollrack.d / 2), y: 0, z, yaw: -faceIn });
    ladders.push({ x: s * (inner - CASE.bookcase.d), z0: zn + 1.8, z1: zs - STAIR - 0.9, yaw: faceIn });
  }
  // the stacks: rows of shelves back to back, from the avenue down its middle to the side walls, north and south of
  // the cross aisle the hall’s door opens on; a cart goes up the avenue and back down it, one each side
  const S = at.stacks;
  const carts = [];
  if (S) {
    const mid = (S.x0 + S.x1) / 2;
    const cross = (H.z0 + H.z1) / 2;
    for (const s of [-1, 1]) {
      for (const z of [cross - 7.2, cross - 3.6, cross + 3.6, cross + 7.2])
        for (const yaw of [0, Math.PI]) runs.push({ room: 'stacks', x0: mid + s * 2.2, z0: z, x1: mid + s * (2.2 + 2 * CASE.bookcase.w), z1: z, y: DECK, yaw });
      carts.push({ loop: [[mid + s * 1.15, S.z0 + 3.2], [mid + s * 1.15, S.z1 - 3.4]] });
    }
  }
  const tables = [-1, 1].flatMap((s) => [{ x: s * 8.4, z: zn + 1.9 }, { x: s * 8.4, z: zs - STAIR - 1.6 }]);
  const chandeliers = [{ x: 0, y: 7.1, z: zn + 2 }, { x: 0, y: 7.1, z: zs - 2 }];
  return { blocks, stairs, rails, runs, racks, ladders, carts, tables, chandeliers };
}

// a bookcase a width of each run, side by side, centred on it (back to back runs stand off their line by half a depth)
export function bookcasesOf(runs, size = CASE.bookcase) {
  const out = [];
  for (const r of runs) {
    const l = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const n = Math.floor((l + 1e-6) / size.w);
    const [ux, uz] = [(r.x1 - r.x0) / (l || 1), (r.z1 - r.z0) / (l || 1)];
    const [fx, fz] = [Math.sin(r.yaw), Math.cos(r.yaw)];
    for (let i = 0; i < n; i++) {
      const t = l / 2 + (i - (n - 1) / 2) * size.w;
      out.push({ room: r.room, x: r.x0 + ux * t + fx * (size.d / 2), y: r.y, z: r.z0 + uz * t + fz * (size.d / 2), yaw: r.yaw });
    }
  }
  return out;
}

export const SECTIONS = Object.freeze(['roles', 'work', 'school', 'skills']);
// the vault’s door opens to this flag, set once the four seals are in (resumeWay.js’s flags, dockScene.js’s doors)
export const VAULT_FLAG = 'seals';
// the case in the vault: its height, and the share of it up to where its glass begins (the model’s own glass is
// solid, so the scene cuts it there and puts real glass on it)
export const RELIQUARY = Object.freeze({ h: 2.3, glass: 0.555 });
// (each section’s name as its frame has it)
export const SEALED = Object.freeze({ roles: 'Experience', work: 'Projects', school: 'Education', skills: 'Skills' });
export const ASKS = Object.freeze([
  Object.freeze({ q: 'Where has he worked?', a: 'The Experience frame, by the nave. Follow the lamps.', to: 'hall-roles' }),
  Object.freeze({ q: 'What has he built?', a: 'The Projects frame, across the nave. Follow the lamps.', to: 'hall-work' }),
  Object.freeze({ q: 'Where did he study?', a: 'The Education frame, nearer the screen. Follow the lamps.', to: 'hall-school' }),
  Object.freeze({ q: 'What does he work in?', a: 'The Skills frame, by the stairs. Follow the lamps.', to: 'hall-skills' }),
  Object.freeze({ q: 'Is there a copy of the whole of it?', a: 'Under glass, in the vault, up the stairs and through the stacks. Its door opens to the four seals. Follow the lamps.', to: 'vault-vault' }),
  Object.freeze({ q: 'Can I take one away?', a: 'The press prints one: up the stairs, through the east gallery. Follow the lamps.', to: 'print-press' }),
]);

export function sealsOf(B, H, desk) {
  const P = B.print;
  const stack = { x: desk.x, z: desk.z };
  const cart = { x: (P.x0 + P.x1) / 2 + 0.9, z: (P.z0 + P.z1) / 2 + 2.7, yaw: 0.5 };
  const chair = (s) => ({ x: s * (H.x1 - 1.7), z: H.z1 - 1.5, yaw: Math.PI + s * 0.8 });
  const before = (o, d) => [o.x + Math.sin(o.yaw) * d, o.z + Math.cos(o.yaw) * d];
  const at = (section, room, o, y, stand) => Object.freeze({ id: `seal-${section}`, section, room, x: o.x, y: DECK + y, z: o.z, stand: Object.freeze(stand) });
  return [
    at('roles', 'stacks', stack, 1.05, [stack.x + 1.6, stack.z]),
    at('work', 'print', cart, 1.35, before(cart, 1.5)),
    at('school', 'hall', chair(-1), 0.62, before(chair(-1), 1.4)),
    at('skills', 'hall', chair(1), 0.62, before(chair(1), 1.4)),
  ];
}

export function trailOf(way, step = 1.1) {
  if (!Array.isArray(way) || way.length < 2) return [];
  const out = [];
  let next = step;
  let done = 0;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    while (l > 0 && next <= done + l + 1e-9) {
      const t = (next - done) / l;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, room: t > 0.5 ? b.room : a.room });
      next += step;
    }
    done += l;
  }
  return out;
}

const HALL = Object.freeze({ w: 36, d: 20, h: 11 });
// the reading room’s floors in the rooms library’s shape (about the room’s middle): the ground, the galleries, the
// stairs up to them
function decksOf({ w, d }) {
  const H = { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
  const rel = (b, y) => Object.freeze({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0, y });
  const a = archiveOf({ hall: H });
  return Object.freeze([rel(H, 0), ...a.blocks.map((b) => rel(b, DECK)), ...a.stairs.flatMap((s) => [...s.treads.map((t) => rel(t, t.y)), rel(s.landing, DECK)])]);
}

const boxAt = (x, z, w, d, yaw) => (Math.abs(Math.sin(yaw)) > 0.5 ? { x0: x - d / 2, x1: x + d / 2, z0: z - w / 2, z1: z + w / 2 } : { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });

export default Object.freeze({
  id: 'resume',
  hall: Object.freeze({ kind: 'archive', ...HALL, floors: decksOf(HALL) }),
  kinds: Object.freeze(['stacks', 'vault', 'print']),
  wings({ room, door, at }) {
    const H = at.hall;
    const cross = (H.z0 + H.z1) / 2;
    room('stacks', 'stacks', 'The stacks', H.x0 - 22, H.z0, 22, H.z1 - H.z0, UP, { y: DECK });
    door('hall-stacks', 'hall', 'stacks', H.x0, cross, { axis: 'z', w: 3 });
    room('vault', 'vault', 'The vault', H.x0 - 17, H.z0 - 12, 12, 12, UP, { y: DECK, round: true });
    door('stacks-vault', 'stacks', 'vault', H.x0 - 11, H.z0, { w: 2.4, lock: `flag:${VAULT_FLAG}` });
    room('print', 'print', 'The print room', H.x1, cross - 6, 14, 12, UP, { y: DECK });
    door('hall-print', 'hall', 'print', H.x1, cross, { axis: 'z', w: 3 });
  },
  things({ H, B, panels, props, solids, spots, propOut }) {
    const at = { hall: H, stacks: B.stacks, print: B.print, vault: B.vault };
    const a = archiveOf(at);
    const READ = 1.9;
    // a model stood anywhere, on either deck: its box to the walker, and where it is read from if it has words
    const put = (piece, rid, x, z, yaw, [w, d], { y = 0, h = 2.2, slot = null, solid = true, reach = READ, out = 1.1, shown = true } = {}) => {
      if (shown) props.push({ piece: `resume/${piece}`, room: rid, x, y, z, yaw, size: h });
      if (solid) solids.push({ room: rid, box: { ...boxAt(x, z, w, d, yaw), y0: y, y1: y + h } });
      const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
      if (slot) spots.push({ id: `${rid}-${slot}`, kind: 'read', room: rid, x: x + fx * (d / 2 + out), z: z + fz * (d / 2 + out), px: x, pz: z, reach, slot });
    };
    // ── the balustrades and the stairs’ open sides, to the walker ──
    const T = 0.12;
    for (const r of a.rails) solids.push({ room: 'hall', box: { x0: Math.min(r.x0, r.x1) - T / 2, x1: Math.max(r.x0, r.x1) + T / 2, z0: Math.min(r.z0, r.z1) - T / 2, z1: Math.max(r.z0, r.z1) + T / 2, y0: r.y, y1: r.y + 1.1 } });
    for (const s of a.stairs) for (const t of s.treads) solids.push({ room: 'hall', box: { x0: t.x0, x1: t.x1, z0: t.z0 - T, z1: t.z0, y0: t.y, y1: t.y + 1.1 } });

    // ── the book walls: under the galleries, round the upper deck’s walls, and the stacks’ islands ──
    const o = propOut(H);
    const cross = (H.z0 + H.z1) / 2;
    const upper = [];
    for (const s of [-1, 1]) {
      const faceIn = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      // (the side walls, either side of the wing’s door; the north and south walls, over the returns)
      upper.push({ room: 'hall', x0: s * (H.x1 - o), z0: H.z0 + 2.4, x1: s * (H.x1 - o), z1: cross - 2.4, y: DECK, yaw: faceIn });
      upper.push({ room: 'hall', x0: s * (H.x1 - o), z0: cross + 2.4, x1: s * (H.x1 - o), z1: H.z1 - 2.4, y: DECK, yaw: faceIn });
      upper.push({ room: 'hall', x0: s * (NAVE + 0.4), z0: H.z0 + o, x1: s * (H.x1 - 2.6), z1: H.z0 + o, y: DECK, yaw: 0 });
      upper.push({ room: 'hall', x0: s * (NAVE + 0.4), z0: H.z1 - o, x1: s * (H.x1 - 2.6), z1: H.z1 - o, y: DECK, yaw: Math.PI });
    }
    const S = B.stacks;
    const so = propOut(S);
    for (const c of bookcasesOf([...a.runs, ...upper])) put('bookcase', c.room, c.x, c.z, c.yaw, [CASE.bookcase.w, CASE.bookcase.d], { y: c.y, h: CASE.bookcase.h });
    for (const r of a.racks) put('scrollrack', r.room, r.x, r.z, r.yaw, [CASE.scrollrack.w, CASE.scrollrack.d], { y: r.y, h: CASE.scrollrack.h });
    // (the ladders’ way along a book wall, kept clear of who walks: the ladder rolls in it)
    for (const l of a.ladders) solids.push({ room: 'hall', box: { x0: Math.min(l.x, l.x + Math.sin(l.yaw) * 1.1), x1: Math.max(l.x, l.x + Math.sin(l.yaw) * 1.1), z0: l.z0 - 0.6, z1: l.z1 + 0.6, y0: 0, y1: 2 } });

    // ── the reading room’s floor: the globe and the archivist’s desk either side of the nave, the tables, the chairs ──
    put('globe', 'hall', -8.4, cross - 0.5, Math.PI / 2, [2.3, 2.3], { h: 3, slot: 'globe', out: 1 });
    put('enquiry', 'hall', 8.4, cross - 0.5, -Math.PI / 2, [3.6, 3.6], { h: 1.2 });
    // (its card read from its north-west corner: straight across it is the archivist, asked from there, todo’s)
    spots.push({ id: 'hall-enquiry', kind: 'read', room: 'hall', x: 5.6, z: cross - 2.1, px: 7, pz: cross - 1.9, reach: READ, slot: 'enquiry' });
    for (const t of a.tables) put('desk', 'hall', t.x, t.z, t.z < cross ? 0 : Math.PI, [3.4, 1.5], { h: 1 });
    for (const s of [-1, 1]) put('armchair', 'hall', s * 5.4, H.z0 + RETURN + 1.6, s * -0.5, [1.6, 1.1], { h: 1.2 });
    // the résumé’s four sections, in standing frames along the nave, each facing it (the oldest way round: as the page reads)
    const frame = (slot, s, z) => {
      const yaw = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      const x = s * 3.3;
      put('stand', 'hall', x, z, yaw, [CASE.stand.w, CASE.stand.d], { h: CASE.stand.h });
      panels.push({ id: `hall-${slot}`, style: 'paper', room: 'hall', x: x - s * 0.12, y: 1.5, z, yaw, w: 1.12, h: 1.72, slot });
      spots.push({ id: `hall-${slot}`, kind: 'read', room: 'hall', x: x - s * 2, z, px: x, pz: z, reach: READ, slot });
    };
    frame('roles', -1, cross + 3.2);
    frame('work', 1, cross + 3.2);
    frame('school', -1, cross - 3.2);
    frame('skills', 1, cross - 3.2);

    // ── the upper deck: chairs on the galleries, the scroll racks at their ends ──
    for (const s of [-1, 1]) {
      put('armchair', 'hall', s * (H.x1 - 1.7), H.z1 - 1.5, Math.PI + s * 0.8, [1.6, 1.6], { y: DECK, h: 1.2 });
      put('scrollrack', 'hall', s * (H.x1 - o - 0.9), H.z0 + o + 0.9, s < 0 ? Math.PI / 4 : -Math.PI / 4, [2.2, 2.2], { y: DECK, h: CASE.scrollrack.h });
    }

    // ── the stacks: scroll racks on its end walls, a table at the cross aisle’s far end, the vault’s door stood open ──
    const mid = (S.x0 + S.x1) / 2;
    put('scrollrack', 'stacks', mid - 3.4, S.z0 + so + CASE.scrollrack.d / 2, 0, [CASE.scrollrack.w, CASE.scrollrack.d], { y: DECK, h: CASE.scrollrack.h });
    for (const s of [-1, 1]) put('scrollrack', 'stacks', mid + s * 4.6, S.z1 - so - CASE.scrollrack.d / 2, Math.PI, [CASE.scrollrack.w, CASE.scrollrack.d], { y: DECK, h: CASE.scrollrack.h });
    put('desk', 'stacks', S.x0 + so + 1.1, (S.z0 + S.z1) / 2, Math.PI / 2, [3.4, 1.5], { y: DECK, h: 1 });
    put('vaultdoor', 'stacks', mid + 3.7, S.z0 + so + 0.95, -Math.PI / 2, [1.8, 4], { y: DECK, h: 3.6 });

    // ── the vault: the résumé under glass in its middle, the catalogue’s cabinets round its wall ──
    const V = B.vault;
    const [vx, vz] = [(V.x0 + V.x1) / 2, (V.z0 + V.z1) / 2];
    put('reliquary', 'vault', vx, vz, 0, [1.5, 1.5], { y: DECK, h: RELIQUARY.h, slot: 'vault', out: 1, shown: false }); // (resumeScene.js draws it, glass and all)
    const ring = (V.x1 - V.x0) / 2 - 1.6;
    [-2.2, -1.1, 1.1, 2.2].forEach((ang, i) => {
      const [x, z] = [vx + Math.sin(ang) * ring, vz - Math.cos(ang) * ring];
      props.push({ piece: 'cabinet', room: 'vault', x, y: DECK, z, yaw: -ang, size: 2.2 });
      solids.push({ room: 'vault', box: { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1, y0: DECK, y1: DECK + 2.2 } });
      if (i === 1) spots.push({ id: 'vault-catalogue', kind: 'read', room: 'vault', x: x - Math.sin(ang) * 1.5, z: z + Math.cos(ang) * 1.5, px: x, pz: z, reach: READ, slot: 'catalogue' });
    });

    // ── the print room: the press, its tables of fresh pages, a cart of them, the lectern with the page on it ──
    const P = B.print;
    const po = propOut(P);
    const [px, pz] = [(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2];
    put('press', 'print', px + 1.5, pz, -Math.PI / 2, [2.4, 2.2], { y: DECK, h: 2.7, slot: 'press', out: 1.1 });
    put('printtable', 'print', px, P.z0 + po + 0.7, 0, [2.8, 1.3], { y: DECK, h: 1.9 });
    put('stand', 'print', P.x1 - po - 0.4, P.z1 - 2.6, -Math.PI / 2, [CASE.stand.w, CASE.stand.d], { y: DECK, h: CASE.stand.h });
    put('printtable', 'print', px + 2.6, P.z1 - po - 0.7, Math.PI, [2.8, 1.3], { y: DECK, h: 1.9 });
    put('scrollrack', 'print', P.x1 - po - CASE.scrollrack.d / 2, P.z0 + 3.4, -Math.PI / 2, [CASE.scrollrack.w, CASE.scrollrack.d], { y: DECK, h: CASE.scrollrack.h });
    put('cart', 'print', px + 0.9, pz + 2.7, 0.5, [1.7, 0.9], { y: DECK, h: 1.3 });
    put('armchair', 'print', P.x0 + po + 1.3, P.z0 + po + 1.2, 0.75, [1.6, 1.6], { y: DECK, h: 1.2 });
    // (the lectern is the home pieces’: the page on it, and its PDF)
    props.push({ piece: 'lectern', room: 'print', x: px - 2.6, y: DECK, z: P.z1 - 3, yaw: Math.PI, size: 1.3 });
    solids.push({ room: 'print', box: { x0: px - 3, x1: px - 2.2, z0: P.z1 - 3.35, z1: P.z1 - 2.65, y0: DECK, y1: DECK + 1.3 } });
    spots.push({ id: 'print-lectern', kind: 'read', room: 'print', x: px - 2.6, z: P.z1 - 4.5, px: px - 2.6, pz: P.z1 - 3, reach: READ, slot: 'lectern' });
  },
  // ── who is in it (places/homeCast.js says the shape): scholars, elves and a wizard at the reading room’s tables, the
  // archivist behind the enquiry desk, a droid on its rounds; a deck up, an elf, a scholar, a professor and two droids.
  // Each is placed by hand: homeCast.js stands each on the floor of the deck it is put on ──
  cast({ H, B }) {
    const c = (H.z0 + H.z1) / 2;
    const [S, P, V] = [B.stacks, B.print, B.vault];
    const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
    const at = (x, z, tx, tz, row) => ({ at: [x, z], yaw: face(x, z, tx, tz), ...row });
    const { north, south } = { north: c - 4.1, south: c + 2.8 }; // (the tables’ rows: a.tables’)
    return [
      at(10.6, c - 0.5, 8.4, c - 0.5, { who: 'quill', core: true, line: ['Ask, and the archive answers. Each of the four frames in the nave is a part of the résumé.', 'The whole of it is under glass in the vault, up the stairs and through the stacks.', 'The print room is through the east gallery: the lectern there holds the page to take away.'] }),
      at(-10.6, c - 0.5, -8.4, c - 0.5, { who: 'dumbledore', core: true, line: ['A globe of the heavens, and every station on it.', 'Read the frames along the nave in order: the roles, the work, the school, the skills.'] }),
      at(-8.4, north + 1.35, -8.4, north, { who: 'hermione', line: 'I have read every shelf on this deck. The galleries are next.' }),
      at(8.4, north + 1.35, 8.4, north, { who: 'galadriel', line: 'Much that once was is kept here. Climb the stairs: the stacks run west, the vault beyond them.' }),
      at(6, south, 8.4, south, { who: 'elrond', line: 'The skills are in the last frame. Every one of them is used somewhere in the work beside it.' }),
      at(-6, south, -8.4, south, { who: 'lupin', line: 'Quiet, please. The books upstairs move when they are left alone.' }),
      { who: 'flitwick', does: 'walk', at: [-5.8, c + 1.2], to: [[5.4, c + 1.2], [-5.8, c + 1.2]], line: 'Re-shelving. Somebody always leaves them on the tables.' },
      at(-5.4, c - 3, 0, c - 3, { who: 'astromech' }),
      // a deck up: an elf on the west gallery, a scholar in the stacks’ cross aisle, a professor in the print room, the
      // archive’s droids at work in the stacks and the vault
      at(-15.5, c + 2, -13, c + 2, { who: 'legolas', line: 'From up here you can see the whole of the reading room. The frames read in order, from the door.' }),
      at(S.x0 + 17, c + 1, S.x0 + 17, c + 3.6, { who: 'harry', room: 'stacks', line: 'The stacks go on further than the room should. A seal was on the desk at the far end.' }),
      at(S.x0 + 6, c - 1.2, S.x0 + 6, c - 3.6, { who: 'mousedroid', room: 'stacks' }),
      at(P.x0 + 3.5, P.z0 + 3.5, P.x0 + 7, P.z0 + 1, { who: 'mcgonagall', room: 'print', line: 'The press prints the one page. The lectern holds the page you read on the screen.' }),
      at(V.x0 + 6, V.z1 - 3, V.x0 + 6, V.z0 + 6, { who: 'gonk', room: 'vault' }),
    ];
  },
  // ── its things to do (homeDo.js): ask the archivist at the enquiry desk and follow the lamps to the answer (the
  // scene lays them, home/resumeWay.js, and reports you there); find the four seals, one a section, each left a deck
  // up, whose sockets are on the vault’s floor; print the résumé at the press (its sheet, home/resumeSheets.jsx) ──
  todo({ H, B, usable, props }) {
    const c = (H.z0 + H.z1) / 2;
    usable('ask', 'hall', [5.6, c - 0.5], [10.6, c - 0.5], { verb: 'Ask', sign: 'The archivist' }); // (across the desk, facing him)
    const desk = props.find((p) => p.piece === 'resume/desk' && p.room === 'stacks');
    const seals = sealsOf(B, H, desk);
    for (const x of seals) usable(x.id, x.room, x.stand, [x.x, x.z], { verb: 'Take', sign: `The seal of ${SEALED[x.section]}` });
    const P = B.print;
    const [px, pz] = [(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2];
    usable('print', 'print', [px - 0.5, pz + 1.4], [px + 1.5, pz], { verb: 'Print', sign: 'The résumé', sheet: 'press' });
    return [
      { id: 'ask', name: 'Ask the archivist', where: 'The enquiry desk', blurb: 'Ask, then follow the lamps to the answer', by: 'use', of: ['archivist-led'], via: 'ask' },
      { id: 'seals', name: 'Find the four seals', where: 'A deck up', blurb: 'One a section of the résumé; their sockets are on the vault’s floor', by: 'find', of: seals.map((x) => x.id), prize: 2 },
      { id: 'print', name: 'Print the résumé', where: 'The print room', blurb: 'At the press: the PDF to take away', by: 'use', of: ['print'] },
    ];
  },
  // ── its light (homeLights.js): lamplight. A green-shaded lamp on each table and on the enquiry desk, the
  // chandeliers’ candles, shafts from the high windows down onto the floor, the frames lit from the galleries; a
  // deck up, warm lamps along the stacks’ avenue, a spot on the case in the vault, the print room’s lamps. A lamp a
  // deck up throws no pool: homeLamps.js lays every pool on the ground ──
  lights({ B, H }) {
    const rows = [];
    const c = (H.z0 + H.z1) / 2;
    const GREEN = '#c6f2a2';
    const CANDLE = '#ffb862';
    const SUN = '#ffe6bd';
    const a = archiveOf({ hall: H, stacks: B.stacks });
    for (const t of a.tables) rows.push({ kind: 'point', room: 'hall', at: [t.x, 1.45, t.z], colour: GREEN, strength: 7, reach: 4.5, glow: 0.07, pool: 0.9 });
    rows.push({ kind: 'point', room: 'hall', at: [8.4, 1.6, c - 0.5], colour: GREEN, strength: 7, reach: 4.5, glow: 0.07, pool: 0.9 });
    for (const ch of a.chandeliers) rows.push({ kind: 'point', room: 'hall', at: [ch.x, ch.y - 0.6, ch.z], colour: CANDLE, strength: 34, reach: 11, glow: 0.2, pool: 0.4 });
    // (the shafts: from the high windows over the galleries, down across the floor either side of the nave)
    for (const s of [-1, 1]) rows.push({ kind: 'spot', room: 'hall', at: [s * (H.x1 - 1.5), H.h - 1, c - s * 2], to: [s * 7, 0, c + s * 1.5], colour: SUN, strength: 650, reach: 22, angle: 0.16, soft: 0.45, cone: 1, fitting: false });
    // (the four frames, each lit from the gallery behind it)
    for (const s of [-1, 1]) for (const dz of [-3.2, 3.2]) rows.push({ kind: 'spot', room: 'hall', at: [s * 9, ARCHIVE.DECK + 2.2, c + dz], to: [s * 3.3, 1.5, c + dz], colour: SUN, strength: 260, reach: 12, angle: 0.22, soft: 0.6, cone: 0.5, pool: 0.4, shadow: false });
    // (a deck up: no pools)
    const up = ARCHIVE.DECK;
    const S = B.stacks;
    const sx = (S.x0 + S.x1) / 2;
    for (const z of [S.z0 + 4, c, S.z1 - 4]) rows.push({ kind: 'point', room: 'stacks', at: [sx, up + 3.4, z], colour: CANDLE, strength: 22, reach: 9, glow: 0.12, pool: 0 });
    const V = B.vault;
    const [vx, vz] = [(V.x0 + V.x1) / 2, (V.z0 + V.z1) / 2];
    rows.push({ kind: 'spot', room: 'vault', at: [vx, up + 5.6, vz + 0.6], to: [vx, up + 1.2, vz], colour: SUN, strength: 420, reach: 9, angle: 0.28, soft: 0.5, cone: 0.8, pool: 0 });
    rows.push({ kind: 'point', room: 'vault', at: [vx, up + 2.6, V.z0 + 2], colour: CANDLE, strength: 10, reach: 7, glow: 0.1, pool: 0 });
    const P = B.print;
    const [px, pz] = [(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2];
    rows.push({ kind: 'point', room: 'print', at: [px + 1.5, up + 3.6, pz], colour: SUN, strength: 24, reach: 9, glow: 0.12, pool: 0 });
    rows.push({ kind: 'point', room: 'print', at: [px - 2.6, up + 1.9, P.z1 - 3.4], colour: GREEN, strength: 6, reach: 4, glow: 0.07, pool: 0 });
    return rows;
  },
  grade: Object.freeze({
    base: Object.freeze({ key: 0.62, keyColour: '#ffe1b6', fill: 0.3, ambient: 0.2, ambientColour: '#8c7458', haze: 0.55, hazeColour: '#ffd9a6', strips: 0.12, reflections: 0.35 }),
    rooms: Object.freeze({
      stacks: Object.freeze({ key: 0.45, fill: 0.24, ambient: 0.16, haze: 0.45 }),
      vault: Object.freeze({ key: 0.3, fill: 0.2, ambient: 0.12, ambientColour: '#6c5a44', haze: 0.35, strips: 0.04, reflections: 0.5 }),
      print: Object.freeze({ key: 0.7, fill: 0.32, ambient: 0.22, haze: 0.5 }),
    }),
    reflect: Object.freeze({ walls: '#1a120b', deck: '#120c07', strips: '#ffd9a6' }),
  }),
});
