// A home station’s light of its own (the design’s part D, lane F3): lamps
// that are a room’s, a grade a room, and which of the lamps a fixed pool of
// real lights takes for where you stand. Pure; homeLamps.js draws it.
//
// Before this every room of every station was lit by the scene’s three
// lights set once for indoors (insideLight.js’s INDOORS). They still light
// it, but a room now says how strong and what colour they are there (its
// grade), and lamps stand in it: a spot on a case, a lamp over a desk, a
// strip along the floor. Each lamp is drawn whole whether or not a real
// light is on it (its fitting, its glow for the bloom, its cone where the
// air would show it, its pool on the floor: homeLamps.js); the real lights
// are a pool whose count is fixed by the quality level (POOL), since the
// node renderer makes a material’s shader for the exact set of lights in
// the frame (three’s LightsNode keys it by each light’s id and whether it
// casts), so a light added or taken away as you walk would make every
// material again. The pool is handed, each frame, to the lamps nearest you.
//
// ── A station’s shape (home/index.js): `lights` and `grade` ──
//
//   lights: [row] | (tools) → [row]
//     tools: { B, H, things, glow }: every room’s box by its id ({ x0, x1, z0, z1, h }), the hall’s, what
//     homePlan.js placed (homeThingsOf: props, panels, spots) and the station’s own colour. A row:
//
//     { kind: 'spot', room, at: [x, y, z], to: [x, y, z], colour, strength, reach, angle?, soft?,
//       cone?, pool?, fitting?, shadow? }
//       a spot at `at` (its fitting, under the ceiling) looking at `to`. strength: candela (the light at a
//       metre; at d metres, strength / d²: a case 4 m under an 80 cd spot gets 5, twice the roof’s key);
//       reach: metres, past which it lights nothing; angle: the cone’s half angle, radians (0.42); soft: its
//       edge, 0 hard … 1 (0.6); cone: how much the air shows of it, 0 … 1 (1), scaled by the room’s haze;
//       pool: its pool on the floor or on what it looks at, 0 … 1 (1); fitting: its can drawn (true);
//       shadow: whether your lead’s shadow may be thrown by it (true)
//     { kind: 'point', room, at: [x, y, z], colour, strength, reach, glow?, pool? }
//       a lamp that lights all round: glow, its bulb’s size in metres (0.12); pool, its light on the floor
//       under it, 0 … 1 (1)
//     { kind: 'strip', room, from: [x, z], to: [x, z], colour, strength, reach, y?, w?, spill? }
//       a strip of light along the floor from one point to another (y: its height, 0.03; w: its width,
//       0.12): its glow either side on the floor (spill: metres, 1.2), and, where the pool has a point to
//       spare, the light of the stretch beside you
//
//   grade: { base?: grade, rooms?: { [room id]: grade }, reflect?: { walls?, deck?, strips?, band?, mouth? } }
//     a grade: { key?, keyColour?, fill?, fillColour?, ambient?, ambientColour?, haze?, hazeColour?,
//       exposure?, strips?, reflections? }: the three lights’ strengths and colours in that room (INDOORS’s where it
//       doesn’t say: GRADE; fillColour null is the station’s own colour), how much the air shows a lamp’s
//       cone (haze, 0 … 1), the picture’s exposure there (1 as it is; 0.8 a stop darker by a third) how
//       bright the walls’ own strips and skirting glow (strips, 0 … 1: a museum turns them down) and how
//       much of the reflections’ room its metal shows (reflections, 0 … 1: that room is a hangar’s, bright
//       strips over dark walls, and lights a dark room’s every surface until it is turned down)
//     base: every room’s, under its own; rooms: a room’s own
//     reflect: the colours of the room metal reflects in there (insideLight.js’s indoorRoom): its walls,
//       its deck, its roof’s strips (past white: a strip in a gloss), the band round its walls (the
//       station’s colour where it doesn’t say) and the bay’s mouth
//
// ── What this gives ──
//
//   POOL: { [level]: { spots, points, shadow } }: the real lights a quality level has, and whether your
//     lead throws a shadow; poolOf(level)
//   GRADE: the grade of a room that says nothing; DOOR: metres either side of a door over which one
//     room’s grade gives way to the next; BAND: metres over which a lamp leaving the pool goes out
//   lampsOf(id | station, plan?, things?) → [lamp]: its rows made whole (every default in, colours as
//     linear [r, g, b], `focus`: the point on the floor plan it lights, { x, z })
//   lightProblems(station, plan?, things?) → [string]: what is wrong with its rows and grades (a room
//     that isn’t there, a lamp outside its room or over its ceiling, a strength that isn’t a number)
//   gradeOf(station, room, glow?) → that room’s grade, whole
//   smooth(t), doorShare(u, R = DOOR) → the next room’s share of the light u metres from the door
//     between you: a half in the doorway, nothing R away (proofs/Proofs/HomeLights.lean)
//   sharesAt(plan, me, R = DOOR) → { [room]: share }, summing to 1: the room you are in and those
//     whose doors you are near (me: { x, z, room })
//   gradeAt(station, plan, me, glow?) → the grade where you stand, eased through a door
//   pickLamps(lamps, pool, me, shares, band = BAND) → { spots: [{ lamp, k, at }], points: [{ lamp, k, at }],
//     shadow: { lamp, k } | null }: the lamps the pool takes, nearest first, each with how much of its
//     light it gives (k, 0 … 1: all of it near you, nothing as it leaves the pool, so no lamp is seen
//     to go out) and where its light is (a strip’s: the point of it beside you); shadow: the spot that
//     throws your shadow and how dark (nothing halfway between two spots, so it never jumps)
//   reflectOf(station, glow) → the reflections’ room’s colours, whole

import { INDOORS } from './insideLight';
import { homeInteriorOf, homeThingsOf } from './homePlan';
import { stationOf } from './home';

export const POOL = Object.freeze({
  low: Object.freeze({ spots: 2, points: 1, shadow: false }),
  mid: Object.freeze({ spots: 3, points: 2, shadow: false }),
  high: Object.freeze({ spots: 5, points: 2, shadow: true }),
  ultra: Object.freeze({ spots: 8, points: 3, shadow: true }),
});
export const poolOf = (level) => POOL[level] ?? POOL.high;

export const GRADE = Object.freeze({
  key: INDOORS.key.intensity,
  keyColour: INDOORS.key.colour,
  fill: INDOORS.fill.intensity,
  fillColour: null,
  ambient: INDOORS.ambient.intensity,
  ambientColour: INDOORS.ambient.colour,
  haze: 0.25,
  hazeColour: '#ffffff',
  exposure: 1,
  strips: 1,
  reflections: 1,
});
export const DOOR = 3;
export const BAND = 2.5;
const FAR = 6; // metres a lamp of the room beyond a door is held off by, as that room’s share goes to nothing
const SPOT = Object.freeze({ angle: 0.42, soft: 0.6, cone: 1, pool: 1, fitting: true, shadow: true });
const POINT = Object.freeze({ glow: 0.12, pool: 1 });
const STRIP = Object.freeze({ y: 0.03, w: 0.12, spill: 1.2, lift: 0.9 });
export const REFLECT = Object.freeze({ walls: '#0d0e11', deck: '#0a0b0d', strips: '#fff8ee', band: null, mouth: '#5973cc' });

// a colour as linear [r, g, b] (the hex is sRGB, as a designer writes it)
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function rgbOf(hex) {
  if (Array.isArray(hex)) return hex;
  const h = String(hex ?? '#ffffff').replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n) || full.length !== 6) return [1, 1, 1];
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
}

const asStation = (s) => (typeof s === 'string' ? stationOf(s) : s);
const boxOf = (r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h, y: r.y ?? 0 }); // (y: its floor, a raised room’s deck)
const planFor = (station, plan) => plan ?? homeInteriorOf(station?.id);

function rowsOf(station, plan, things, glow) {
  const rows = station?.lights;
  if (!rows) return [];
  if (typeof rows !== 'function') return rows;
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(r)]));
  return rows({ B, H: B.hall, things: things ?? homeThingsOf(station.id, plan, station), glow }) ?? [];
}

export function lampsOf(which, plan = null, things = null, glow = '#cfe8ff') {
  const station = asStation(which);
  const p = planFor(station, plan);
  if (!station || !p) return [];
  return rowsOf(station, p, things, glow).map((row, i) => {
    const colour = rgbOf(row.colour ?? '#ffffff');
    const id = row.id ?? `${row.room}-${row.kind}-${i}`;
    if (row.kind === 'spot') return { ...SPOT, ...row, id, colour, focus: { x: row.to[0], z: row.to[2] } };
    if (row.kind === 'strip') return { ...STRIP, ...row, id, colour, focus: { x: (row.from[0] + row.to[0]) / 2, z: (row.from[1] + row.to[1]) / 2 } };
    return { ...POINT, ...row, kind: 'point', id, colour, focus: { x: row.at[0], z: row.at[2] } };
  });
}

const num = (v) => typeof v === 'number' && Number.isFinite(v);
export function lightProblems(which, plan = null, things = null) {
  const station = asStation(which);
  const p = planFor(station, plan);
  const out = [];
  if (!station || !p) return ['no such station'];
  const rooms = new Map(p.rooms.map((r) => [r.id, boxOf(r)]));
  const inside = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  let rows = [];
  try {
    rows = rowsOf(station, p, things, '#cfe8ff');
  } catch (e) {
    return [`lights threw: ${e.message}`];
  }
  rows.forEach((row, i) => {
    const say = (why) => out.push(`lights[${i}] (${row.kind} in ${row.room}): ${why}`);
    const b = rooms.get(row.room);
    if (!b) return say('no such room');
    if (!['spot', 'point', 'strip'].includes(row.kind)) return say('kind is spot, point or strip');
    if (!num(row.strength) || row.strength < 0) say('strength is a number, 0 or more');
    if (!num(row.reach) || row.reach <= 0) say('reach is metres, over 0');
    if (row.kind === 'strip') {
      if (!(row.from?.length === 2 && row.to?.length === 2 && [...row.from, ...row.to].every(num))) return say('from and to are [x, z]');
      if (!inside(b, ...row.from) || !inside(b, ...row.to)) say('runs out of its room');
      return null;
    }
    if (!(row.at?.length === 3 && row.at.every(num))) return say('at is [x, y, z]');
    if (!inside(b, row.at[0], row.at[2])) say('stands outside its room');
    if (row.at[1] < b.y || row.at[1] > b.y + b.h) say(`is under the floor or over the ceiling (${b.y} to ${b.y + b.h} m)`);
    if (row.kind === 'spot') {
      if (!(row.to?.length === 3 && row.to.every(num))) return say('to is [x, y, z]');
      if (!inside(b, row.to[0], row.to[2])) say('looks out of its room');
      if (Math.hypot(row.to[0] - row.at[0], row.to[1] - row.at[1], row.to[2] - row.at[2]) < 0.2) say('looks at itself');
      if (row.angle !== undefined && !(row.angle > 0.05 && row.angle < 1.4)) say('angle is a half angle in radians, 0.05 to 1.4');
    }
    return null;
  });
  const g = station.grade;
  if (g) {
    for (const room of Object.keys(g.rooms ?? {})) if (!rooms.has(room)) out.push(`grade.rooms.${room}: no such room`);
    for (const [name, grade] of [['base', g.base], ...Object.entries(g.rooms ?? {})])
      for (const k of NUMBERS) if (grade?.[k] !== undefined && (!num(grade[k]) || grade[k] < 0)) out.push(`grade ${name}.${k} is a number, 0 or more`);
  }
  return out;
}

export function gradeOf(which, room, glow = '#cfe8ff') {
  const station = asStation(which);
  const g = { ...GRADE, ...station?.grade?.base, ...station?.grade?.rooms?.[room] };
  return { ...g, keyColour: rgbOf(g.keyColour), fillColour: g.fillColour ? rgbOf(g.fillColour) : rgbOf(glow).map((c) => c + (1 - c) * 0.25), ambientColour: rgbOf(g.ambientColour), hazeColour: rgbOf(g.hazeColour) };
}

export function reflectOf(which, glow = '#cfe8ff') {
  const station = asStation(which);
  const r = { ...REFLECT, ...station?.grade?.reflect };
  return { walls: rgbOf(r.walls), deck: rgbOf(r.deck), strips: rgbOf(r.strips), band: rgbOf(r.band ?? glow), mouth: rgbOf(r.mouth) };
}

// ── through a door ──
const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const smooth = (t) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
// the next room’s share, u metres from the door between you (Lean: HomeLights.share)
export const doorShare = (u, R = DOOR) => 0.5 * (1 - smooth(u / R));

// how far a point is from a door’s opening (the segment across it)
function toDoor(d, x, z) {
  const half = (d.w ?? 2) / 2;
  if ((d.axis ?? 'x') === 'x') return Math.hypot(Math.max(0, Math.abs(x - d.x) - half), z - d.z);
  return Math.hypot(x - d.x, Math.max(0, Math.abs(z - d.z) - half));
}

export function sharesAt(plan, me, R = DOOR) {
  const here = me?.room;
  const out = {};
  if (!here) return out;
  let others = 0;
  for (const d of plan?.doors ?? []) {
    if (d.a !== here && d.b !== here) continue;
    const other = d.a === here ? d.b : d.a;
    const s = doorShare(toDoor(d, me.x, me.z), R);
    if (s <= 0) continue;
    out[other] = (out[other] ?? 0) + s;
    others += s;
  }
  // (two doors both within R of you: their rooms’ shares kept in proportion, yours never under nothing)
  if (others > 1) {
    for (const k of Object.keys(out)) out[k] /= others;
    others = 1;
  }
  out[here] = 1 - others;
  return out;
}

const NUMBERS = ['key', 'fill', 'ambient', 'haze', 'exposure', 'strips', 'reflections'];
const COLOURS = ['keyColour', 'fillColour', 'ambientColour', 'hazeColour'];
export function gradeAt(which, plan, me, glow = '#cfe8ff') {
  const station = asStation(which);
  const shares = sharesAt(plan, me);
  const rooms = Object.keys(shares);
  if (rooms.length <= 1) return gradeOf(station, me?.room, glow);
  const out = {};
  for (const k of NUMBERS) out[k] = 0;
  for (const k of COLOURS) out[k] = [0, 0, 0];
  for (const room of rooms) {
    const g = gradeOf(station, room, glow);
    const s = shares[room];
    for (const k of NUMBERS) out[k] += g[k] * s;
    for (const k of COLOURS) for (let i = 0; i < 3; i++) out[k][i] += g[k][i] * s;
  }
  return out;
}

// ── the pool ──
// where a lamp’s light is, for you: a strip’s, the point of it beside you
function litAt(lamp, me) {
  if (lamp.kind !== 'strip') return lamp.kind === 'spot' ? { x: lamp.at[0], y: lamp.at[1], z: lamp.at[2] } : { x: lamp.at[0], y: lamp.at[1], z: lamp.at[2] };
  const [ax, az] = lamp.from;
  const [bx, bz] = lamp.to;
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp01(((me.x - ax) * dx + (me.z - az) * dz) / l2);
  return { x: ax + dx * t, y: lamp.y + lamp.lift, z: az + dz * t };
}

function nearest(list, n, me, shares, band) {
  const ranked = [];
  for (const lamp of list) {
    const share = shares[lamp.room] ?? 0;
    if (!(share > 0) || !(lamp.strength > 0)) continue;
    const at = litAt(lamp, me);
    const focus = lamp.kind === 'strip' ? at : lamp.focus;
    // (a lamp of the room beyond a door comes in from far off as that room’s share grows, so it
    // never takes a place in the pool all at once)
    const d = Math.hypot(focus.x - me.x, focus.z - me.z) + (FAR * (1 - share)) / share;
    ranked.push({ lamp, at, d, share });
  }
  ranked.sort((a, b) => a.d - b.d || (a.lamp.id < b.lamp.id ? -1 : 1));
  const edge = ranked.length > n ? ranked[n].d : Infinity;
  return ranked.slice(0, n).map((r) => ({ lamp: r.lamp, at: r.at, d: r.d, k: (edge === Infinity ? 1 : smooth((edge - r.d) / band)) * r.share }));
}

export function pickLamps(lamps, pool, me, shares = null, band = BAND) {
  if (!me?.room) return { spots: [], points: [], shadow: null };
  const s = shares ?? { [me.room]: 1 };
  const spots = nearest(
    lamps.filter((l) => l.kind === 'spot'),
    pool.spots,
    me,
    s,
    band,
  );
  const points = nearest(
    lamps.filter((l) => l.kind !== 'spot'),
    pool.points,
    me,
    s,
    band,
  );
  // your shadow: thrown by the spot nearest you that may, as dark as it is clear of the next one
  let shadow = null;
  if (pool.shadow) {
    const may = spots.filter((x) => x.lamp.shadow);
    if (may.length) {
      const next = may.length > 1 ? may[1].d : Infinity;
      shadow = { lamp: may[0].lamp, k: may[0].k * (next === Infinity ? 1 : smooth((next - may[0].d) / band)) };
    }
  }
  return { spots: spots.map(({ lamp, at, k }) => ({ lamp, at, k })), points: points.map(({ lamp, at, k }) => ({ lamp, at, k })), shadow };
}
