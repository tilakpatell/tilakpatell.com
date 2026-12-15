import { describe, expect, it } from 'vitest';
import { CREWS } from './crews';
import { BUILT } from './shipModels';
import { ENGINES, FLAME_STYLES, HERO_ENGINES, MOUNTED_ENGINES, enginesFor } from './engines';
import { DRIVES, SHIPS, exhaustOf } from '../../lib/flight/exhaustSpec';

const FLYABLE = CREWS.map((c) => c.id);

describe('every ship’s exhaust', () => {
  it('gives every flyable hull its ports and an exhaust spec', () => {
    for (const kind of FLYABLE) {
      expect(SHIPS[kind], kind).toBeTruthy();
      expect(HERO_ENGINES[kind]?.length, kind).toBeGreaterThan(0);
      for (const e of HERO_ENGINES[kind]) {
        expect(e.at, kind).toHaveLength(3);
        expect(e.r, kind).toBeGreaterThan(0);
        // (on the hull: within half its length of its middle)
        for (const v of e.at) expect(Math.abs(v), kind).toBeLessThanOrEqual(BUILT / 2); // (the Star Destroyer's middle bell is at its stern's face)
      }
    }
    // (the models that take over measured their own: the X-wing's and the Falcon's; the cruiser's cans come with its model, the RV's are its own)
    for (const kind of ['xwing', 'falcon']) expect(MOUNTED_ENGINES[kind]?.length, kind).toBeGreaterThan(0);
  });

  it('gives every traffic and hunter kind with engines a spec, and a guess for the rest', () => {
    for (const [kind, list] of Object.entries(ENGINES)) {
      if (!list.length) continue; // (a balloon, a Meeseeks: no jets)
      expect(SHIPS[kind], kind).toBeTruthy();
      expect(SHIPS[kind].rim, kind).toBe(list[0].colour); // (one colour, the spec's and the ports')
    }
    expect(exhaustOf('a ship nobody listed')).toMatchObject({ drive: 'ion', rim: '#ffc080' });
    expect(enginesFor('a ship nobody listed', { x: 1, y: 1, z: 2 })).toHaveLength(1);
  });

  it('names every drive’s style as one the flames know, and its spool as real time', () => {
    for (const [name, d] of Object.entries(DRIVES)) {
      expect(FLAME_STYLES[d.style], name).toBeTruthy();
      expect(d.spool.up, name).toBeGreaterThanOrEqual(0.15);
      expect(d.spool.down, name).toBeGreaterThan(d.spool.up); // (a drive lights quicker than it dies)
    }
    for (const s of Object.values(SHIPS)) {
      expect(DRIVES[s.drive], s.screen).toBeTruthy();
      expect(s.screen.length, s.drive).toBeGreaterThan(20);
    }
  });

  it('spools a big ship slower than a fighter', () => {
    expect(exhaustOf('destroyer').spool.up).toBeGreaterThan(exhaustOf('tie').spool.up * 2);
    expect(exhaustOf('corvette').spool.down).toBeGreaterThan(exhaustOf('xwing').spool.down);
  });
});
