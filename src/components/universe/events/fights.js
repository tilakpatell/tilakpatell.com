// Fights out in the generated universe, as rules: a jump pulled up short by
// pirates (a waylay: set down a little short of a generated place, clear of
// everything there, and the pirates on you), and the law after a runner (a
// smuggler crossing well ahead with the police on its tail: help either
// side). Pure (no React, DOM or three.js); playFights.js plays them.
//
// WAYLAY = { short, most, clear, near, tries, base, pirates }: a waylaid jump
//   comes out `short` (1,500 to 6,000) short of its park, never more than
//   `most` of the whole way back, `clear` of every body and keep-out; the
//   bodies round the park are gathered within `near`; `tries` draws of how
//   short; and a jump is waylaid `base` of the time (`pirates` in a pirate
//   system), more with heat
// waylayChance({ hazard, heat, arriving, calm }) → the chance a jump that
//   spools now is waylaid: base (or pirates), times 1 + min(heat, 6) / 6; 0
//   in the arrival's minute or with the shields low
// waylayPark(from, park, rand, { bodies = [], outs, key = null } = {}) →
//   { x, y, z, heading } | null: on the line from `from` ([x, y, z], where
//   the jump set off) to `park` ({ x, y, z }), short of it by a draw of
//   WAYLAY.short (at most WAYLAY.most of the way), heading on toward it,
//   clear of every body ({ at, r }) by r + WAYLAY.clear and of every keep-out
//   (`outs`, all of the hand-made places' when left out: keepOuts.js's
//   KEEP_OUTS), in the sector `key` when one is given; from WAYLAY.tries
//   draws, else null, and null for a jump shorter than three times the least
// bodiesOf(sector, t, at, near = WAYLAY.near) → [{ at, r }]: the solid bodies
//   of a generated sector whose spheres come within `near` of `at`, read from
//   its pure rows (never from what's drawn): its systems' stars, planets and
//   moons where they are at `t` (bodiesAt), its stations, its extras (a
//   fleet ship by ship: rowSolids; a gargantuan's keeps), its legacy wonders
//   but nebulae, and the lattice's things, swept from its typed arrays
// canWaylay(j, { then, arriving }) → whether a jump may be waylaid at all:
//   only one to a generated place (an `E:` id), never a leg on through a
//   portal (`then`), nor in the arrival's minute. So never a pilot, the gate,
//   a tour's hand-made place or a long jump's hop (`hop:<id>`)
// SMUGGLER = { ahead, speed, police, away }: the runner crosses `ahead` along
//   the nose, at `speed` times its kind's own, with `police` [least, most]
//   after it, and is away `away` from where it came in
// smugglerLane(ship, rand, solids = []) → [p0, p1, p2] | null: from far out
//   on one side, across the nose well ahead (SMUGGLER.ahead) and on far out
//   to the other (lanes.js's laneNear's shape four times as wide), every point
//   ahead along the 3D nose, clear of `solids`; from eight tries
// smugglerEnd({ runner, police }) → 'caught' | 'escaped' | null: `runner`
//   'alive', 'down' (shot down) or 'away'; `police`, how many are left
//
// A battle you can join, and a derelict that wakes:
// BATTLE = { ahead, apart, size, pick }: the two fights `apart` either side
//   of a point `ahead` along the nose, `size` attackers in each, and `pick`
//   of your hits on one fight's attackers puts you with the side they attack
// battleSides(crewSide, holderSide = null) → [a, b] | null: `a` the holder's
//   side, else the crew's (each a SIDES row or its id); `b` the next of
//   starwars, rickmorty, breakingbad after it
// battlePlan(ship, rand, solids, [a, b]) → { at, one, two } | null: `at` the
//   point ahead ([x, y, z]); `one` a's skirmish faction on b's freighter
//   (its skirmish civil) with b's escort, `two` the other way round, each a
//   skirmish's start ({ at: { x, y, z }, heading, faction, civil, escort,
//   size }), BATTLE.apart either side of `at` across the nose and clear of
//   `solids`; from eight tries
// battlePick({ one, two }) → null | 'one' | 'two': the fight you've hit
//   BATTLE.pick or more of the attackers in, and more than in the other
// DERELICT = { wake, range, fire, speed, damage, hp, drones, size }: it wakes
//   for `wake` seconds, then fires every `fire` seconds at you within `range`
//   (bolts at `speed`, `damage` off your shields), takes `hp` of your punch,
//   sends `drones` pirates out; a stand-in hulk is `size` across
// createDerelictGun({ at, size, rand }) → { at, size, hp, phase, step(dt, you)
//   → shots, hit(n) → whether that hit downed it }: `phase` 'waking', then
//   'awake', then 'down' at 0 hp; `you` { at, vel } ([x, y, z] each) or null;
//   a shot { from, dir, to }: from its hull toward you, led onto where you'll
//   be (targeting's intercept; straight at you when there's no meeting)
// derelictStandIn(ship, rand, solids = []) → { at, size } | null: a hulk
//   900 ahead along the 3D nose (and off it a little after the first try),
//   clear of every solid by its size; from eight tries

import { sectorAt, sectorKey } from '../../../lib/space/address.js';
import { KINDS, THING_KINDS, bodiesAt, clearOfKeepOuts, gargantuanKeeps, rowAt, rowSolids, thingRow } from '../../expanse/shared/gen';
import { clearance, noseFrame } from '../lanes';
import { isPlaceId } from '../places/ids';
import { headingTo } from '../ship';
import { SIDES } from '../sides';
import { intercept } from '../targeting';

export const WAYLAY = Object.freeze({ short: Object.freeze([1500, 6000]), most: 0.6, clear: 40, near: 8000, tries: 8, base: 0.08, pirates: 0.3 });
export const SMUGGLER = Object.freeze({ ahead: Object.freeze([70, 120]), speed: 1.8, police: Object.freeze([2, 3]), away: 900 });
export const BATTLE = Object.freeze({ ahead: Object.freeze([500, 1000]), apart: 160, size: Object.freeze([4, 5]), pick: 2 });
export const DERELICT = Object.freeze({ wake: 3, range: 700, fire: Object.freeze([1.6, 2.6]), speed: 90, damage: 6, hp: 30, drones: 2, size: Object.freeze([60, 140]) });
const TRIES = 8;
const WIDE = 4; // (laneNear's 18 to 48 out to each side, four times)
const BATTLE_CLEAR = 60; // (a fight goes round in a ring 26 across, and its freighter jumps away within 6 of anything solid)
const BATTLE_ORDER = ['starwars', 'rickmorty', 'breakingbad'];
const STAND_IN = 900; // (a hulk stood in, this far ahead)
const HULL = 0.4; // (of its size: where its guns are, off its middle toward you)
const NONE = Object.freeze([]);

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const between = (rand, [lo, hi]) => lo + Math.floor(rand() * (hi - lo + 1));

export function waylayChance({ hazard = null, heat = 0, arriving = false, calm = false } = {}) {
  if (arriving || calm) return 0;
  return (hazard === 'pirates' ? WAYLAY.pirates : WAYLAY.base) * (1 + Math.min(Math.max(0, heat), 6) / 6);
}

export function waylayPark(from, park, rand, { bodies = [], outs, key = null } = {}) {
  const to = [park.x, park.y ?? 0, park.z];
  const whole = far(from, to);
  if (!(whole >= 3 * WAYLAY.short[0])) return null;
  const back = to.map((c, k) => (from[k] - c) / whole);
  const most = Math.min(WAYLAY.short[1], WAYLAY.most * whole);
  const heading = headingTo(-back[0], -back[2]);
  for (let i = 0; i < WAYLAY.tries; i++) {
    const d = WAYLAY.short[0] + rand() * (most - WAYLAY.short[0]);
    const p = to.map((c, k) => c + back[k] * d);
    if (key !== null && sectorKey(...sectorAt(p[0], p[1], p[2])) !== key) continue;
    if (!clearOfKeepOuts(p, WAYLAY.clear, outs)) continue;
    if (bodies.some((b) => far(p, b.at) <= b.r + WAYLAY.clear)) continue;
    return { x: p[0], y: p[1], z: p[2], heading };
  }
  return null;
}

export function bodiesOf(sector, t, at, near = WAYLAY.near) {
  const out = [];
  const take = (c, r) => {
    if (far(c, at) - r <= near) out.push({ at: c, r });
  };
  for (const system of sector?.systems ?? []) {
    if (far(system.at, at) - (system.reach ?? 0) > near) continue;
    for (const b of bodiesAt(system, t)) take(b.at, b.r);
  }
  for (const st of sector?.stations ?? []) take(st.at, st.size);
  for (const [list, rows] of Object.entries(sector?.extras ?? {})) {
    for (const row of rows) {
      const parts = row.gargantuan || list === 'gargantuan' ? gargantuanKeeps(row) : rowSolids(row, rowAt(row, t));
      for (const s of parts) take(s.at, s.r);
    }
  }
  for (const w of sector?.wonders ?? []) if (w.kind !== 'nebula') take(w.at, w.size);
  // (the lattice: a row made only for a thing whose body comes within near)
  const th = sector?.things;
  const o = sector?.origin;
  for (let i = 0; i < (th?.count ?? 0); i++) {
    const body = KINDS[THING_KINDS[th.kind[i]].kind]?.body;
    if (body == null) continue;
    const d = Math.hypot(o[0] + th.at[i * 3] - at[0], o[1] + th.at[i * 3 + 1] - at[1], o[2] + th.at[i * 3 + 2] - at[2]);
    if (d - body * th.size[i] > near) continue;
    for (const s of rowSolids(thingRow(sector, i))) take(s.at, s.r);
  }
  return out;
}

export const canWaylay = (j, { then = null, arriving = false } = {}) => Boolean(j) && isPlaceId(j.id) && !then && !arriving;

export function smugglerLane(ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  const at = [ship.x, ship.y ?? 0, ship.z];
  const point = (along, side, rise) => at.map((c, k) => c + f[k] * along + r[k] * side + u[k] * rise);
  for (let i = 0; i < TRIES; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const ahead = SMUGGLER.ahead[0] + rand() * (SMUGGLER.ahead[1] - SMUGGLER.ahead[0]);
    const off = WIDE * (18 + rand() * 30);
    const rise = (rand() - 0.5) * 16;
    // (in from far out on one side, a little further ahead, bowing on across the nose and out the other side)
    const pts = [point(ahead + 0.3 * off, side * off, rise), point(ahead + 10, 0, rise), point(ahead - 0.3 * off, -side * off, rise + (rand() - 0.5) * 6)];
    if (clearance(pts, solids) > 2) return pts;
  }
  return null;
}

export function smugglerEnd({ runner = 'alive', police = 0 } = {}) {
  if (runner === 'down') return 'caught';
  if (runner === 'away' || police <= 0) return 'escaped';
  return null;
}

const sideOf = (s) => (typeof s === 'string' ? (SIDES[s] ?? null) : (s ?? null));

export function battleSides(crewSide, holderSide = null) {
  const a = sideOf(holderSide) ?? sideOf(crewSide);
  if (!a || !BATTLE_ORDER.includes(a.id)) return null;
  return [a, SIDES[BATTLE_ORDER[(BATTLE_ORDER.indexOf(a.id) + 1) % BATTLE_ORDER.length]]];
}

export function battlePlan(ship, rand, solids = [], [a, b]) {
  const { f, r } = noseFrame(ship);
  const from = [ship.x, ship.y ?? 0, ship.z];
  const clear = (p) => solids.every((o) => far(p, o.at) > o.r + BATTLE_CLEAR);
  const fight = (p, attackers, defenders) => ({ at: { x: p[0], y: p[1], z: p[2] }, heading: rand() * Math.PI * 2, faction: attackers.skirmish.faction, civil: defenders.skirmish.civil, escort: defenders.skirmish.escort, size: between(rand, BATTLE.size) });
  for (let i = 0; i < TRIES; i++) {
    const d = BATTLE.ahead[0] + rand() * (BATTLE.ahead[1] - BATTLE.ahead[0]);
    const at = from.map((c, k) => c + f[k] * d);
    const p1 = at.map((c, k) => c - r[k] * BATTLE.apart);
    const p2 = at.map((c, k) => c + r[k] * BATTLE.apart);
    if (clear(p1) && clear(p2)) return { at, one: fight(p1, a, b), two: fight(p2, b, a) };
  }
  return null;
}

export function battlePick({ one = 0, two = 0 } = {}) {
  if (one >= BATTLE.pick && one > two) return 'one';
  if (two >= BATTLE.pick && two > one) return 'two';
  return null;
}

export function createDerelictGun({ at, size, rand = Math.random }) {
  let clock = 0;
  let cool = 0; // (till its next shot, once it's awake: the first as it wakes)
  const gun = {
    at: [...at],
    size,
    hp: DERELICT.hp,
    phase: 'waking',
    step(dt, you = null) {
      if (gun.phase === 'down') return NONE;
      clock += dt;
      if (gun.phase === 'waking') {
        if (clock < DERELICT.wake) return NONE;
        gun.phase = 'awake';
      }
      cool -= dt;
      if (!you || cool > 0) return NONE;
      const d = far(you.at, gun.at);
      if (d > DERELICT.range || d < 1e-6) return NONE;
      cool = DERELICT.fire[0] + rand() * (DERELICT.fire[1] - DERELICT.fire[0]);
      const from = gun.at.map((c, k) => c + ((you.at[k] - c) / d) * HULL * size);
      const lead = intercept(from, DERELICT.speed, you.at, you.vel ?? [0, 0, 0]);
      const to = lead ? [lead.x, lead.y, lead.z] : [...you.at];
      const l = far(to, from) || 1;
      return [{ from, dir: to.map((c, k) => (c - from[k]) / l), to }];
    },
    hit(n = 1) {
      if (gun.phase === 'down') return false;
      gun.hp = Math.max(0, gun.hp - n);
      if (gun.hp > 0) return false;
      gun.phase = 'down';
      return true;
    },
  };
  return gun;
}

export function derelictStandIn(ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  const from = [ship.x, ship.y ?? 0, ship.z];
  for (let i = 0; i < TRIES; i++) {
    const size = DERELICT.size[0] + rand() * (DERELICT.size[1] - DERELICT.size[0]);
    const side = i ? (rand() - 0.5) * 4 * size : 0;
    const rise = i ? (rand() - 0.5) * size : 0;
    const at = from.map((c, k) => c + f[k] * STAND_IN + r[k] * side + u[k] * rise);
    if (solids.every((o) => far(at, o.at) > o.r + size)) return { at, size };
  }
  return null;
}
