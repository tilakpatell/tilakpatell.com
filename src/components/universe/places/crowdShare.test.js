import { describe, expect, it } from 'vitest';
import { holds } from '../../../data/stationSizes';
import { KIND, LEVEL, PAD_CREW, SHARE, TRAVELLERS, WALK, atLevel, classOf, crowdOf, roomCount } from './crowdShare';
import { HOME_KINDS, homeInteriorOf } from './homePlan';
import { KINDS, SIZES, TYPE_ROOM, interiorOf } from './interior';

const room = (kind, w, d, more = {}) => ({ id: kind, kind, x: 0, z: 0, w, d, ...more });

describe('the share a room stands of what it holds, by what it is', () => {
  it('stands a hall a sixth of what its floor holds', () => {
    for (const k of ['concourse', 'atrium', 'promenade', 'market', 'exchange', 'embassy']) expect(classOf(k), k).toBe('hall');
    expect(roomCount(room('atrium', 32, 25.8))).toBe(Math.ceil(holds(32 * 25.8) / 6));
    expect(SHARE.hall).toBeCloseTo(1 / 6);
  });

  it('stands a garden, a gallery, a lobby and a hall of exhibits a tenth', () => {
    for (const k of ['garden', 'gallery', 'observation', 'lobby', 'screen', 'archive', 'stacks', 'rotunda', 'projectbay']) expect(classOf(k), k).toBe('quiet');
    expect(roomCount(room('garden', 18.6, 18.6))).toBe(Math.ceil(holds(18.6 * 18.6) / 10));
  });

  it('seats a bar and stands half as many again; a counter with no stools seats a person every 0.6 m of it', () => {
    expect(classOf('cantina')).toBe('bar');
    expect(roomCount(room('cantina', 20, 17), { seats: 22 })).toBe(33);
    expect(roomCount(room('bar', 8, 16), { counter: 6 })).toBe(15);
    expect(roomCount(room('bar', 8, 16), { seats: 4, counter: 6 })).toBe(Math.ceil((4 + 10) * 1.5));
  });

  it('stands a hangar its ground crew by its pads, four to a large and two to a small, and a few on their way', () => {
    expect(PAD_CREW).toEqual({ large: 4, small: 2 });
    expect(roomCount(room('bay', 72, 104), { pads: [{ r: 21 }, { r: 9 }, { r: 9 }] })).toBe(8 + TRAVELLERS);
    expect(roomCount(room('bay', 40, 28), { pads: [{ r: 9 }] })).toBe(2 + TRAVELLERS);
    // (never a crowd, however big its floor)
    expect(roomCount(room('bay', 200, 200), { pads: [{ r: 21 }] })).toBeLessThan(10);
  });

  it('stands a room of machines two or three who work there', () => {
    for (const k of ['servers', 'plant', 'vault', 'core']) {
      expect(classOf(k), k).toBe('machines');
      const n = roomCount(room(k, 30, 30));
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(3);
    }
  });

  it('stands a room of work one at each bench or console, else a fortieth, never under two', () => {
    expect(classOf('workshop')).toBe('work');
    expect(roomCount(room('comms', 32, 20), { works: 5 })).toBe(5);
    expect(roomCount(room('workshop', 16, 16))).toBe(Math.max(2, Math.ceil(holds(256) / 40)));
    expect(roomCount(room('print', 12, 14))).toBe(2);
  });

  it('counts a room of several decks by its decks', () => {
    const decks = room('atrium', 20, 20, { floors: [{ x: 0, z: 0, y: 0, w: 20, d: 20 }, { x: 0, z: -7, y: 4, w: 20, d: 6 }] });
    expect(roomCount(decks)).toBe(Math.ceil(holds(400 + 120) / 6));
  });

  it('knows every kind of room a home station or a generated one has', () => {
    for (const k of [...HOME_KINDS, ...KINDS, 'cantina', 'garden', 'promenade', 'projectbay', 'rotunda', 'study', 'stacks', 'vault', 'print', 'embassy', 'lounge', 'post', 'listening', 'core', 'den', 'plant']) expect(classOf(k), k).not.toBeNull();
    // (a station's own room is a room of work, but a frontier post's market, which is a hall)
    for (const k of Object.values(TYPE_ROOM)) expect(classOf(k), k).toBe(k === 'market' ? 'hall' : 'work');
    for (const id of ['home', 'projects', 'experience', 'resume', 'contact', 'terminal']) for (const r of homeInteriorOf(id).rooms) expect(classOf(r.kind), `${id} ${r.id} ${r.kind}`).not.toBeNull();
    expect(Object.keys(KIND).sort()).toEqual(['bar', 'hall', 'hangar', 'machines', 'quiet', 'work']);
  });

  it('stands nobody in a room it does not know, rather than guessing', () => {
    expect(classOf('nowhere')).toBeNull();
    expect(roomCount(room('nowhere', 50, 50))).toBe(0);
  });
});

describe('who walks', () => {
  it('walks a fifth of a hall, a tenth of a quiet hall, nobody in a bar but to the counter, and the hangar’s travellers', () => {
    expect(WALK.hall).toBeCloseTo(1 / 5);
    expect(WALK.quiet).toBeCloseTo(1 / 10);
    expect(WALK.bar).toBe(0);
    expect(WALK.hangar).toBe(TRAVELLERS);
  });
});

describe('a quality level cuts the count, never the crowd', () => {
  it('draws all of it on Ultra, and never under a third on Low', () => {
    expect(LEVEL.ultra).toBe(1);
    expect(LEVEL.low).toBeGreaterThanOrEqual(1 / 3);
    expect(LEVEL.low).toBeLessThan(LEVEL.mid);
    expect(LEVEL.mid).toBeLessThan(LEVEL.high);
    expect(LEVEL.high).toBeLessThan(LEVEL.ultra);
  });

  it('is never zero where Ultra is not, and never more than Ultra', () => {
    for (const level of Object.keys(LEVEL))
      for (let n = 0; n < 400; n++) {
        const k = atLevel(n, level);
        expect(k <= n, `${level} ${n}`).toBe(true);
        expect(k >= Math.ceil(n / 3), `${level} ${n}`).toBe(true);
        if (n > 0) expect(k, `${level} ${n}`).toBeGreaterThan(0);
      }
    expect(atLevel(0, 'ultra')).toBe(0);
    expect(atLevel(10, 'nonsense')).toBe(10);
  });
});

describe('a station’s crowd, room by room', () => {
  it('fills Home to the plan’s numbers', () => {
    const plan = homeInteriorOf('home');
    const c = crowdOf(plan, { seats: { cantina: 22 }, pads: { bay: [{ r: 21 }, { r: 9 }, { r: 9 }] } });
    expect(c.hall).toBe(60);
    expect(c.cantina).toBe(33);
    expect(c.bay).toBe(11);
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
  });

  it('stands somebody in every generated inside, of every family and skeleton', () => {
    for (const family of ['own', 'rm', 'sw'])
      for (const size of SIZES)
        for (const type of Object.keys(TYPE_ROOM)) {
          const plan = interiorOf({ seed: 7, type, family, size });
          const c = crowdOf(plan, { counters: { bar: 6 } });
          const total = Object.values(c).reduce((a, b) => a + b, 0);
          expect(total, `${family} ${size} ${type}`).toBeGreaterThan(40);
          for (const r of plan.rooms) expect(c[r.id], `${family} ${size} ${type} ${r.id}`).toBeGreaterThan(0);
        }
  });

  it('cuts a level’s count room by room', () => {
    const plan = homeInteriorOf('home');
    const ultra = crowdOf(plan);
    const low = crowdOf(plan, { level: 'low' });
    for (const id of Object.keys(ultra)) {
      expect(low[id]).toBe(atLevel(ultra[id], 'low'));
      if (ultra[id] > 0) expect(low[id]).toBeGreaterThan(0);
    }
  });
});
