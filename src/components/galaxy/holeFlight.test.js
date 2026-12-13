import { describe, expect, it } from 'vitest';
import { HELD, createHoleFlight } from './holeFlight';
import { holeOf } from './holes';
import { pullAt } from '../universe/shared/holes';

const shipAt = (x, y, z) => ({ x, y, z, heading: 0, speed: 0 });
const humming = () => {
  const heard = [];
  return { heard, hum: () => ({ set: (k) => heard.push(k), stop: () => heard.push('stop') }) };
};

describe('a galaxy black hole’s hold on the ship', () => {
  const maw = holeOf('maw');
  const [x, y, z] = maw.at;

  it('lets alone a ship out past its reach, and anywhere with no hole', () => {
    const f = createHoleFlight();
    const s = shipAt(x + maw.well.reach + 5, y, z);
    expect(f.step(s, 1 / 60)).toMatchObject({ ship: s, k: 0, fall: null, events: [] });
    f.set(maw);
    expect(f.step(s, 1 / 60)).toMatchObject({ ship: s, k: 0, fall: null, events: [] });
  });

  it('draws the ship in by the map’s own pull, humming and shaking, and says so once a visit', () => {
    const { heard, hum } = humming();
    const f = createHoleFlight({ hum });
    f.set(maw);
    const s = shipAt(x + maw.well.capture * 1.3, y, z);
    const g = pullAt(s.x, s.y, s.z, maw.well);
    const r = f.step(s, 0.1);
    expect(r.ship.x).toBeCloseTo(s.x + g.v[0] * 0.1, 9);
    expect(r.ship.z).toBeCloseTo(s.z + g.v[2] * 0.1, 9);
    expect(r.k).toBeCloseTo(g.k, 9);
    expect(g.k).toBeGreaterThan(HELD.said);
    expect(r.events).toEqual([{ type: 'event', id: 'maw' }]);
    expect(r.shake).toBeGreaterThan(0);
    expect(heard.at(-1)).toBeCloseTo(g.k, 9);
    expect(f.step(r.ship, 0.1).events).toEqual([]);
    // (a visit there again: said again)
    f.set(null);
    f.set(maw);
    expect(f.step(s, 0.1).events).toEqual([{ type: 'event', id: 'maw' }]);
    f.stop();
    expect(heard.at(-1)).toBe('stop');
  });

  it('has it past the point of no return: the fall, by its well', () => {
    const f = createHoleFlight();
    f.set(maw);
    const r = f.step(shipAt(x + maw.well.capture + 0.05, y, z), 0.1);
    expect(r.fall).toBe(maw.well);
  });

  it('lets it go torn loose as the map does, and flings it out', () => {
    const f = createHoleFlight();
    f.set(maw);
    // deep in its grip, then away fast
    let s = shipAt(x + maw.well.capture * 1.05, y, z);
    f.step(s, 1 / 30);
    let freed = null;
    let flung = 0;
    for (let i = 0; i < 400 && !freed; i++) {
      s = { ...s, x: s.x + 30 / 30 };
      const r = f.step(s, 1 / 30);
      freed = r.events.find((e) => e.type === 'breakFree') ?? null;
      if (freed) flung = f.step(r.ship, 1 / 30).ship.x - r.ship.x;
      else s = r.ship;
    }
    expect(freed?.kind).toBe('narrow');
    expect(flung).toBeGreaterThan(0);
  });

  it('pulls nothing mid-jump or crashed', () => {
    const f = createHoleFlight();
    f.set(maw);
    const s = shipAt(x + maw.well.capture * 1.3, y, z);
    expect(f.step(s, 0.1, { off: true })).toMatchObject({ ship: s, k: 0, fall: null, events: [] });
  });
});
