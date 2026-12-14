// Gathering cargo with the ship, put together for the scene: the loose
// pieces (drift.js) and their drawing (draw.js), the hold's stow that breaks a
// press's goods loose (work.js), the guns chipping ore off a rock (rocks.js),
// what a ship shot down sheds, and the hold's gauge on the flight HUD
// (gauge.js). Nothing is stepped or drawn while nothing is loose; the rocks
// round the ship are looked at only while the guns are firing; the gauge is
// read four times a second and written only when what it shows changes.
//
// createCargo({ group, prepare, tier, shown, market, crew, room, areaOf, sectors, work, gauge, burst, mk, reduced, spaceT, find }) → {
//   stow: work.js's stow (things/index.js's `stow`),
//   step(dt, { ship, pull, show, t, band }): the pieces moved and drawn, what reaches the ship taken
//     into the hold, the gauge written; pull: whether the tractor works (flying by hand or the
//     autopilot, slower than DRIFT.pullBelow); show: whether the gauge is up (flying, a hold); band: the
//     mined-out moon whose tailings the ship is in (things/index.js's band()), its dust drawn round it
//   hit(from, to) → { at, normal, size } | null: a shot's way against the rocks round the ship; every
//     ROCKS.hits a rock takes, a piece breaks off (things/index.js's work: the same press as E)
//   wreck(at, key): a ship shot down sheds what dropOf(key) says, round where it went
//   gauge(show): the gauge written now, for the hold changed outside a step (a fight's aid used from
//     the menu, market/aids.js), so it says the new count at once
//   jettison(ship) → the line said: the cheapest lot no contract wants, spilt behind the ship (jettison.js);
//   loose() → pieces loose; warm(prepare): its shaders made (the scene's warm, once it has one); debug: { drift, spill(goods, at), draws(), dust() → { shown, lit, ring }, chips() → the rocks with chips }, dispose() }
//   market(), crew(), room(): thunks; sectors() → the loaded sectors; work(target, from) → the line
//   said for a press at a target (things/index.js's work); gauge() → the gauge's element or null;
//   shown() → how many of a field's rocks the tier draws (universe/budget.js's thingKinds.rocks), all hit-tested;
//   burst(at, out): the scene's puff where a press breaks something loose; mk() → the ship's tier
//   (work.js's mkOf of state.tiers: tier above is the drawing's, not the ship's)

import { KINDS, THING_KINDS, moonAt, thingRow } from '../../expanse/shared/gen';
import { HEAL_EVERY, createHeal } from './heal';
import { inRing, ringFrame } from './rigs';
import { soundOn } from '../../../lib/audio';
import { goodName } from '../market/goods';
import { CARGO } from '../words';
import { actionOf } from '../things/rules';
import { DUST_BOX, createDriftDraw } from './draw';
import { DRIFT, createDrift } from './drift';
import { gaugeOf } from './gauge';
import { pickLot, why } from './jettison';
import { createCargoSound } from './sound';
import { ROCKS, fieldRocksAt } from './rocks';
import { buildRockGrid, gridHit } from './rockGrid';
import { OUTER, outerOf, shapeHit } from './rockShape';
import { createWork, dropOf } from './work';

const LOOK = 0.5; // (seconds the rocks round the ship are kept for, while the guns fire)
const GAUGE_EVERY = 0.25;
const MINED = new Set(THING_KINDS.map((k, i) => (actionOf(k.kind)?.verb === 'mine' ? i : -1)).filter((i) => i >= 0));

export function createCargo({ group, prepare = null, tier = 'mid', shown = () => ROCKS.shown, market, crew, room, areaOf, sectors, work, gauge = () => null, burst = null, mk = () => 1, reduced = false, spaceT = () => 0, find = () => null }) {
  const drift = createDrift();
  const draw = createDriftDraw(group, { prepare, tier, reduced });
  let shipWas = null; // (where the ship was last step: its velocity, for the dust's trail)
  const sound = createCargoSound({ on: soundOn });
  const kit = createWork({ market, crew, room, areaOf, mk, puff: (at, toward) => burst?.(at, toward), spill: (o) => (burst?.(o.at, o.toward), o.rocky && draw.chip({ at: o.at, out: o.toward, size: o.size, id: o.id }), sound.play('loose', clock), drift.spill(o)) });
  let drawn = false;
  let dusty = false; // (something drawn last frame: one more update hides it)
  let ringNow = null; // (the ring the dust was last laid in, for the checks: debug.dust())
  let last = null;
  let lastAt = -Infinity;
  let gaugeT = 0;
  // (a rock's chips cleared when its rest ends, looked at every few seconds: heal.js)
  const heal = createHeal((id) => Boolean(market()?.isEmpty?.(id)));
  let healT = HEAL_EVERY;
  let gaugeKey = null;
  let gaugeEl = null; // (the element written last: a new one, as the HUD's made again, is written whole)
  let clock = 0;

  // (the geometry a field's rocks are drawn with now: the stone at the low tier, Meshy's model fitted to it above,
  // things/drawers.js's part, found by its mesh's name and kept while it's in the scene)
  const DRAWN = { field: 'things:field:rocks', icefield: 'things:icefield:shards' };
  const meshes = {};
  const drawnGeometry = (kind) => {
    let m = meshes[kind];
    if (!m?.parent) m = meshes[kind] = find(DRAWN[kind]) ?? null;
    return m?.geometry ?? null;
  };
  // ── the rocks round the ship, for the guns ──
  let rocks = [];
  let grid = null;
  let rocksAt = -Infinity;
  let rocksFrom = null;
  const look = (ship) => {
    rocks = [];
    for (const s of sectors()) {
      const o = s.origin;
      if (Math.max(Math.abs(ship[0] - o[0]), Math.abs(ship[1] - o[1]), Math.abs(ship[2] - o[2])) > 62000) continue;
      for (const kind of ['field', 'icefield']) {
        // (its drawn mesh looked for only once a field of its kind is in range: none near, none is drawn, and
        // looking would walk the whole scene for nothing every half second the guns fire)
        let geometry;
        let outer;
        for (const row of s.extras?.[kind] ?? []) {
          if (Math.hypot(row.at[0] - ship[0], row.at[1] - ship[1], row.at[2] - ship[2]) > row.size * 1.1 + ROCKS.range) continue;
          if (geometry === undefined) {
            geometry = drawnGeometry(kind);
            outer = geometry ? outerOf(geometry) : OUTER[kind];
          }
          for (const r of fieldRocksAt(row, shown())) rocks.push({ ...r, shape: kind, geometry, out: r.drawn * outer, target: { kind, id: row.id, row, sector: s } });
        }
      }
      const th = s.things;
      for (let i = 0; i < (th?.count ?? 0); i++) {
        if (!MINED.has(th.kind[i])) continue;
        const at = [o[0] + th.at[i * 3], o[1] + th.at[i * 3 + 1], o[2] + th.at[i * 3 + 2]];
        const r = th.size[i] * KINDS[THING_KINDS[th.kind[i]].kind].body; // (its solid, as nearThings.js draws it: a shot meets it inside its lumps' furthest)
        if (Math.hypot(at[0] - ship[0], at[1] - ship[1], at[2] - ship[2]) - r > ROCKS.range) continue;
        // (its row only when it's hit: made from the sector, as things/index.js's look does)
        const kind = THING_KINDS[th.kind[i]].kind;
        // (drawn within that ball, turning: the shot meets the face it's drawn with, expanse/shared/loneShape.js)
        rocks.push({ k: 0, at, r, drawn: r, lone: true, shape: kind, out: r * OUTER[kind], target: { kind, sector: s, i, row: null, id: null } });
      }
    }
  };
  // (a shot through a rock's outer ball meets it where it's drawn, at the shared clock it's turned by)
  const narrow = (r, from, u, far) => shapeHit(r, from, u, far, spaceT());
  const cracks = new Map(); // (each rock's hits since its last piece, and when that piece broke)

  const accept = (p) => {
    const m = market();
    const c = crew();
    if (!m || !c) return false;
    const got = m.hold(c, room()).add(p.good, 1, p.from ?? undefined);
    if (!got) return false;
    if (last && last.good === p.good && clock - lastAt < 1.2) last = { good: p.good, n: last.n + 1 };
    else last = { good: p.good, n: 1 };
    lastAt = clock;
    return true;
  };

  const writeGauge = (show, now) => {
    const m = market();
    const c = crew();
    const el = gauge();
    if (!el) return;
    const hold = show && m && c ? m.hold(c, room()) : null;
    const g = hold ? gaugeOf({ used: hold.used, room: hold.room, last: last && { name: goodName(last.good, last.n), n: last.n }, lastAt, now, loose: drift.pieces.filter((p) => p.held).length }) : { show: false, key: 'none' };
    if (g.key === gaugeKey && el === gaugeEl) return;
    gaugeKey = g.key;
    gaugeEl = el;
    el.hidden = !g.show;
    if (!g.show) return;
    el.dataset.level = g.level;
    el.toggleAttribute('data-goods', hold.used > 0); // (its Jettison shows with something to jettison)
    el.style.setProperty('--fill', g.fill.toFixed(3));
    const count = el.querySelector('.universe-cargo-count');
    const line = el.querySelector('.universe-cargo-line');
    const bar = el.querySelector('[role="meter"]');
    if (count) count.textContent = g.count;
    if (line) line.textContent = g.line;
    if (bar) {
      bar.setAttribute('aria-valuenow', String(hold.used));
      bar.setAttribute('aria-valuemax', String(hold.room));
    }
  };

  return {
    stow: kit.stow,
    step(dt, { ship = null, pull = false, show = false, t = 0, band = null, spaceT = null } = {}) {
      clock += dt;
      healT -= dt;
      if (healT <= 0) {
        healT = HEAL_EVERY;
        for (const id of heal.see(draw.chipIds())) draw.heal(id);
      }
      // (by a mined-out moon's ring of tailings, within the dust's reach of it: its dust, in the ring, turning with
      // the moon, where it is by the clock it's drawn by: rigs.js's ringFrame; out of it, gone, one write)
      const ring = (ringNow = band?.moon && band.planet && ship && Number.isFinite(spaceT) ? ringFrame(band.moon, moonAt(band.moon, band.planet, spaceT), spaceT) : null);
      if (ring && inRing(ring, [ship.x, ship.y, ship.z], Math.min(DUST_BOX, Math.max(6, band.r * 1.2)) / 2)) draw.dust(ship, band.r, ring, shipWas && dt > 0 ? [(ship.x - shipWas[0]) / dt, (ship.y - shipWas[1]) / dt, (ship.z - shipWas[2]) / dt] : null), (dusty = true);
      else if (dusty) draw.dust(null), (dusty = false);
      shipWas = ship ? [ship.x, ship.y, ship.z] : null;
      if (drift.count) {
        const r = drift.step(dt, ship, { accept, pull });
        // (the sounds of it: the beam taking a piece, a piece aboard, the hold refusing one; cues.js spaces them)
        for (const p of drift.pieces)
          if (p.held && !p.heard) {
            p.heard = true;
            sound.play('tractor', clock);
          }
        if (r.taken.length) sound.play('aboard', clock);
        if (r.refused) sound.play('full', clock);
        draw.update(drift.pieces, t, ship);
        drawn = true;
      } else if (drawn) {
        draw.update(drift.pieces, t);
        drawn = false;
      }
      gaugeT -= dt;
      if (gaugeT <= 0 || (last && lastAt === clock)) {
        gaugeT = GAUGE_EVERY;
        writeGauge(show, clock);
      }
    },
    hit(from, to) {
      const ship = [from.x ?? from[0], from.y ?? from[1], from.z ?? from[2]];
      // (looked again every half second while shooting, or once the ship has moved far)
      if (clock - rocksAt > LOOK || !rocksFrom || Math.hypot(ship[0] - rocksFrom[0], ship[1] - rocksFrom[1], ship[2] - rocksFrom[2]) > ROCKS.range / 4) {
        look(ship);
        // (filed in a grid by their outer balls, made again with the list: a bolt tries the rocks along its way)
        grid = rocks.length ? buildRockGrid(rocks, { narrow: true }) : null;
        rocksAt = clock;
        rocksFrom = ship;
      }
      if (!rocks.length) return null;
      const h = gridHit(grid, ship, [to.x ?? to[0], to.y ?? to[1], to.z ?? to[2]], narrow);
      if (!h) return null;
      const tg = h.target;
      if (!tg.row) {
        tg.row = thingRow(tg.sector, tg.i);
        tg.id = tg.row.id;
      }
      const key = `${tg.id}:${h.k}`;
      const c = cracks.get(key) ?? { n: 0, at: -Infinity };
      c.n += 1;
      cracks.set(key, c);
      if (cracks.size > 256) cracks.delete(cracks.keys().next().value);
      let broke = null;
      if (c.n >= ROCKS.hits && clock - c.at > ROCKS.cool) {
        c.n = 0;
        c.at = clock;
        // (broken loose at the rock's skin where the shot met it, thrown back toward the gun)
        broke = work({ kind: tg.kind, id: tg.id, row: tg.row, sector: tg.sector, i: tg.i, rock: { at: h.at, r: h.r } }, h.point.map((v, a) => v + h.normal[a] * 4));
      }
      return { at: h.point, normal: h.normal, size: Math.min(1.2, h.r * 0.05), broke };
    },
    // jettison in flight: the cheapest lot not promised to a contract (jettison.js), out of the hold with
    // where it came from, spilt behind the ship as pieces it won't take back till it's been away from them;
    // ship: { x, y, z, heading }. → the line to say
    jettison(ship) {
      const m = market();
      const c = crew();
      if (!m || !c || !ship) return null;
      const hold = m.hold(c, room());
      const jobs = m.jobs?.() ?? [];
      const lot = pickLot(hold.lots, jobs);
      if (!lot) return why(hold.lots, jobs) === 'contract' ? CARGO.dumpContract : CARGO.dumpNone;
      const out = hold.remove(lot.good, lot.n);
      const n = out.reduce((k, l) => k + l.n, 0);
      if (!n) return CARGO.dumpNone;
      // (behind: the way the nose isn't, a little below, so it's seen going)
      const back = [Math.sin(ship.heading ?? 0), -0.15, Math.cos(ship.heading ?? 0)];
      const at = [ship.x + back[0] * 0.5, ship.y + back[1] * 0.5, ship.z + back[2] * 0.5];
      for (const l of out) drift.spill({ at, goods: [{ good: l.good, n: l.n }], from: l.from, seed: `dump:${clock}:${l.good}`, toward: back, speed: DRIFT.spill * 1.2, cast: true });
      sound.play('dump', clock);
      gaugeT = 0; // (the gauge says it at once)
      return CARGO.dumped(n, goodName(lot.good, n).toLowerCase());
    },
    wreck(at, key) {
      const goods = dropOf(key);
      if (!goods.length || !at) return;
      const p = Array.isArray(at) ? at : [at.x, at.y, at.z];
      drift.spill({ at: p, goods, seed: `wreck:${key}`, speed: DRIFT.spill * 1.4 });
    },
    gauge(show) {
      gaugeT = GAUGE_EVERY;
      writeGauge(show, clock);
    },
    loose: () => drift.count,
    warm: (prepare) => draw.warm(prepare),
    debug: {
      cues: () => sound.counts(),
      drift,
      spill: (goods, at, toward = null) => drift.spill({ at, goods, seed: `debug:${drift.count}:${at.join(',')}`, toward }),
      draws: () => draw.draws(),
      dust: () => ({ ...draw.dustNow(), ring: ringNow }),
      chips: () => draw.chipIds(),
      rocks: () => rocks.length,
    },
    dispose() {
      drift.clear();
      draw.dispose();
    },
  };
}
