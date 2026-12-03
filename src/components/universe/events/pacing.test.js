// The spec's pace of things (section C): in ten minutes of free flight a
// pilot meets at least three different events, two big ones never land on
// top of each other, and on a phone (BUDGET.low: one event at once) never
// two at all. A hundred seeded flights play the director as the scene does
// on the strictest tier, over generated space built once: three in four
// round home, among the hand-made places, and one in four far out, where
// nothing is hand-made (spec C: every event can happen anywhere).
//
// What the scene does is mirrored, not imported: each event runs for a draw
// from its own `lasts`; the director is busy while one that `holds` runs,
// or while BUDGET.low.events run at all; a pick the scene's players would
// refuse for want of something round you goes back with `refused` and isn't
// counted. If this fails it's a finding about the numbers: tune `lasts`,
// the rows' weights, PACE or RETRY (director.js), never this test.

import { beforeAll, describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { UNIVERSE, fullSector, hash64, rngOf } from '../../expanse/shared/gen';
import { BUDGET } from '../budget';
import { nearestStar } from '../deep';
import { EVENTS, createDirector, withWhere, zoneOf } from '../director';
import { mapSectorOf } from '../layout';
import { regionAt } from '../regions';
import { sideAt } from '../sides';
import { createHere } from './holder';
import { ZONE, systemAt, whereFor, zonesAround } from './zones';

const CREWS = ['xwing', 'cruiser', 'rv'];
const DT = 0.5;
const EDGE = 1.5 * SECTOR; // a block of 27, from its middle to its faces
const FAR_BLOCK = [40, -7, 12]; // (a quarter of the starts fly out here)
// a flight turns back at its block's faces (a triangle wave), so it never
// leaves the built sectors for empty void
const fold = (v, mid) => {
  const u = (((v - mid + EDGE) % (4 * EDGE)) + 4 * EDGE) % (4 * EDGE);
  return mid + (u < 2 * EDGE ? u - EDGE : 3 * EDGE - u);
};
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let sectors;
beforeAll(() => {
  sectors = new Map();
  for (const [cx, cy, cz] of [[0, 0, 0], FAR_BLOCK]) {
    for (let sx = -1; sx <= 1; sx++) for (let sy = -1; sy <= 1; sy++) for (let sz = -1; sz <= 1; sz++) {
      const s = fullSector(UNIVERSE, cx + sx, cy + sy, cz + sz);
      sectors.set(s.id, s);
    }
  }
}, 120000); // (54 sectors: about 2 s here, more on a loaded machine; lane 2's density test gives its 27 a minute)

// what the scene's players refuse there for want of something round you
// (the trader's station, the derelict and the black hole the zones gate)
const refuses = (id, p, zones) => {
  const system = zones.some((z) => z.what === 'system' && z.gap <= ZONE.near);
  if (id === 'flare') return nearestStar(...p).dist > ZONE.near && !zones.some((z) => z.what === 'system' && apart(z.at, p) <= ZONE.near);
  if (id === 'remover') return true; // (only over a hand-made planet, which free flight never parks at)
  if (id === 'escort') return !regionAt(...p) && !system;
  return false;
};

// one free flight from start n, as the scene plays it on a phone
function flight(n) {
  const rng = rngOf(hash64('pacing', n));
  const crew = CREWS[n % 3];
  const mid = (n % 4 === 3 ? FAR_BLOCK : [0, 0, 0]).map((k) => k * SECTOR);
  const at = mid.map((m) => m + (rng() * 2 - 1) * 1.4 * SECTOR);
  const d = [rng() - 0.5, rng() - 0.5, rng() - 0.5];
  const l = Math.hypot(...d);
  const speed = n % 2 ? 12 : 300; // (the boost, or the pulse drive out in the open)
  const director = createDirector({ rand: rng });
  const here = createHere();
  const log = [];
  let running = [], zones = [], room = null;
  for (let t = 0; t < 600; t += DT) {
    const p = at.map((v, i) => fold(v + (d[i] / l) * speed * t, mid[i]));
    const ship = { x: p[0], y: p[1], z: p[2], speed };
    if (t % 30 === 0) {
      zones = zonesAround(sectors, p);
      room = here.update(zones.filter((z) => z.what === 'system'), p, { core: Boolean(regionAt(...p)) || mapSectorOf(...p) === 'rickmorty' });
    }
    running = running.filter((r) => r.until > t);
    const side = sideAt(crew, mapSectorOf(...p), room.holder);
    const zone = zoneOf(ship, { regionAt, systemAt: (x, y, z) => systemAt(zones, [x, y, z]) });
    const busy = running.some((r) => r.holds) || running.length >= BUDGET.low.events;
    const where = whereFor({ zones, ship, side });
    const id = director.update(DT, { side: withWhere(side, where), zone, busy, big: running.some((r) => r.big), travelling: speed > 40, hazard: room.system?.hazard ?? null, near: where.near });
    if (!id) continue;
    if (refuses(id, p, zones)) {
      director.refused(id);
      continue;
    }
    const e = EVENTS[id];
    const lasts = e.lasts[0] + rng() * (e.lasts[1] - e.lasts[0]);
    running.push({ id, until: t + lasts, holds: e.holds, big: e.big });
    log.push({ t, id, lasts, at: running.length });
  }
  return log;
}

describe('the pace of things, in ten minutes of free flight on a phone', () => {
  for (const k of [0, 1, 2, 3]) {
    it(`meets three different events from each of starts ${k * 25} to ${k * 25 + 24}, one at a time, never two big ones together`, () => {
      for (let n = k * 25; n < k * 25 + 25; n++) {
        const log = flight(n);
        expect(new Set(log.map((e) => e.id)).size, `start ${n}: ${log.map((e) => e.id)}`).toBeGreaterThanOrEqual(3);
        for (const e of log) expect(e.at, `start ${n}: ${e.id} at ${e.t}`).toBeLessThanOrEqual(BUDGET.low.events);
        let bigUntil = -Infinity;
        for (const e of log) {
          if (!EVENTS[e.id].big) continue;
          expect(e.t, `start ${n}: ${e.id} at ${e.t}`).toBeGreaterThanOrEqual(bigUntil);
          bigUntil = e.t + e.lasts;
        }
      }
    });
  }
});
