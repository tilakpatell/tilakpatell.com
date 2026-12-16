import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAY, FLY_IN, HULL, TUNNEL, WAYS, bayAt, bayMeets, fliesIn, homeBerth, mouthAt, otherWay, ownBall, ownBay, ownDoorAt, screenUrl, wayOf } from './homeBays';
import { METRE } from '../foot';
import { BERTH } from './home/station/projects/plan';
import { UNIVERSES, byId } from '../universes';
import { homeUrl } from './homeDress';
import { HOME_PIECES } from '../../../../scripts/meshy-home.mjs';

describe('a home station’s landing bay', () => {
  it('has two ways in, walk the first', () => {
    expect(WAYS).toEqual(['walk', 'page']);
    expect(wayOf('page')).toBe('page');
    expect(wayOf('anything')).toBe('walk');
    expect(otherWay('walk')).toBe('page');
    expect(otherWay('page')).toBe('walk');
  });

  it('hangs the bay under its station, the mouth out along the way it is turned', () => {
    expect(bayAt([10, 20, 30], 4)).toEqual([10, 20 - BAY.drop * 4, 30]);
    const m = mouthAt([0, 0, 0], 10, Math.PI / 2);
    expect(m.face[0]).toBeCloseTo(1);
    expect(m.face[2]).toBeCloseTo(0);
    expect(m.at[0]).toBeCloseTo(BAY.depth * 10);
    expect(m.at[1]).toBeCloseTo(-(BAY.drop + BAY.low) * 10); // (the tunnel's middle, low in the bay)
    expect(m.r).toBeCloseTo(BAY.r * 10);
  });

  it('lands a ship flown into the mouth by hand, nose in and moving, and nothing that only passes by', () => {
    const m = { at: [0, 0, 0], face: [0, 0, 1], r: 3 };
    const nose = [0, 0, -1];
    const ship = (x, y, z, speed = 2) => ({ x, y, z, speed });
    expect(fliesIn(m, ship(0, 0, 2), nose)).toBe(true);
    expect(fliesIn(m, ship(1.5, -1, 4), nose)).toBe(true);
    expect(fliesIn(m, ship(0, 0, m.r * FLY_IN.ahead + 0.1), nose)).toBe(false); // (still out in front)
    expect(fliesIn(m, ship(0, 0, -0.5), nose)).toBe(false); // (in already)
    expect(fliesIn(m, ship(m.r * FLY_IN.reach + 0.1, 0, 2), nose)).toBe(false); // (off to the side: the frame)
    expect(fliesIn(m, ship(0, 0, 2), [1, 0, 0])).toBe(false); // (across it)
    expect(fliesIn(m, ship(0, 0, 2), [0, 0, 1])).toBe(false); // (backing out)
    expect(fliesIn(m, ship(0, 0, 2, 0.05), nose)).toBe(false); // (drifting)
    expect(fliesIn(null, ship(0, 0, 2), nose)).toBe(false);
  });

  it('berths at the six home stations and nowhere else', () => {
    const homes = UNIVERSES.filter((u) => u.kind === 'core');
    expect(homes).toHaveLength(6);
    for (const u of homes) {
      const b = homeBerth(u, 0, [0, 0, 0]);
      expect(b.station).toMatchObject({ id: u.id, type: 'home', home: u.id, to: u.to, colour: u.accent });
      expect(b.mouth.face).toEqual([0, 0, 1]);
    }
    expect(homeBerth(UNIVERSES.find((u) => u.kind !== 'core'), 0, [0, 0, 0])).toBeNull();
    expect(homeBerth(byId('experience'), 0, null)).toBeNull();
  });

  it('names each station’s page picture by mode and tier', () => {
    expect(screenUrl('terminal')).toBe('/textures/universe/home/terminal-light.webp');
    expect(screenUrl('terminal', 'low', 'dark')).toBe('/textures/universe/home/terminal-dark-sm.webp');
    expect(screenUrl('terminal', 'mid', 'anything')).toBe('/textures/universe/home/terminal-light.webp');
  });

  it('has every station’s page picture made, in both modes and both sizes (scripts/home-screens.mjs)', () => {
    for (const u of UNIVERSES.filter((x) => x.kind === 'core'))
      for (const mode of ['light', 'dark'])
        for (const tier of ['high', 'low']) expect(existsSync(`public${screenUrl(u.id, tier, mode)}`), `${u.id} ${mode} ${tier}`).toBe(true);
  });

  it('has every piece’s three cuts made, the sharpest for high and ultra (scripts/meshy-home.mjs)', () => {
    expect(homeUrl('bay', 'ultra')).toBe('/models/universe/home/bayhq.glb');
    expect(homeUrl('bay', 'high')).toBe('/models/universe/home/bayhq.glb');
    expect(homeUrl('bay', 'mid')).toBe('/models/universe/home/bay.glb');
    expect(homeUrl('bay', 'low')).toBe('/models/universe/home/baylo.glb');
    const pieces = [...new Set(Object.values(HOME_PIECES))];
    expect(pieces).toContain('bay');
    for (const piece of pieces) for (const tier of ['ultra', 'high', 'mid', 'low']) expect(existsSync(`public${homeUrl(piece, tier)}`), `${piece} ${tier}`).toBe(true);
  });
});

describe('the bay’s hull, met', () => {
  // a station 18 across, its bay turned so its mouth faces +x
  const m = mouthAt([0, 0, 0], 18, Math.PI / 2);
  const s = 18;
  const out = (k) => [m.at[0] + k * s, m.at[1], m.at[2]];
  it('lets a ship through its mouth, and stops it at the tunnel’s back wall', () => {
    expect(bayMeets(m, out(0.5), out(0.01))).toBeNull();
    expect(bayMeets(m, out(0.01), out(-0.2))).toBeNull();
    const back = bayMeets(m, out(-0.3), out(-0.6));
    expect(back.tunnel).toBe(true);
    expect(back.normal[0]).toBeCloseTo(1, 6);
    expect(back.at[0]).toBeCloseTo(m.at[0] + TUNNEL.back * s, 3);
  });
  it('meets its outside beside the mouth, its normal out of the face', () => {
    const beside = (k) => [m.at[0] + k * s, m.at[1], m.at[2] + 0.27 * s];
    const hit = bayMeets(m, beside(0.3), beside(-0.02));
    expect(hit.tunnel).toBe(false);
    expect(hit.normal[0]).toBeCloseTo(1, 6);
    expect(hit.at[0]).toBeCloseTo(m.at[0] + HULL.front * s, 3);
    const under = bayMeets(m, [m.at[0] - 0.2 * s, m.at[1] - 0.5 * s, m.at[2]], [m.at[0] - 0.2 * s, m.at[1] - 0.15 * s, m.at[2]]);
    expect(under.normal[1]).toBeCloseTo(-1, 6);
  });
  it('meets the tunnel’s floor flown down into it', () => {
    const p = [m.at[0] - 0.2 * s, m.at[1], m.at[2]];
    const hit = bayMeets(m, p, [p[0], p[1] - 0.2 * s, p[2]]);
    expect(hit.tunnel).toBe(true);
    expect(hit.normal[1]).toBeCloseTo(1, 6);
    expect(hit.at[1]).toBeCloseTo(m.at[1] + TUNNEL.low * s, 3);
  });
  it('meets nothing far off, or a ship already in the hull', () => {
    expect(bayMeets(m, out(3), out(2))).toBeNull();
    expect(bayMeets(m, [m.at[0] - 0.2 * s, m.at[1] + 0.3 * s, m.at[2]], [m.at[0] - 0.21 * s, m.at[1] + 0.3 * s, m.at[2]])).toBeNull();
  });
});

describe('a station with its own hangar: its door the mouth, its hull what is met', () => {
  const own = ownBay('projects');
  const yaw = 0.7;
  const m = mouthAt([10, 2, -4], 18, yaw, own);
  // (a point from the door's middle: out along the face, across (the dock's −x), up, metres)
  const at = (out, across, up) => [m.at[0] + (m.face[0] * out + m.face[2] * across) * METRE, m.at[1] + up * METRE, m.at[2] + (m.face[2] * out - m.face[0] * across) * METRE];
  it('is the door’s middle, the hangar the station itself, in the door’s own measures', () => {
    expect(ownBay('experience')).toBeNull();
    expect(ownBay('home')?.berth.pads.map((p) => p.r)).toEqual([31.5, 13.5, 13.5]); // (Home's bay half as large again as Projects': home/station/home/plan.js's SCALE)
    // (the hull's middle is the station's: no mast, nothing hung under it; the door no further off than the hull's own half
    // length, and within its half height of the station's middle)
    const all = own.hull.solid;
    const span = (lo, hi) => (Math.max(...all.map((b) => b[hi])) - Math.min(...all.map((b) => b[lo]))) * METRE;
    expect(Math.abs(m.at[1] - 2)).toBeLessThanOrEqual(span('y0', 'y1') / 2);
    const out = (m.at[0] - 10) * m.face[0] + (m.at[2] + 4) * m.face[2];
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThanOrEqual(span('z0', 'z1') / 2 + 1e-9);
    expect(m.r).toBeCloseTo(BERTH.reach * METRE, 9);
    expect(m.deck).toBeCloseTo(BERTH.door.y * METRE - 0.08, 9);
    expect(homeBerth({ id: 'projects', place: 'Projects', size: 18, accent: '#6fd3ff' }, yaw, [10, 2, -4]).mouth.shape).toEqual(m.shape);
  });
  it('lets a ship in through the door, and meets one that flies into the wall beside it or the roof over it', () => {
    expect(bayMeets(m, at(40, 0, 0), at(-30, 0, 0))).toBeNull();
    expect(bayMeets(m, at(40, 18, 2), at(-30, 18, 2))).toBeNull();
    const wall = bayMeets(m, at(40, 30, 0), at(-10, 30, 0));
    expect(wall).not.toBeNull();
    expect(wall.tunnel).toBe(false);
    // (met on the door's wall, facing out)
    expect(wall.normal[0]).toBeCloseTo(m.face[0], 6);
    expect(wall.normal[2]).toBeCloseTo(m.face[2], 6);
    expect(bayMeets(m, at(40, 0, 12), at(-10, 0, 12))).not.toBeNull();
  });
  it('stands its hull at the station’s middle', () => {
    for (const id of ['home', 'projects']) {
      const o = ownBay(id);
      const all = o.hull.solid;
      const mid = (lo, hi) => (Math.max(...all.map((b) => b[hi])) + Math.min(...all.map((b) => b[lo]))) / 2;
      const d = o.berth.door;
      expect(ownDoorAt(o)).toEqual([(d.x - mid('x0', 'x1')) * METRE, (d.y - mid('y0', 'y1')) * METRE, (d.z - mid('z0', 'z1')) * METRE]);
    }
  });
  it('keeps the map’s ball of a hangar station inside its hull, clear of its door', () => {
    for (const id of ['home', 'projects']) {
      const o = ownBay(id);
      const r = ownBall(o);
      const [dx, dy, dz] = ownDoorAt(o);
      expect(r).toBeGreaterThan(0);
      // (the ball round the station's middle does not reach the door, so the run in reaches it)
      expect(r).toBeLessThan(Math.hypot(dx, dy, dz));
      // (and it is inside every side of the hull's box)
      const all = o.hull.solid;
      for (const [lo, hi] of [['x0', 'x1'], ['y0', 'y1'], ['z0', 'z1']]) expect(r).toBeLessThanOrEqual(((Math.max(...all.map((b) => b[hi])) - Math.min(...all.map((b) => b[lo]))) / 2) * METRE);
    }
    expect(ownBall(null)).toBeNull();
  });
  it('meets the hangar’s back wall from inside it, facing in', () => {
    const hit = bayMeets(m, at(-60, 0, 0), at(-120, 0, 0));
    expect(hit.tunnel).toBe(true);
    expect(hit.normal[0]).toBeCloseTo(m.face[0], 6);
  });
});

