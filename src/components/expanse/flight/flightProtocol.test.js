import { describe, expect, it } from 'vitest';
import { worldKeyOf, APP_ID, RATES, ROOM, flightLimiter, netKeyOf, readBuilt, readGone, readHi, readHit, readPose, readShot, readEvent, writeEvent, writeHi, writePose, writeShot } from './flightProtocol';
import { NET_CELL, cellTag, parseTag } from '../../../lib/net/cells';
import { fullSector } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { PLANETS } from './planets';

const ship = { x: 1200.123, y: 310.456, z: -800.789, pitch: 0.25, yaw: 7, roll: -0.5, speed: 300.004, flags: 2 };

describe('the flight’s wire', () => {
  it('names the room by planet, and its rates are the spec’s six and the events’ (Pillar 4)', () => {
    expect(ROOM('hoth')).toBe('fly-v1:hoth');
    expect(APP_ID).toBe('tilakpatel-portfolio-flight');
    expect(RATES).toEqual({ pose: [20, 30], shot: [10, 12], hit: [10, 12], built: [1, 3], gone: [1, 3], hi: [1, 4], event: [0.5, 3] });
    const l = flightLimiter();
    let n = 0;
    for (let i = 0; i < 10; i++) n += l.allow('built', 0) ? 1 : 0;
    expect(n).toBe(3);
    expect(l.allow('ally', 0)).toBe(false); // (nothing the flight doesn't say)
  });

  it('a pose round-trips, rounded and wrapped, with the tag of its cell', () => {
    const out = writePose(ship);
    expect(out).toEqual([1200.12, 310.46, -800.79, 0.25, Math.round((7 - 2 * Math.PI) * 100) / 100, -0.5, 300, 2]);
    expect(readPose(out, 'hoth/0,-1')).toEqual({ x: 1200.12, y: 310.46, z: -800.79, pitch: 0.25, yaw: out[4], roll: -0.5, speed: 300, flags: 2 });
  });

  it('a pose with a number that isn’t one, or too short, or no tag, is nothing', () => {
    const out = writePose(ship);
    for (let i = 0; i < 7; i++) {
      const bad = [...out];
      bad[i] = i % 2 ? NaN : 'x';
      expect(readPose(bad, 'hoth/0,-1')).toBeNull();
    }
    expect(readPose([...out.slice(0, 7), Infinity], 'hoth/0,-1')).toBeNull();
    expect(readPose(out.slice(0, 7), 'hoth/0,-1')).toBeNull();
    expect(readPose(out, null)).toBeNull();
    expect(readPose(out, 'hoth')).toBeNull();
    expect(readPose({ 0: 1 }, 'hoth/0,0')).toBeNull();
  });

  it('a pose with NaN or Infinity in any slot, or tagged for another planet, is nothing', () => {
    const out = writePose(ship);
    for (let i = 0; i < 8; i++)
      for (const bad of [NaN, Infinity, -Infinity]) {
        const p = [...out];
        p[i] = bad;
        expect(readPose(p, 'hoth/0,-1', 'hoth')).toBeNull();
      }
    expect(readPose(out, 'hoth/0,-1', 'hoth')).not.toBeNull();
    expect(readPose(out, 'endor/0,-1', 'hoth')).toBeNull();
  });

  it('a pose’s speed is clamped, and its flags a byte', () => {
    expect(readPose([0, 0, 0, 0, 0, 0, 9000, 2], 'hoth/0,0').speed).toBe(400);
    expect(readPose([0, 0, 0, 0, 0, 0, -50, 2], 'hoth/0,0').speed).toBe(0);
    expect(readPose([0, 0, 0, 0, 0, 0, 0, 9999], 'hoth/0,0').flags).toBe(255);
  });

  it('a pose far from the cell its tag names is a tag lie, and dropped', () => {
    expect(readPose([5000, 0, 5000, 0, 0, 0, 100, 0], 'hoth/0,0')).toBeNull(); // (5 km out)
    expect(readPose([5000, 0, 5000, 0, 0, 0, 100, 0], 'hoth/2,2')).not.toBeNull();
    // (a pilot just over the edge, before their tag's caught up, is let be)
    expect(readPose([NET_CELL + 100, 0, 10, 0, 0, 0, 300, 0], 'hoth/0,0')).not.toBeNull();
  });

  it('round-trips a pilot on the far side of a fixed Astra chart', () => {
    const x = 14766901;
    const z = -7943912;
    const tag = cellTag(netKeyOf('u1:mw:2049:3'), `${Math.floor(x / NET_CELL)},${Math.floor(z / NET_CELL)}`);
    expect(readPose(writePose({ ...ship, x, z }), tag)).toMatchObject({ x, z });
    expect(readPose(writePose({ ...ship, x, z }), 'u1_mw_2049_3/0,0')).toBeNull();
  });

  it('a hello is a cleaned name and a ship kind, or a pilot and none', () => {
    expect(readHi(writeHi({ name: 'Han', kind: 'xwing' }))).toEqual({ name: 'Han', kind: 'xwing' });
    expect(readHi({ n: 7, k: '<script>' })).toEqual({ name: 'Pilot', kind: null });
    expect(readHi(null)).toBeNull();
    expect(readHi([1])).toBeNull();
  });

  it('a shot round-trips, and one too fast or far from its pilot is nothing', () => {
    const out = writeShot({ x: 1, y: 2, z: 3 }, [400, 0, 0.0001]);
    expect(readShot(out)).toEqual({ p: [1, 2, 3], v: [400, 0, 0] });
    expect(readShot([1, 2, 3, 400, NaN, 0])).toBeNull();
    expect(readShot([1, 2, 3, 9000, 0, 0])).toBeNull();
    expect(readShot([1, 2, 3])).toBeNull();
    const from = { x: 0, y: 0, z: 0, speed: 300 };
    expect(readShot([50, 0, 0, 400, 0, 0], from)).not.toBeNull();
    expect(readShot([500, 0, 0, 400, 0, 0], from)).toBeNull();
  });

  it('a hit is clamped to 30, and nothing at all is no hit', () => {
    expect(readHit({ d: 10 })).toBe(10);
    expect(readHit({ d: 999 })).toBe(30);
    expect(readHit({ d: 0 })).toBeNull();
    expect(readHit({ d: 'x' })).toBeNull();
    expect(readHit(null)).toBeNull();
  });

  it('a built or a gone names a uuid (and a built its cell), else it’s nothing', () => {
    const id = '0b6f3a52-9a4e-4b8e-8f1c-2d7a9e5c1b34';
    expect(readBuilt({ id, cell: 'hoth/0,-1' })).toEqual({ id, cell: 'hoth/0,-1' });
    expect(readBuilt({ id: 'turret-1', cell: 'hoth/0,0' })).toBeNull();
    expect(readBuilt({ id, cell: 'nowhere' })).toBeNull();
    expect(readBuilt(null)).toBeNull();
    expect(readGone({ id: id.toUpperCase() })).toEqual({ id });
    expect(readGone({ id: 'x' })).toBeNull();
    expect(readGone(undefined)).toBeNull();
  });
});

describe('the flight’s events on the wire', () => {
  const known = new Set(['blizzard', 'purge']);
  const ev = { id: '1790000000:blizzard:3,-2', kind: 'blizzard', at: [6400.123, -3000], t: 12.345, seed: 77 };

  it('goes out and comes back as it was', () => {
    expect(readEvent(writeEvent(ev), known)).toEqual({ id: ev.id, kind: 'blizzard', at: [6400.12, -3000], t: 12.35, seed: 77 });
    expect(readEvent(writeEvent({ ...ev, id: '1790000000:purge:day1491', kind: 'purge' }), known)).toMatchObject({ kind: 'purge' });
  });

  it('is believed only with a known kind and a sound shape', () => {
    const w = writeEvent(ev);
    expect(readEvent({ ...w, kind: 'eruption', id: '1790000000:eruption:3,-2' }, known)).toBe(null);
    expect(readEvent({ ...w, kind: 'purge' }, known)).toBe(null); // (its id names another kind)
    expect(readEvent({ ...w, id: 'x'.repeat(30) }, known)).toBe(null);
    expect(readEvent({ ...w, at: [NaN, 0] }, known)).toBe(null);
    expect(readEvent({ ...w, at: 'here' }, known)).toBe(null);
    expect(readEvent({ ...w, t: 999 }, known)).toBe(null);
    expect(readEvent({ ...w, t: -1 }, known)).toMatchObject({ t: 0 });
    expect(readEvent({ ...w, seed: 1.5 }, known)).toBe(null);
    expect(readEvent([1, 2], known)).toBe(null);
    expect(readEvent(null, known)).toBe(null);
  });

  it('is rated at one every two seconds, three at once', () => {
    expect(RATES.event).toEqual([0.5, 3]);
  });
});

describe('the room’s name', () => {
  // generated planets and moons of a layer, as the generator names them, `n` at most
  const idsOf = (sx, sy, sz, n) => fullSector(UNIVERSE, sx, sy, sz).systems.flatMap((s) => s.planets.flatMap((p) => [p.id, ...(p.moonList ?? []).map((m) => m.id)])).slice(0, n);

  it('names a room by its planet and chart, in tags the cells read', () => {
    const named = PLANETS.filter((p) => !p.id.startsWith('e:'));
    expect(named).toHaveLength(37);
    for (const p of named) expect(netKeyOf(p.id)).toBe(p.id);
    expect(ROOM(netKeyOf('hoth'))).toBe('fly-v1:hoth');
    expect(netKeyOf('e:1,0:0:1')).toBe('e_1c0_0_1');
    expect(netKeyOf('E:1,0:0:1', '4,7')).toBe('e_1c0_0_1_k4c7');

    // (the thirteen, and 200 more: the first layer's own after them)
    const ids = [...new Set([...PLANETS.slice(37).map((p) => p.id), ...idsOf(1, 0, 0, 113), ...idsOf(2, 1, -3, 100)].map((id) => id.toLowerCase()))];
    // Old addresses beyond a smaller Astra system alias its first worlds.
    expect(ids).toHaveLength(216);
    const keys = [];
    ids.push('u1:mw:2049:3', 'u1:mw:2049:3:0');
    for (const [id, chart] of [...ids.flatMap((id) => [[id, null], [id, '4,7']]), ['e:-999999,-999999,-999999:9999:99:9', '99,99']]) {
      const k = netKeyOf(id, chart);
      expect(k.length, k).toBeLessThanOrEqual(64);
      expect(parseTag(cellTag(k, '3,-2')), `${id} ${chart}`).toEqual({ planetId: k, cx: 3, cz: -2 });
      keys.push(k);
    }
    expect(new Set(keys).size).toBe(keys.length);
    for (const id of ids.slice(0, 20)) {
      expect(netKeyOf(id, '4,7')).not.toBe(netKeyOf(id, '4,8'));
      expect(netKeyOf(id, '4,7')).not.toBe(netKeyOf(id));
      // (either case is the one place)
      expect(netKeyOf(id.toUpperCase(), '4,7')).toBe(netKeyOf(id.toLowerCase(), '4,7'));
    }
  });
});

describe('the one name of a ground', () => {
  it('is the same for an old id, an old id wrapped onto it and its own Astra address', async () => {
    const { planetSpecOf } = await import('./planets');
    // (Astra's system holds four planets where the old one held seven: slot 4 wraps onto slot 0, 5 onto 1)
    const keys = ['e:1,0:0:1', 'E:1,0:0:5', 'u1:mw:2049:1'].map((id) => worldKeyOf(planetSpecOf(id)));
    expect(new Set(keys)).toEqual(new Set(['e:1,0:0:1']));
    expect(worldKeyOf(planetSpecOf('e:1,0:0:0'))).toBe(worldKeyOf(planetSpecOf('e:1,0:0:4')));
    expect(worldKeyOf(planetSpecOf('e:1,0:0:0'))).not.toBe(keys[0]);
  });

  it('is a named world’s own id, and nothing for no spec', async () => {
    const { planetSpecOf } = await import('./planets');
    expect(worldKeyOf(planetSpecOf('hoth'))).toBe('hoth');
    expect(worldKeyOf(null)).toBeNull();
  });
});
