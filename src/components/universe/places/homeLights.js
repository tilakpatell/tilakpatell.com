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
//   A row may also move, pulse or answer its station (the hand-off’s “The light, what F3 left”): still one of
//   the rows the fixed pool is handed to (pickLamps, as any), only where it is, its colour and its strength
//   changing from frame to frame, so no light is added, taken away, shown or hidden and no shader made again
//   ([the decision](docs/decisions/2026-12-13-a-moving-lamp-is-a-row-on-the-stations-clock.md)):
//     path?: (t, said, calm) → { at?, to?, k? }: where it is at the station’s clock t (seconds, its scene’s
//       own: its `lit()`’s t) and how much of its light shows (k, 0 … 1: a welder’s arc struck or not, a
//       beam pointed in or away); a spot’s `to` goes with its `at` where the path says no `to`. said: what
//       the scene reports (its `lit()`); calm: less motion asked for (a lamp moves with what carries it)
//     pulse?: { period, depth?, shape?, phase? }: its strength times 1 + depth · wave(t / period + phase),
//       wave in [−1, 1] (shape 'wave', a sine; 'flicker', three sines out of step: waveOf), depth 0 … 1
//       (0.3); held at its mean (its own strength) while less motion is asked for
//     flag?: name, off?: { colour?, strength? }: the row as written while the scene says `name` is 1, as
//       `off` says while it is 0, mixed between (the Terminal’s core red while down, green once up)
//   A strip neither moves nor turns; a spot that turns (its way changing on its path) draws its own look
//   (fitting: false, cone: 0, pool: 0): a lamp’s look moves with it, but keeps its aim.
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
//   waveOf(shape, u) → a pulse’s wave at u turns, in [−1, 1]; pulseOf(pulse, t, calm) → its strength’s
//     factor, 1 + depth · wave, 1 while calm (proofs/Proofs/HomeLights.lean: pulse_bounds, flicker_abs_le)
//   isLive(lamp) → whether it moves, pulses or answers a flag
//   lampNow(lamp, t, said?, calm?) → the lamp as it is at t: at, to and focus moved, colour mixed by its
//     flag, and `shine`, the light it gives now (its strength mixed, times its pulse and its path’s k:
//     shine_bounds); `strength` kept as written, so which lamps the pool takes is where they are alone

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
  rows.forEach((row, i) => {
    const say = (why) => out.push(`lights[${i}] (${row.kind} in ${row.room}): ${why}`);
    const b = rooms.get(row.room);
    if (b) for (const why of liveProblems(row, b, inside)) say(why);
  });
  const g = station.grade;
  if (g) {
    for (const room of Object.keys(g.rooms ?? {})) if (!rooms.has(room)) out.push(`grade.rooms.${room}: no such room`);
    for (const [name, grade] of [['base', g.base], ...Object.entries(g.rooms ?? {})])
      for (const k of NUMBERS) if (grade?.[k] !== undefined && (!num(grade[k]) || grade[k] < 0)) out.push(`grade ${name}.${k} is a number, 0 or more`);
  }
  return out;
}

// what is wrong with a row that moves, pulses or answers a flag: its path walked over a minute
const WALK = Object.freeze({ to: 60, step: 0.25 });
function liveProblems(row, b, inside) {
  const out = [];
  if (row.pulse !== undefined) {
    const p = row.pulse;
    if (!(num(p?.period) && p.period > 0)) out.push('pulse.period is seconds, over 0');
    if (p?.depth !== undefined && !(num(p.depth) && p.depth >= 0 && p.depth <= 1)) out.push('pulse.depth is 0 to 1');
    if (p?.shape !== undefined && !SHAPES.includes(p.shape)) out.push(`pulse.shape is ${SHAPES.join(' or ')}`);
  }
  if (row.flag !== undefined) {
    if (typeof row.flag !== 'string' || !row.flag) out.push('flag is the name of what the scene says');
    if (row.off?.strength !== undefined && !(num(row.off.strength) && row.off.strength >= 0)) out.push('off.strength is a number, 0 or more');
  } else if (row.off !== undefined) out.push('off without a flag');
  if (row.path === undefined) return out;
  if (typeof row.path !== 'function') return [...out, 'path is (t, said, calm) → { at?, to?, k? }'];
  if (row.kind === 'strip') return [...out, 'a strip does not move'];
  const look = row.kind === 'spot' && (row.fitting !== false || (row.cone ?? 1) > 0 || (row.pool ?? 1) > 0);
  const way = row.kind === 'spot' ? [row.to[0] - row.at[0], row.to[1] - row.at[1], row.to[2] - row.at[2]] : null;
  const len = way ? Math.hypot(...way) : 1;
  const said = new Set();
  for (let t = 0; t <= WALK.to; t += WALK.step) {
    let p;
    try {
      p = row.path(t, {}, false) ?? {};
    } catch (e) {
      return [...out, `path threw at ${t} s: ${e.message}`];
    }
    const at = p.at ?? row.at;
    const why = (w) => said.has(w) || (said.add(w), out.push(`${w} (at ${t} s)`));
    if (!(at?.length === 3 && at.every(num))) why('path’s at is [x, y, z]');
    else {
      if (!inside(b, at[0], at[2])) why('moves out of its room');
      if (at[1] < b.y || at[1] > b.y + b.h) why('moves under the floor or over the ceiling');
    }
    if (p.k !== undefined && !(num(p.k) && p.k >= 0 && p.k <= 1)) why('path’s k is 0 to 1');
    if (look && p.to && at?.length === 3) {
      const w = [p.to[0] - at[0], p.to[1] - at[1], p.to[2] - at[2]];
      const l = Math.hypot(...w) || 1;
      if (Math.abs((w[0] * way[0] + w[1] * way[1] + w[2] * way[2]) / (l * len) - 1) > 1e-3) why('turns on its path but draws its look (fitting: false, cone: 0, pool: 0)');
    }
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

// ── a lamp that moves, pulses or answers a flag ──
const TAU = Math.PI * 2;
export const SHAPES = Object.freeze(['wave', 'flicker']);
export const PULSE = Object.freeze({ depth: 0.3, shape: 'wave', phase: 0 });
// a pulse’s wave at u turns, in [−1, 1] (Lean: flicker_abs_le): a sine, or three out of step for a flame or an arc
export function waveOf(shape, u) {
  const x = TAU * u;
  if (shape === 'flicker') return (Math.sin(x) + 0.6 * Math.sin(2.71 * x + 1.3) + 0.35 * Math.sin(6.13 * x + 2.1)) / 1.95;
  return Math.sin(x);
}
// its strength’s factor at t: 1 + depth · wave (Lean: pulse_bounds), 1 while less motion is asked for (pulse_calm)
export function pulseOf(pulse, t, calm = false) {
  if (!pulse || calm) return 1;
  const p = { ...PULSE, ...pulse };
  return 1 + p.depth * waveOf(p.shape, t / p.period + p.phase);
}
export const isLive = (lamp) => Boolean(lamp?.path || lamp?.pulse || lamp?.flag);
const mixed = (a, b, s) => a + (b - a) * s;

export function lampNow(lamp, t, said = {}, calm = false) {
  if (!isLive(lamp)) return lamp;
  const p = (lamp.path && lamp.path(t, said ?? {}, calm)) || {};
  const at = p.at ?? lamp.at;
  let to = lamp.to;
  if (lamp.kind === 'spot') to = p.to ?? (p.at ? [lamp.to[0] + at[0] - lamp.at[0], lamp.to[1] + at[1] - lamp.at[1], lamp.to[2] + at[2] - lamp.at[2]] : lamp.to);
  // (a flag the scene does not say is 1: the row as it is written)
  const s = lamp.flag ? clamp01(said?.[lamp.flag] ?? 1) : 1;
  const off = lamp.off ?? {};
  const from = off.colour !== undefined ? rgbOf(off.colour) : lamp.colour;
  const colour = s >= 1 ? lamp.colour : [0, 1, 2].map((i) => mixed(from[i], lamp.colour[i], s));
  const strength = mixed(off.strength ?? lamp.strength, lamp.strength, s);
  const k = p.k === undefined ? 1 : clamp01(p.k);
  const shine = strength * pulseOf(lamp.pulse, t, calm) * k;
  const focus = lamp.kind === 'spot' ? { x: to[0], z: to[2] } : lamp.kind === 'point' ? { x: at[0], z: at[2] } : lamp.focus;
  return { ...lamp, at, to, focus, colour, shine };
}
