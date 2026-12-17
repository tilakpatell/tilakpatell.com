// Who is in a home station (lane F1 of the home stations’ insides): the
// table of everyone who can turn up, each a model already in the repository
// by its URL (a world’s code is never imported: worlds are islands), with
// its height, its rig and its clips; the shape of a station’s `cast`; where
// each stands, sits, works or walks, seeded so a visit is the same twice;
// who is alive now and who a still copy; who you are at and facing; and a
// walker’s step along the rooms library’s ways, round whoever is in its
// way. homeFolk.js draws them. Pure.
//
// A station’s `cast` (home/<id>.js, beside its `things`): an array of rows,
// or a function of homePlan.js’s boxes ({ H, B }) that returns one. A row:
//   { who,            an id of FOLK
//     room = 'hall',  the room it is in (a walker’s first)
//     does = 'stand', 'stand' | 'sit' | 'work' | 'walk'
//     at?: [x, z],    where, in the station’s metres; left out, a place is found by the seed: a stander
//                     clear of the furniture, the doors, the way down the middle and everyone else (and, now
//                     and then, face to face with another stander, talking); a sitter on a free seat (a
//                     sofa’s, else it stands); a worker beside a panel or a prop, facing it
//     yaw?,           which way it faces (sin yaw, cos yaw), as homePlan.js’s props do
//     to?: [room | [x, z] …],   a walker’s round: the rooms or points it goes between, in order, and round
//                     again (left out: about its own room)
//     line?: string | [string …],   what E hears, one line a press, round again; a true thing about the
//                     place it stands in, in the site’s words
//     name?,          said over its line (else FOLK’s)
//     core?: true }   kept on the low tier, which draws only the core rows and every second of the rest
//
//   FOLK[id] → { world, name, url, lo?, hq?, tall (metres), rig, clips? }
//     rig: 'meshy' (Meshy’s 24-bone skeleton: alive on the shared animator, the clip library’s idles and
//       moves (homeMoves.js) and its walk unless `clips` names a file of its own: { walk }, a URL), 'own' (a skeleton of
//       its own with its clips in its file: `clips` their names there), 'still' (no skeleton that plays
//       here: a still copy only, as a droid parked or a statue)
//   WORLDS: the worlds the table draws on, by id → label
//   folkUrl(spec, tier) → the file for a quality level (its light cut on low, its high one on high and ultra)
//   LIVE[tier]: how many are alive at once (a skeleton and a mixer each); the rest are still copies
//   castOf(station, plan, things, { tier }) → [person]   everyone placed:
//     { id, who, name, spec, room, x, y, z, yaw, does, lines, mate?, seat?, stops? }
//     (y: the floor they stand on, the highest of their room’s there: a gallery, a wing a deck up; a walker keeps it)
//     (stops: a walker’s round, [{ x, z, room }]; mate: who a stander talks with; seat: sat)
//   pickLive(people, me, n, held, shows) → Set<id>   the n alive, in rooms that are drawn: whoever walks first
//     (a round is walked whether or not you stand by it), then the nearest; someone alive already stays so
//     until another is KEEP metres nearer, so two at one distance never swap each frame
//   pickSpot(read, who, me) → which of an exhibit’s spot and someone to talk to E answers, stood at both:
//     the page’s screen always, else the nearer of the two
//   talkNear(people, me) → the person you are at and facing (within TALK), nearest first, or null
//   greetStep(st, d) → { turn, wave }   someone you come up to: turned to you within TURN metres, a
//     wave the first time within WAVE (again only after you have been AWAY metres off)
//   easeYaw(yaw, want, k) → yaw turned k (0…1) of the way round the shorter side (proved: proofs/Proofs/HomeCast.lean)
//   yieldTo(d) → 0…1   how fast a walker goes with someone d metres ahead: stopped within NEAR, eased to its
//     full pace by CLEAR (proved there too: within 0…1, and never slower for more room)
//   createWalk(person, seed) → walk;  stepWalk(walk, dt, { way, bodies }) → walk
//     way(from, to) → [{ x, z, room }] | null (the rooms library’s route); bodies: [{ x, z }] everyone it
//     steps round (you, and whoever else walks or stands near). walk: { x, z, yaw, room, speed, turn, wait }

import { seeded } from '../../../lib/seeded';

const MESHY = '/games/meshy';
const CREW = '/models/galaxy/crew';
const HOGWARTS = '/models/hogwarts/cast';
const MIDDLE = '/models/middleearth/cast';
const OWN = '/models/universe/home/folk';

export const WORLDS = Object.freeze({
  c137: 'Rick and Morty',
  galaxy: 'Star Wars',
  hogwarts: 'Hogwarts',
  middleearth: 'Middle-earth',
  office: 'The Office',
  albuquerque: 'Albuquerque',
  invincible: 'Invincible',
  cybertron: 'Cybertron',
  space: 'The outposts',
  own: 'The universe’s own',
});

const row = (world, name, url, tall, more = {}) => Object.freeze({ world, name, url, tall, rig: 'meshy', ...more });
// (Rick and Morty’s: scripts/meshy-rm-local.mjs; a light cut where one was made)
const rm = (id, name, tall, lo = true) => row('c137', name, `${MESHY}/${id}.glb`, tall, lo ? { lo: `${MESHY}/${id}.lo.glb` } : {});
// (a far cut beside the ten crowd bodies, scripts/meshy-people.mjs lo --dir: a quarter of the triangles, a 512 map)
const sw = (id, name, tall, lo = false) => row('galaxy', name, `${CREW}/${id}.glb`, tall, lo ? { lo: `${CREW}/${id}.lo.glb` } : {});
const hp = (id, name, tall) => row('hogwarts', name, `${HOGWARTS}/${id}.glb`, tall, { lo: `${HOGWARTS}/${id}.lo.glb`, hq: `${HOGWARTS}/${id}.hq.glb` });
const me = (id, name, tall) => row('middleearth', name, `${MIDDLE}/${id}.glb`, tall);
// (the universe’s own aliens: scripts/meshy-home-f1.mjs, three cuts and a walk of their own; Meshy’s idle
// made with each, <id>-idle.glb, is not played: homeMoves.js says why)
const own = (id, name, tall) => row('own', name, `${OWN}/${id}.glb`, tall, { lo: `${OWN}/${id}lo.glb`, hq: `${OWN}/${id}hq.glb`, clips: Object.freeze({ walk: `${OWN}/${id}-walk.glb` }) });
const astronaut = (id, name) => row('space', name, `/kit/space/astronaut_${id}.glb`, 1.5, { rig: 'own', clips: Object.freeze({ idle: 'Idle', walk: 'Walk', wave: 'Wave' }) });

export const FOLK = Object.freeze({
  // ── Rick and Morty ──
  rick: rm('rick', 'Rick', 1.83),
  morty: rm('morty', 'Morty', 1.52),
  birdperson: rm('birdperson', 'Birdperson', 2.0),
  squanchy: rm('squanchy', 'Squanchy', 1.05),
  poopybutthole: rm('poopybutthole', 'Mr. Poopybutthole', 1.0),
  meeseeks: rm('meeseeks', 'Mr. Meeseeks', 1.75, false),
  krombopulos: rm('krombopulos', 'Krombopulos Michael', 1.95, false),
  gearhead: rm('gearhead', 'Gearhead', 1.8),
  noobnoob: rm('noobnoob', 'Noob-Noob', 1.2),
  unity: rm('unity', 'Unity', 1.75),
  // (the owner's figures in public/models/c137/rm/, rigged by Meshy from the file: scripts/meshy-rm-rig.mjs)
  'heister-a': rm('heister-a', 'A Heist-Con crook', 1.8, false),
  'gearperson-b': rm('gearperson-b', 'A Gear World clerk', 1.85, false),
  shmlo: rm('shmlo', 'Shmlonathan', 1.85, false),
  'heister-b': rm('heister-b', 'A Heist-Con cat burglar', 1.7, false),
  'gearperson-a': rm('gearperson-a', 'A Gear World smith', 1.85, false),
  'resortguest-b': rm('resortguest-b', 'A resort guest', 1.9, false),
  'resortguest-a': rm('resortguest-a', 'A resort guest', 1.75, false),
  zigerion: rm('zigerion', 'A Zigerion', 1.6, false),
  'zigerion-b': rm('zigerion-b', 'A Zigerion', 1.6, false),
  'zigerion-c': rm('zigerion-c', 'A Zigerion', 1.6, false),
  'magdalian-a': rm('magdalian-a', 'A Magdalian', 1.7, false),
  'magdalian-b': rm('magdalian-b', 'A Magdalian', 1.7, false),
  'magdalian-c': rm('magdalian-c', 'A Magdalian', 1.7, false),
  trunkperson: rm('trunkperson', 'A trunk person', 1.8, false),
  gloopnurse: rm('gloopnurse', 'A gloop nurse', 1.7, false),
  'plutonian-a': rm('plutonian-a', 'A Plutonian', 1.4, false),
  'plutonian-b': rm('plutonian-b', 'A Plutonian', 1.4, false),
  'froopy-b': rm('froopy-b', 'A Froopyland bird', 1.6, false),
  // ── Star Wars: species and people on the shared skeleton, and droids parked ──
  ackbar: sw('ackbar', 'A Mon Calamari officer', 1.8, true),
  twilek: sw('twilek', 'A Twi’lek spacer', 1.7, true),
  rodian: sw('rodian', 'A Rodian trader', 1.7, true),
  bith: sw('bith', 'A Bith musician', 1.72, true),
  aqualish: sw('aqualish', 'An Aqualish pilot', 1.8, true),
  ugnaught: sw('ugnaught', 'An Ugnaught engineer', 1.3, true),
  tusken: sw('tusken', 'A Tusken wanderer', 1.9, true),
  mustafarian: sw('mustafarian', 'A Mustafarian miner', 2.29, true),
  neimoidian: sw('neimoidian', 'A Neimoidian envoy', 1.9, true),
  lobot: sw('lobot', 'A cloud city aide', 1.75, true),
  han: sw('han', 'Han Solo', 1.8),
  leia: sw('leia', 'Leia Organa', 1.55),
  ahsoka: sw('ahsoka', 'Ahsoka Tano', 1.7),
  dindjarin: sw('dindjarin', 'The Mandalorian', 1.8),
  astromech: row('galaxy', 'An astromech', '/models/galaxy/surface/r2d2.glb', 1.09, { rig: 'still' }),
  gonk: row('galaxy', 'A power droid', '/models/galaxy/surface/gonk.glb', 1.1, { rig: 'still' }),
  mousedroid: row('galaxy', 'A mouse droid', '/models/galaxy/surface/mousedroid.glb', 0.25, { rig: 'still' }),
  // ── Hogwarts ──
  dumbledore: hp('dumbledore', 'Dumbledore', 1.85),
  mcgonagall: hp('mcgonagall', 'Professor McGonagall', 1.7),
  hagrid: hp('hagrid', 'Hagrid', 2.6),
  hermione: hp('hermione', 'Hermione', 1.6),
  harry: hp('harry', 'Harry', 1.65),
  flitwick: hp('flitwick', 'Professor Flitwick', 1.05),
  lupin: hp('lupin', 'Professor Lupin', 1.8),
  // ── Middle-earth ──
  gandalf: me('gandalf', 'Gandalf', 1.85),
  legolas: me('legolas', 'Legolas', 1.83),
  gimli: me('gimli', 'Gimli', 1.37),
  frodo: me('frodo', 'Frodo', 1.07),
  bilbo: me('bilbo', 'Bilbo', 1.07),
  galadriel: me('galadriel', 'Galadriel', 1.93),
  elrond: me('elrond', 'Elrond', 1.9),
  aragorn: me('aragorn', 'Aragorn', 1.9),
  // ── the Office and Albuquerque ──
  michael: row('office', 'Michael', '/models/office/cast/michael.glb', 1.75),
  dwight: row('office', 'Dwight', '/models/office/cast/dwight.glb', 1.88),
  jim: row('office', 'Jim', '/models/office/cast/jim.glb', 1.9),
  pam: row('office', 'Pam', '/models/office/cast/pam.glb', 1.68),
  stanley: row('office', 'Stanley', '/models/office/cast/stanley.glb', 1.8),
  saul: row('albuquerque', 'Saul', '/models/albuquerque/saul.glb', 1.75),
  mike: row('albuquerque', 'Mike', '/models/albuquerque/mike.glb', 1.78),
  jesse: row('albuquerque', 'Jesse', '/models/albuquerque/jesse.glb', 1.73, { lo: '/models/albuquerque/jesse.lo.glb' }),
  // ── Cybertron (a skeleton with no clips in its file: a still copy) ──
  soundwave: row('cybertron', 'Soundwave', '/models/cybertron/soundwave-tfp.glb', 2.95, { lo: '/models/cybertron/soundwave-tfp.lo.glb', rig: 'still' }),
  // (and the Projects station’s: one whose file stands in its rig’s T, as Bumblebee’s does, is left out)
  ratchet: row('cybertron', 'Ratchet', '/models/cybertron/ratchet.glb', 2.9, { rig: 'still', lo: '/models/cybertron/ratchet.lo.glb' }),
  // ── Invincible ──
  allen: row('invincible', 'Allen the Alien', '/models/invincible/allen.glb', 2.05, { lo: '/models/invincible/allen.lo.glb' }),
  eve: row('invincible', 'Atom Eve', '/models/invincible/eve.glb', 1.7, { lo: '/models/invincible/eve.lo.glb' }),
  cecil: row('invincible', 'Cecil', '/models/invincible/cecil.glb', 1.8, { lo: '/models/invincible/cecil.lo.glb' }),
  // ── the CC0 astronauts (Quaternius: public/kit/space/), on skeletons and clips of their own ──
  finn: astronaut('finnthefrog', 'Finn, an outpost hand'),
  rae: astronaut('raetheredpanda', 'Rae, an outpost hand'),
  barbara: astronaut('barbarathebee', 'Barbara, an outpost hand'),
  fernando: astronaut('fernandotheflamingo', 'Fernando, an outpost hand'),
  // ── the universe’s own (no world has them) ──
  lumen: own('lumen', 'A Lumen stargazer', 2.05),
  brakk: own('brakk', 'A Brakk dock hand', 1.55),
  quill: own('quill', 'A Quill archivist', 1.78),
  mossa: own('mossa', 'A Mossa gardener', 1.7),
  vex: own('vex', 'A Vex trader', 1.62),
  orrin: own('orrin', 'An Orrin, of crystal', 1.9),
  tikk: own('tikk', 'A Tikk engineer', 1.15),
  sable: own('sable', 'A Sable envoy', 1.85),
});

export const DOES = Object.freeze(['stand', 'sit', 'work', 'walk']);
export const LIVE = Object.freeze({ low: 3, mid: 5, high: 8, ultra: 10 });
export const TALK = 2.4; // metres from which E hears someone
export const TURN = 3.6; // someone turns to you within this
export const WAVE = 2.8; // and waves the first time you are this near
export const AWAY = 8; // gone this far, the next visit is greeted afresh
export const KEEP = 1.5; // someone alive stays so until another is this much nearer
export const PACE = 1.15; // a walker’s pace, metres a second
export const NEAR = 0.9; // a walker stops for someone this close ahead
export const CLEAR = 2.2; // and is back to its pace with this much room
const FACED = 0.45; // the cosine within which you face someone (homePlan.js’s homeSpotNear’s)
const WALL = 1.3; // metres a placed person keeps from a wall
const READ = 2; // and from where you stand to read an exhibit or open the page
const AISLE = 1.6; // and from the middle of the spine’s rooms: the way to the screen is kept clear
const PAD = 11; // and from the pad in the bay: your ship stands there
const DOORWAY = 2.8; // and from a door’s middle
const APART = 1.5; // and from one another
const CHAT = 1.25; // two standers talking stand this far apart
const SEATS = Object.freeze({ sofa: Object.freeze([-0.85, 0.85]) }); // a piece’s seats, metres along it from its middle
const TRIES = 60;

export const folkUrl = (spec, tier = 'high') => (tier === 'low' ? (spec.lo ?? spec.url) : tier === 'high' || tier === 'ultra' ? (spec.hq ?? spec.url) : spec.url);

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const easeYaw = (yaw, want, k) => yaw + wrap(want - yaw) * clamp01(k);
export const yieldTo = (d) => {
  const k = clamp01((d - NEAR) / (CLEAR - NEAR));
  return k * k * (3 - 2 * k);
};

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const boxOf = (r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2 });
// the floor under x, z in a room: its own height, or the highest of its floors there (the rooms library’s floors, about its middle)
const floorOf = (r, x, z) => (r.floors ?? []).reduce((y, f) => (Math.abs(x - r.x - f.x) <= f.w / 2 && Math.abs(z - r.z - f.z) <= f.d / 2 ? Math.max(y, (r.y ?? 0) + f.y) : y), r.floors?.length ? -Infinity : (r.y ?? 0));
const inBox = (b, x, z, grow = 0) => x > b.x0 - grow && x < b.x1 + grow && z > b.z0 - grow && z < b.z1 + grow;

// the rows a station says, read: unknown people and doings dropped, each row whole
export function castRows(station, plan) {
  if (!station?.cast || !plan) return [];
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(r)]));
  const said = typeof station.cast === 'function' ? station.cast({ B, H: B.hall }) : station.cast;
  const rows = [];
  for (const r of Array.isArray(said) ? said : []) {
    if (!r || !Object.hasOwn(FOLK, r.who)) continue;
    const room = r.room ?? 'hall';
    if (!B[room]) continue;
    const lines = (Array.isArray(r.line) ? r.line : r.line ? [r.line] : []).filter((l) => typeof l === 'string' && l);
    rows.push({ who: r.who, room, does: DOES.includes(r.does) ? r.does : 'stand', at: Array.isArray(r.at) && r.at.length === 2 ? [r.at[0], r.at[1]] : null, yaw: Number.isFinite(r.yaw) ? r.yaw : null, to: Array.isArray(r.to) ? r.to : null, lines, name: r.name ?? FOLK[r.who].name, core: Boolean(r.core) });
  }
  return rows;
}

// the low tier’s share: the core rows, and every second of the rest
export const thin = (rows, tier) => (tier === 'low' ? rows.filter((r, i) => r.core || i % 2 === 0) : rows);

export function castOf(station, plan, things = { props: [], panels: [], spots: [], solids: [] }, { tier = 'high' } = {}) {
  const rows = thin(castRows(station, plan), tier);
  if (!rows.length) return [];
  const rand = seeded(hash(`${plan.id}:cast`));
  const rooms = Object.fromEntries(plan.rooms.map((r) => [r.id, r]));
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(r)]));
  const pad = plan.starts?.rebel ?? null;
  const spine = new Set(['bay', 'lobby', 'hall', 'screen']);
  const placed = [];
  const taken = new Set(); // seats
  const clear = (room, x, z, { apart = APART, solid = 0.75 } = {}) => {
    const b = B[room];
    if (!b || !inBox(b, x, z, -WALL)) return false;
    if (spine.has(room) && Math.abs(x) < AISLE) return false;
    if (room === 'bay' && pad && Math.hypot(x - pad.x, z - pad.z) < PAD) return false;
    for (const s of things.solids ?? []) {
      if (s.room !== room) continue;
      if (s.box && inBox(s.box, x, z, solid)) return false;
      if (s.circle && Math.hypot(x - s.circle.x, z - s.circle.z) < s.circle.r + solid) return false;
    }
    for (const s of things.spots ?? []) if (s.room === room && Math.hypot(x - s.x, z - s.z) < READ) return false;
    for (const d of plan.doors) if ((d.a === room || d.b === room) && Math.hypot(x - d.x, z - d.z) < DOORWAY) return false;
    for (const p of placed) if (p.room === room && Math.hypot(x - p.x, z - p.z) < apart) return false;
    return true;
  };
  const somewhere = (room, o) => {
    const b = B[room];
    if (!b) return null;
    for (let i = 0; i < TRIES; i++) {
      const x = b.x0 + WALL + rand() * (b.x1 - b.x0 - 2 * WALL);
      const z = b.z0 + WALL + rand() * (b.z1 - b.z0 - 2 * WALL);
      if (clear(room, x, z, o)) return { x, z };
    }
    return null;
  };
  const toMiddle = (room, x, z) => Math.atan2(rooms[room].x - x, rooms[room].z - z);

  rows.forEach((r, i) => {
    const spec = FOLK[r.who];
    const p = { id: `${r.who}#${i}`, who: r.who, name: r.name, spec, room: r.room, x: 0, z: 0, yaw: 0, does: r.does, lines: r.lines };
    let at = r.at ? { x: r.at[0], z: r.at[1] } : null;
    let yaw = r.yaw;
    if (!at && r.does === 'sit') {
      // (a free seat in its room: on a sofa, facing as the sofa does)
      for (const prop of things.props ?? []) {
        const seats = prop.room === r.room ? SEATS[prop.piece] : null;
        const k = seats?.findIndex((s, n) => !taken.has(`${prop.x},${prop.z}:${n}`));
        if (seats && k >= 0) {
          taken.add(`${prop.x},${prop.z}:${k}`);
          at = { x: prop.x + Math.cos(prop.yaw) * seats[k] + Math.sin(prop.yaw) * 0.12, z: prop.z - Math.sin(prop.yaw) * seats[k] + Math.cos(prop.yaw) * 0.12 };
          yaw ??= prop.yaw;
          p.seat = true;
          break;
        }
      }
      if (!at) p.does = 'stand';
    }
    if (!at && r.does === 'work') {
      // (beside something on a wall, facing it: never on the spot you read it from)
      const walls = (things.panels ?? []).filter((q) => q.room === r.room && ['plaque', 'paper', 'crt', 'portrait'].includes(q.style));
      for (let n = 0; n < walls.length && !at; n++) {
        const q = walls[Math.floor(rand() * walls.length)];
        const side = rand() < 0.5 ? -1 : 1;
        const out = 1.15;
        const along = side * (q.w / 2 + 0.75);
        const x = q.x + Math.sin(q.yaw) * out + Math.cos(q.yaw) * along;
        const z = q.z + Math.cos(q.yaw) * out - Math.sin(q.yaw) * along;
        if (clear(r.room, x, z, { solid: 0.5 }) || (inBox(B[r.room], x, z, -0.9) && !placed.some((o) => Math.hypot(o.x - x, o.z - z) < APART) && !(things.spots ?? []).some((s) => Math.hypot(s.x - x, s.z - z) < 1.1))) {
          at = { x, z };
          yaw ??= q.yaw + Math.PI;
        }
      }
      if (!at) p.does = 'stand';
    }
    if (!at && p.does === 'stand' && rand() < 0.55) {
      // (face to face with a stander who has nobody yet)
      const lone = placed.find((o) => o.room === r.room && o.does === 'stand' && !o.mate && !o.fixed);
      if (lone) {
        const x = lone.x + Math.sin(lone.yaw) * CHAT;
        const z = lone.z + Math.cos(lone.yaw) * CHAT;
        if (clear(r.room, x, z, { apart: CHAT - 0.05 })) {
          at = { x, z };
          yaw = lone.yaw + Math.PI;
          p.mate = lone.id;
          lone.mate = p.id;
        }
      }
    }
    if (!at) {
      at = somewhere(r.room);
      if (!at) return; // (no room left for it: left out, not stood in a wall)
      yaw ??= toMiddle(r.room, at.x, at.z) + (rand() - 0.5) * 1.2;
    } else if (r.at) p.fixed = true;
    p.x = at.x;
    p.z = at.z;
    p.y = Math.max(0, floorOf(rooms[p.room], p.x, p.z));
    p.yaw = wrap(yaw ?? toMiddle(r.room, at.x, at.z));
    if (p.does === 'walk') {
      // (its round: where it starts, then a clear place in each room it names, or each point)
      const stops = [{ x: p.x, z: p.z, room: p.room }];
      for (const t of r.to ?? [r.room, r.room]) {
        const stop = Array.isArray(t) ? { x: t[0], z: t[1], room: plan.rooms.find((q) => inBox(boxOf(q), t[0], t[1]))?.id } : B[t] ? { ...somewhere(t, { apart: 0.9 }), room: t } : null;
        if (stop?.room && Number.isFinite(stop.x)) stops.push(stop);
      }
      p.stops = stops;
      if (stops.length < 2) p.does = 'stand';
    }
    placed.push(p);
  });
  return placed;
}

export function pickLive(people, me, n, held = new Set(), shows = () => true) {
  if (!me || n <= 0) return new Set();
  const near = [];
  for (const p of people) {
    if (p.spec.rig === 'still' || !shows(p.room)) continue;
    const d = Math.hypot(p.x - me.x, p.z - me.z);
    // (whoever walks comes first, so a round is walked whether or not you stand by it)
    near.push([p.does === 'walk' ? 0 : 1, d - (held.has(p.id) ? KEEP : 0), p.id]);
  }
  near.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
  return new Set(near.slice(0, n).map((x) => x[2]));
}

// which of the two E answers where you stand at both: the page’s screen always; else whichever you are
// nearer, the exhibit on its wall or whoever stands before you
export function pickSpot(read, who, me) {
  if (!who || read?.kind === 'page') return read ?? who ?? null;
  if (!read) return who;
  return Math.hypot(who.px - me.x, who.pz - me.z) <= Math.hypot(read.px - me.x, read.pz - me.z) ? who : read;
}

export function talkNear(people, me) {
  if (!me) return null;
  const fx = -Math.sin(me.yaw);
  const fz = -Math.cos(me.yaw);
  let best = null;
  let bestD = Infinity;
  for (const p of people) {
    if (!p.lines?.length) continue;
    const dx = p.x - me.x;
    const dz = p.z - me.z;
    const d = Math.hypot(dx, dz);
    if (d > TALK || d >= bestD) continue;
    if (d > 0.3 && (dx * fx + dz * fz) / d < FACED) continue;
    best = p;
    bestD = d;
  }
  return best;
}

export function greetStep(st, d) {
  let wave = false;
  if (d <= WAVE && !st.met) {
    st.met = true;
    wave = true;
  } else if (d > AWAY) st.met = false;
  return { turn: d <= TURN, wave };
}

export function createWalk(person, seed = 0) {
  const rand = seeded(hash(`${person.id}:walk`) ^ seed);
  return { x: person.x, z: person.z, yaw: person.yaw, room: person.room, speed: 0, turn: 0, wait: 1 + rand() * 5, stops: person.stops, i: 0, path: null, k: 0, stuck: 0, rand };
}

export function stepWalk(w, dt, { way, bodies = [], hold = false } = {}) {
  const was = w.yaw;
  let pace = 0;
  if (hold) w.wait = Math.max(w.wait, 0.6); // (talking to you: it stays where it is a moment)
  if (w.wait > 0) w.wait -= dt;
  else if (!w.path) {
    const next = (w.i + 1) % w.stops.length;
    const path = way?.({ x: w.x, z: w.z, room: w.room }, w.stops[next]) ?? null;
    if (path?.length > 1) {
      w.path = path;
      w.k = 1;
      w.i = next;
    } else {
      // (no way there now: wait, then try the stop after it)
      w.i = next;
      w.wait = 2 + w.rand() * 3;
    }
  } else {
    const t = w.path[w.k];
    const dx = t.x - w.x;
    const dz = t.z - w.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) {
      w.room = t.room ?? w.room;
      w.k++;
      if (w.k >= w.path.length) {
        w.path = null;
        w.room = w.stops[w.i].room ?? w.room;
        w.wait = 3 + w.rand() * 7;
      }
    } else {
      let ux = dx / d;
      let uz = dz / d;
      // (whoever is ahead is passed on one side: the nearer, the wider; and slowed for only while still ahead
      // of where it now heads)
      const ahead = [];
      for (const b of bodies) {
        const bx = b.x - w.x;
        const bz = b.z - w.z;
        const bd = Math.hypot(bx, bz);
        if (bd < 1e-3 || bd > CLEAR || (bx * ux + bz * uz) / bd < 0.35) continue;
        ahead.push([bx / bd, bz / bd, bd]);
        const push = (1 - bd / CLEAR) * 2;
        ux += (bz / bd) * push;
        uz -= (bx / bd) * push;
      }
      const l = Math.hypot(ux, uz) || 1;
      ux /= l;
      uz /= l;
      let room = Infinity;
      for (const [bx, bz, bd] of ahead) if (bx * ux + bz * uz > 0.8) room = Math.min(room, bd);
      pace = PACE * (room === Infinity ? 1 : yieldTo(room)) * Math.min(1, d / 0.6 + 0.35);
      w.stuck = pace < 0.05 ? w.stuck + dt : 0;
      if (w.stuck > 4) {
        // (stood before someone who will not move: another stop instead)
        w.path = null;
        w.stuck = 0;
        w.wait = 1;
      }
      w.x += ux * pace * dt;
      w.z += uz * pace * dt;
      w.yaw = easeYaw(w.yaw, Math.atan2(ux, uz), dt * 6);
    }
  }
  w.speed += (pace - w.speed) * Math.min(1, dt * 8);
  w.turn = dt > 0 ? wrap(w.yaw - was) / dt : 0;
  return w;
}
