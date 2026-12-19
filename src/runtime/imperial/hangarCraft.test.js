import { describe, expect, it } from 'vitest';
import { HULLS } from '../../data/hulls';
import { BERTHS, berthsOf, solidAt } from './berths';
import { BERTH_ASSIGNMENTS, CRAFT, MARGIN, berthNear, berthPrompt, buildHangarBerths, footprintOf, mayLaunch, solidAtCraft } from './hangarCraft';

// a point `along` the nose and `lateral` across it (to the craft's right of its nose), from a berth's ball
const at = (b, along, lateral) => [b.position[0] + b.forward[0] * along + b.forward[2] * lateral, b.position[2] + b.forward[2] * along - b.forward[0] * lateral];

describe('the hangar’s craft', () => {
  const berths = buildHangarBerths();

  it('keeps every berth where ./berths.js stands it, and everything berthsOf gave', () => {
    const plain = berthsOf();
    expect(berths).toHaveLength(8);
    berths.forEach((b, i) => {
      expect(b.position).toEqual(plain[i].position);
      expect(b.forward).toEqual(plain[i].forward);
      expect(b.yaw).toBe(plain[i].yaw);
      expect(b.boarding).toEqual(plain[i].boarding);
      expect(b.index).toBe(i);
    });
    expect(BERTHS.x).toBe(9.78);
    expect(BERTHS.rows).toEqual([-22.2, -9.4, 3.4, 16.2]);
    expect(BERTHS.turn).toBe(0.72);
  });

  it('racks Lord Vader’s TIE Advanced x1 at port-fore, nearest the launch aperture', () => {
    const v = berths[0];
    expect(v).toMatchObject({ id: 'vader-tie-advanced', kind: 'tieadvanced', owner: 'vader', label: 'Vader’s TIE Advanced x1' });
    expect(v.metres).toBe(HULLS.tieadvanced.metres);
    expect(v.metres).toBe(9.2);
    expect(v.position[0]).toBe(-9.78);
    // the foremost row (the aperture is fore, −z)
    expect(v.position[2]).toBe(Math.min(...berths.map((b) => b.position[2])));
  });

  it('racks the Admiral’s flight lead at starboard-fore', () => {
    const p = berths[4];
    expect(p).toMatchObject({ id: 'piett-tie-fighter', kind: 'tie', owner: 'piett', label: 'TIE/ln Fighter (Flight Lead)' });
    expect(p.metres).toBe(HULLS.tie.metres);
    expect(p.metres).toBe(7.24);
    expect(p.position).toEqual([9.78, BERTHS.body, -22.2]);
  });

  it('fills the rest with four TIE/ln fighters and two Interceptors on the aft berths', () => {
    const rest = berths.filter((b) => b.index !== 0 && b.index !== 4);
    expect(rest.filter((b) => b.kind === 'tie')).toHaveLength(4);
    const interceptors = rest.filter((b) => b.kind === 'tieinterceptor');
    expect(interceptors.map((b) => b.index)).toEqual([3, 7]);
    for (const b of interceptors) {
      expect(b.position[2]).toBe(16.2);
      expect(b.hull).toBe('interceptor');
      expect(b.metres).toBe(HULLS.interceptor.metres);
    }
    for (const b of rest) expect(b.owner).toBe('wing');
    expect(new Set(berths.map((b) => b.id)).size).toBe(8);
    expect(BERTH_ASSIGNMENTS.map((a) => a.berth)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('measures every craft off its own row in the table', () => {
    for (const [kind, craft] of Object.entries(CRAFT)) {
      const f = footprintOf(kind), m = HULLS[craft.hull].metres;
      // nothing reaches past half its length either way, or past half its row's metres out
      expect(Math.min(f.along[0], f.ball[0], f.body?.along[0] ?? 0)).toBeGreaterThanOrEqual(-m / 2 - 1e-9);
      expect(Math.max(f.along[1], f.ball[1], f.body?.along[1] ?? 0)).toBeLessThanOrEqual(m / 2 + 1e-9);
      expect(f.wing[1]).toBeLessThanOrEqual(m / 2 + 1e-9);
      expect(f.wing[0]).toBeLessThan(f.wing[1]);
    }
    expect(() => footprintOf('xwing')).toThrow();
  });
});

describe('a walker beside a berth', () => {
  const berths = buildHangarBerths();

  it('finds the berth whose boarding place is nearest, within reach', () => {
    for (const b of berths) expect(berthNear(berths, b.boarding[0], b.boarding[2])).toBe(b);
    const v = berths[0];
    expect(berthNear(berths, v.boarding[0] + 2, v.boarding[2])).toBe(v);
    expect(berthNear(berths, v.boarding[0] + 3, v.boarding[2])).toBeNull();
    expect(berthNear(berths, v.boarding[0] + 3, v.boarding[2], 3.5)).toBe(v);
    // the flight line's middle is near no berth
    expect(berthNear(berths, 0, 0)).toBeNull();
    expect(berthNear([], 0, 0)).toBeNull();
  });

  it('offers Lord Vader his own fighter, and anyone else only a look at it', () => {
    const v = berths[0];
    expect(berthPrompt(v, 'vader')).toBe('Launch Vader’s TIE Advanced x1');
    expect(berthPrompt(v, 'piett')).toBe('Vader’s TIE Advanced x1');
    expect(berthPrompt(v, undefined)).toBe('Vader’s TIE Advanced x1');
    expect(mayLaunch(v, 'piett')).toBe(false);
  });

  it('offers the Admiral his flight lead, and the wing’s craft to either', () => {
    const p = berths[4];
    expect(berthPrompt(p, 'piett')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(p, 'vader')).toBe('TIE/ln Fighter (Flight Lead)');
    expect(berthPrompt(berths[1], 'vader')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(berths[1], 'piett')).toBe('Launch TIE/ln Fighter');
    expect(berthPrompt(berths[7], 'vader')).toBe('Launch TIE Interceptor');
    expect(berthPrompt(berths[7], 'stranger')).toBe('TIE Interceptor');
    expect(berthPrompt(null, 'vader')).toBeNull();
  });
});

describe('the craft’s footprints on the deck', () => {
  const berths = buildHangarBerths();

  it('keeps a walker out of the TIE/ln’s wings and ball exactly where ./berths.js did', () => {
    const allTie = berths.map((b) => ({ ...b, kind: 'tie' }));
    let differ = 0, solid = 0;
    for (let x = -18; x <= 18; x += 0.173) {
      for (let z = -29; z <= 30; z += 0.191) {
        const a = solidAt(x, z), b = solidAtCraft(x, z, allTie);
        if (a !== b) differ++;
        if (a) solid++;
      }
    }
    expect(solid).toBeGreaterThan(500);
    expect(differ).toBe(0);
  });

  it('leaves every boarding place, and the flight line, clear to walk', () => {
    for (const b of berths) expect(solidAtCraft(b.boarding[0], b.boarding[2], berths)).toBe(false);
    for (let z = -29; z <= 30; z += 0.5) expect(solidAtCraft(0, z, berths)).toBe(false);
  });

  it('stops a walker at the TIE Advanced’s bent panels, its ball and its long tail', () => {
    const v = berths[0], f = footprintOf('tieadvanced');
    const mid = (f.wing[0] + f.wing[1]) / 2;
    // the panels' middle, either side
    expect(solidAtCraft(...at(v, 1.1, mid), berths)).toBe(true);
    expect(solidAtCraft(...at(v, 1.1, -mid), berths)).toBe(true);
    // the panels' fore tip, drawn in by the bend: solid where it is drawn to, open where a flat panel would be
    const tip = f.along[1] - 0.05;
    expect(solidAtCraft(...at(v, tip, mid - f.bend), berths)).toBe(true);
    expect(solidAtCraft(...at(v, tip, f.wing[1] + MARGIN - 0.05), berths)).toBe(false);
    // the ball, and the tail aft of the panels
    expect(solidAtCraft(...at(v, 0, 0), berths)).toBe(true);
    expect(solidAtCraft(...at(v, f.body.along[0] + 0.2, 0), berths)).toBe(true);
  });

  it('lets a walker stand in the empty air beside the Advanced’s tail, inside its panels’ span', () => {
    const v = berths[0], f = footprintOf('tieadvanced');
    const along = f.body.along[0] + 0.3;
    // aft of the panels, out from the narrow fuselage
    expect(along).toBeLessThan(f.along[0] - MARGIN);
    expect(solidAtCraft(...at(v, along, f.body.half + MARGIN + 0.4), berths)).toBe(false);
  });

  it('stops a walker at the Interceptor’s dagger panels, which reach past its ball', () => {
    const b = berths[3], f = footprintOf('tieinterceptor');
    const mid = (f.wing[0] + f.wing[1]) / 2;
    expect(solidAtCraft(...at(b, 0, mid), berths)).toBe(true);
    expect(solidAtCraft(...at(b, 0, -mid), berths)).toBe(true);
    expect(solidAtCraft(...at(b, 0, 0), berths)).toBe(true);
    // well forward of the ball, between the dagger tips: open
    expect(solidAtCraft(...at(b, f.ball[1] + MARGIN + 0.6, 0), berths)).toBe(false);
    // the TIE/ln's panel reach, wider than the Interceptor's span: open beside an Interceptor
    expect(solidAtCraft(...at(b, 0, f.wing[1] + MARGIN + 0.2), berths)).toBe(false);
  });
});
