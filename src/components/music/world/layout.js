// The music planet's courtyard, as data: what stands where, what can't be
// walked through, where each instrument is and how near you must be to play
// it, and the first-person walking. Nothing here draws (./scene.js does);
// tested in layout.test.js.
//
// Metres, y up. Looking at yaw 0 is looking north, along -z. You arrive at
// the south end of a sandstone terrace, on a rangoli; ahead is a stepped
// pool, the jal tarang at its left and the kirtan codex at its right, then
// the listeners' dhurries and the rug where the instruments lie, a chhatri
// behind them, and past the parapet the planet's dunes under its rings.

import { makeWalker } from '../../middleearth/towns/walker';

export const TERRACE = { half: 16, height: 0.45 }; // the paving, and how far it stands above the dunes
export const PARAPET = { inset: 0.35, height: 0.85, thick: 0.4 }; // its low wall
export const EYE = 1.62; // a standing visitor's eyes, above the paving

// what each model is made to (scripts/meshy-music.mjs sizes them) and where it goes
export const PAVILION = { x: 0, z: -10.6, size: 8, turn: 0 };
export const POOL = { x: 0, z: 3.2, half: 3.1, depth: 0.9 };
export const RUG = { x: 0, z: -4.9, w: 5.4, d: 3.8 };
export const GADDI = { x: 0, z: -5.75, size: 2.6, turn: 0 };
export const LAMPS = [
  { x: -3.5, z: -4.6 },
  { x: 3.5, z: -4.6 },
];

// The things to walk up to: where each lies (x, z, and its turn), how big,
// how near you must be, and where you sit at it (`sit`). They are laid out as
// for a recital, which faces its listeners: the sitar in the middle on the
// gaddi, its gourd at the player's right hand; the tabla at the soloist's
// right (the listeners' left), its treble drum at its own player's right;
// the harmonium at the soloist's left, its keys to its player and its
// bellows to the room; the tanpura behind. The jal tarang's bowls stand in
// an arc by the pool, and the codex lies open on its stand across the water
// from them. `verb` is what the prompt says: "Play the sitar".
export const INSTRUMENTS = {
  sitar: { name: 'Sitar', x: -0.15, z: -5.3, y: 0.2, size: 1.22, turn: 0.18 + Math.PI, reach: 2.1, sit: [-0.15, -6.3] },
  tanpura: { name: 'Tanpura', x: -2.05, z: -5.95, y: 0, size: 1.4, turn: 0.35, reach: 2.1, lean: 0.12, sit: [-2.5, -6.95], pitch: -0.14 },
  harmonium: { name: 'Harmonium', x: 1.35, z: -4.15, y: 0, size: 0.62, turn: -0.12 + Math.PI, reach: 1.9, sit: [1.35, -5.3] },
  tabla: { name: 'Tabla', x: -1.4, z: -4.05, y: 0, size: 0.62, turn: 0.22 + Math.PI, reach: 1.9, sit: [-1.4, -5.2] },
  jaltarang: { name: 'Jal tarang', x: -6.45, z: 1.6, y: 0, turn: 0, reach: 2.2, sit: [-7.5, 1.6], pitch: -0.66 },
  codex: { name: 'Kirtan codex', x: 6.45, z: 1.6, y: 0, turn: 0, reach: 2.2, sit: [7.45, 1.6], pitch: -0.5, verb: 'Open the codex' },
};
export const INSTRUMENT_IDS = Object.keys(INSTRUMENTS);
// (what is played: the codex is read)
export const PLAYED = INSTRUMENT_IDS.filter((id) => !INSTRUMENTS[id].verb);
export const verbFor = (id) => INSTRUMENTS[id]?.verb ?? `Play the ${INSTRUMENTS[id].name.toLowerCase()}`;

// The yaw that looks from one spot at another.
export const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));

// Where to stand to reach an instrument: `away` metres south of it (towards
// the pool, where you come from), looking straight at it.
export function standFor(id, away = 1.25) {
  const i = INSTRUMENTS[id];
  return { x: i.x, z: i.z + away, yaw: 0 };
}

// Where you sit once you take it up: its player's place, cross-legged on the
// floor behind it, so you look over it at the courtyard and whoever listens
// (down at what lies before your knees, less so at the tanpura, which stands;
// each one's own `pitch` says how far).
export const SEAT = { eye: 1.02, pitch: -0.56 };
export function seatFor(id) {
  const i = INSTRUMENTS[id];
  const [x, z] = i.sit;
  return { x, z, yaw: yawTo(x, z, i.x, i.z), eye: SEAT.eye, pitch: i.pitch ?? SEAT.pitch };
}

// The jal tarang: china bowls in an arc round where its player sits, the
// biggest (the lowest note) at the player's left hand. `n` bowls, as
// [x, z, radius] from the left; ./scene.js stands them, the panel plays them.
export const JAL = { arc: 1.05, spread: 1.45, big: 0.095, small: 0.058 };
export function bowlSpots(n) {
  const seat = seatFor('jaltarang');
  const out = [];
  for (let k = 0; k < n; k++) {
    const u = n > 1 ? k / (n - 1) : 0.5;
    // (to the left of where you look is a greater yaw)
    const a = seat.yaw + JAL.spread * (1 - 2 * u);
    out.push([seat.x - Math.sin(a) * JAL.arc, seat.z - Math.cos(a) * JAL.arc, JAL.big + (JAL.small - JAL.big) * u]);
  }
  return out;
}

// ── The baithak: where the listeners sit ───────────────────────────────────
// Dhurries on the paving before the rug and to either side of it, turned
// towards the players, with a cushion a listener: { x, z, w, d, turn, seats }.
export const DHURRIES = [
  { x: 0, z: -1.45, w: 5.6, d: 1.5, turn: 0, seats: 5 },
  { x: -5.3, z: -3.1, w: 3.4, d: 1.5, turn: -1.02, seats: 3 },
  { x: 5.3, z: -3.1, w: 3.4, d: 1.5, turn: 1.02, seats: 3 },
];
// each cushion's place and the way its listener faces: [x, z, turn]
export function cushionSpots() {
  const out = [];
  for (const m of DHURRIES)
    for (let k = 0; k < m.seats; k++) {
      const along = (k - (m.seats - 1) / 2) * ((m.w - 0.9) / Math.max(1, m.seats - 1));
      out.push([m.x + Math.cos(m.turn) * along, m.z - Math.sin(m.turn) * along, m.turn]);
    }
  return out;
}

// The toran: a string of marigolds between two posts behind the players.
export const TORAN = { z: -6.75, half: 2.95, height: 2.75 };
// A rangoli where you come in, an urli of floating flowers either side of it.
export const RANGOLI = { x: 0, z: 9.3, r: 1.9 };
export const URLIS = [
  { x: -3.3, z: 9.3 },
  { x: 3.3, z: 9.3 },
];
// incense by the rug's front corner; water pots by the north-east corner
export const INCENSE = { x: 2.35, z: -3.3 };
export const POTS = { x: 12.6, z: -12.4 };

export const START = { x: 0, z: 12.5, yaw: 0 };

// ── What can't be walked through ───────────────────────────────────────────
const H = TERRACE.half - PARAPET.inset;
export const WALLS = [
  [-H, -H, H, -H, PARAPET.thick / 2],
  [H, -H, H, H, PARAPET.thick / 2],
  [H, H, -H, H, PARAPET.thick / 2],
  [-H, H, -H, -H, PARAPET.thick / 2],
];
export const COLLIDERS = [
  { kind: 'box', x: PAVILION.x, z: PAVILION.z, w: PAVILION.size + 0.4, d: PAVILION.size + 0.4 },
  { kind: 'box', x: POOL.x, z: POOL.z, w: POOL.half * 2 + 0.3, d: POOL.half * 2 + 0.3, low: true },
  { kind: 'box', x: GADDI.x, z: GADDI.z, w: GADDI.size + 0.1, d: 1.3, low: true },
  { kind: 'circle', x: INSTRUMENTS.tanpura.x, z: INSTRUMENTS.tanpura.z, r: 0.32 },
  { kind: 'box', x: INSTRUMENTS.harmonium.x, z: INSTRUMENTS.harmonium.z, w: 0.7, d: 0.55, turn: INSTRUMENTS.harmonium.turn, low: true },
  { kind: 'box', x: INSTRUMENTS.tabla.x, z: INSTRUMENTS.tabla.z, w: 0.7, d: 0.45, turn: INSTRUMENTS.tabla.turn, low: true },
  // the bowls' arc and the book on its stand, each with the seat behind it
  { kind: 'circle', x: INSTRUMENTS.jaltarang.x - 0.3, z: INSTRUMENTS.jaltarang.z, r: 0.72, low: true },
  { kind: 'circle', x: INSTRUMENTS.codex.x, z: INSTRUMENTS.codex.z, r: 0.42, low: true },
  ...LAMPS.map((l) => ({ kind: 'circle', x: l.x, z: l.z, r: 0.28 })),
  ...[-1, 1].map((side) => ({ kind: 'circle', x: side * TORAN.half, z: TORAN.z, r: 0.14 })),
  ...URLIS.map((u) => ({ kind: 'circle', x: u.x, z: u.z, r: 0.5, low: true })),
  { kind: 'circle', x: POTS.x, z: POTS.z, r: 1.0, low: true },
];

// a visitor: a little slimmer than a hobbit's stride is long
export const BODY = { radius: 0.32, walk: 2.6, run: 4.6, accel: 14, turn: 10 };
export const walker = makeWalker({ radius: TERRACE.half * 1.5, colliders: COLLIDERS, walls: WALLS, body: BODY });

// With an instrument's panel open over part of the view, how far to turn
// aside (and tilt) so the instrument sits in the middle of what is left:
// `share` of the view's width is covered at the right (a wide screen), or of
// its height at the bottom (a phone). Radians to add to the yaw and pitch.
export function lookAside({ right = 0, bottom = 0 } = {}, aspect = 16 / 9, fov = 64) {
  const tan = Math.tan((fov * Math.PI) / 360);
  // (to bring it left on the screen is to turn right, which is a lesser yaw;
  // to bring it up is to look further down)
  return { yaw: -Math.atan(Math.min(0.9, Math.max(0, right)) * tan * aspect), pitch: -Math.atan(Math.min(0.9, Math.max(0, bottom)) * tan) };
}

// ── Looking and moving ─────────────────────────────────────────────────────
export const PITCH = { min: -1.1, max: 0.6 };
export const forwardOf = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

// From the keys held, the way to walk in the world: forward and back along
// where you look, A and D to the side; up to length 1.
export function moveFor(held, yaw) {
  const f = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
  const s = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  return stickMove(s, f, yaw, held.has('run'));
}

// A stick (or keys) as `side` and `fwd`, each -1 to 1, turned to the world.
export function stickMove(side, fwd, yaw, run = false) {
  const fw = forwardOf(yaw);
  // to the right of where you look
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  let x = fw.x * fwd + rx * side;
  let z = fw.z * fwd + rz * side;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return { x, z, run };
}

// ── Which instrument ───────────────────────────────────────────────────────
// The instrument you're near and looking towards, or the nearest one if
// you're right beside it whichever way you look; null if none is in reach.
export function nearInstrument(x, z, yaw) {
  const fw = forwardOf(yaw);
  let best = null;
  let score = Infinity;
  for (const id of INSTRUMENT_IDS) {
    const i = INSTRUMENTS[id];
    const dx = i.x - x;
    const dz = i.z - z;
    const d = Math.hypot(dx, dz);
    if (d > i.reach) continue;
    const facing = d < 1e-6 ? 1 : (dx * fw.x + dz * fw.z) / d; // cosine of the angle off where you look
    if (facing < 0.45 && d > 1.1) continue; // more than about 63° off, and not right beside it
    const s = d * (1.6 - facing);
    if (s < score) {
      score = s;
      best = id;
    }
  }
  return best;
}
