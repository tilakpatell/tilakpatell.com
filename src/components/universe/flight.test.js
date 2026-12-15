import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ORDER, REACH, SUN } from './layout';
import { backOnMap, beyondPlan, CHASE, chaseDepth, chaseDist, cover, crashPlan, divingNow, enterPlan, focusPose, FOV, landAction, landPlan, overviewPose, overviewYaw, poseAt, project, shipWidthOf, startFlight, worldPos } from './flight';
import { byId } from './universes';

const gap = (a, b) => Math.hypot(a.target[0] - b.target[0], a.target[1] - b.target[1], a.target[2] - b.target[2]) + Math.abs(Math.log(a.dist / b.dist)) + Math.abs(a.pitch - b.pitch);

const SCREENS = [
  ['desktop with the panel', { w: 1440, h: 900, panel: 400, top: 64 }],
  ['phone with the sheet', { w: 390, h: 844, sheet: Math.round(844 * 0.46), top: 56 }],
  ['phone on its side', { w: 844, h: 390, sheet: Math.round(390 * 0.46), top: 56 }],
];

describe('the overview', () => {
  it('opens with the Sun above and to the right of Earth, inside the unobscured frame', () => {
    for (const size of [{ w: 1280, h: 720, top: 56 }, { w: 768, h: 1024, top: 56, sheet: 276 }, { w: 1024, h: 768, top: 56 }, SCREENS[0][1]]) {
      const rect = cover(size);
      const pose = overviewPose(size, rect);
      const yaw = overviewYaw(size, rect);
      const [x, y, z] = SUN.at;
      const [sx, sy, depth] = project([x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)], pose, size, rect);
      const [ex, ey] = project([0, 0, 0], pose, size, rect);
      expect(depth).toBeGreaterThan(0);
      expect(ex).toBeLessThan(rect.x + 0.45 * rect.w);
      expect(sx).toBeGreaterThan(rect.x + 0.6 * rect.w);
      expect(sx).toBeLessThan(rect.x + 0.92 * rect.w);
      expect(sy).toBeGreaterThan(rect.y + 0.07 * rect.h);
      expect(sy).toBeLessThan(ey - rect.h * 0.15);
    }
  });

  for (const [name, screen] of SCREENS) {
    it(`fits the home system (the stations) in the open area: ${name}`, () => {
      const size = { w: screen.w, h: screen.h };
      const rect = cover(screen);
      const pose = overviewPose(size, rect);
      for (const yaw of [0, 1, 2.5]) {
        for (const id of ORDER.filter((id) => byId(id).kind === 'core')) {
          const p = worldPos(id, yaw);
          for (const dx of [-REACH[id], REACH[id]]) {
            const [x, y, z] = project([p[0] + dx, p[1], p[2]], pose, size, rect);
            expect(z, id).toBeGreaterThan(0);
            expect(x, `${id} x at yaw ${yaw}`).toBeGreaterThanOrEqual(rect.x);
            expect(x, `${id} x at yaw ${yaw}`).toBeLessThanOrEqual(rect.x + rect.w);
            expect(y, `${id} y at yaw ${yaw}`).toBeGreaterThanOrEqual(rect.y);
            expect(y, `${id} y at yaw ${yaw}`).toBeLessThanOrEqual(rect.y + rect.h);
          }
        }
      }
    });
  }
});

describe('a selected universe', () => {
  it('sits in the middle of the open area', () => {
    const screen = SCREENS[0][1];
    const rect = cover(screen);
    const pose = focusPose('marvel', 0.7, screen, rect);
    const [x, y] = project(worldPos('marvel', 0.7), pose, screen, rect);
    expect(x).toBeCloseTo(rect.x + rect.w / 2, 3);
    expect(y).toBeCloseTo(rect.y + rect.h / 2, 3);
  });
});

describe('the flight', () => {
  const size = { w: 1440, h: 900 };
  const rect = cover({ ...size, panel: 400 });
  const a = overviewPose(size, rect);
  const b = focusPose('office', 0, size, rect);

  it('starts where it was and ends where it is going, closing in all the way', () => {
    const f = startFlight(a, 1000);
    expect(poseAt(f, b, 1000).pose).toEqual(a);
    expect(poseAt(f, b, 1000 + f.dur)).toEqual({ pose: b, done: true });
    let last = Infinity;
    for (let t = 0; t <= f.dur; t += 50) {
      const g = gap(poseAt(f, b, 1000 + t).pose, b);
      expect(g).toBeLessThanOrEqual(last + 1e-9);
      last = g;
    }
  });

  it('retargets mid-flight from where the camera is, with no jump', () => {
    const f = startFlight(a, 0);
    const mid = poseAt(f, b, 300).pose;
    const c = focusPose('travel', 0, size, rect);
    const g = startFlight(mid, 300);
    expect(poseAt(g, c, 300).pose).toEqual(mid);
    expect(poseAt(g, c, 300 + g.dur).pose).toEqual(c);
  });

  it('opens straight on a universe from a link (no flight)', () => {
    expect(poseAt(null, b, 0)).toEqual({ pose: b, done: true });
  });
});

describe('Enter', () => {
  it('jumps for Star Wars, dives for the rest, and just goes without motion or 3D', () => {
    expect(enterPlan(byId('starwars'), { reduced: false, three: true })).toEqual({ mode: 'jump', delay: 1250 });
    expect(enterPlan(byId('office'), { reduced: false, three: true })).toEqual({ mode: 'dive', delay: 600 });
    expect(enterPlan(byId('starwars'), { reduced: true, three: true })).toEqual({ mode: 'now', delay: 0 });
    expect(enterPlan(byId('office'), { reduced: false, three: false })).toEqual({ mode: 'now', delay: 0 });
    expect(enterPlan(undefined, { reduced: false, three: true })).toBeNull();
  });

  it('goes the way the ship would', () => {
    expect(enterPlan(byId('starwars'), { reduced: false, three: true, ship: 'falcon' })).toEqual({ mode: 'jump', delay: 1250 });
    expect(enterPlan(byId('starwars'), { reduced: false, three: true, ship: 'xwing' })).toEqual({ mode: 'jump', delay: 1250 });
    // (through the gate into a galaxy far, far away, every ship jumps, the cruiser too)
    expect(enterPlan(byId('starwars'), { reduced: false, three: true, ship: 'cruiser' })).toEqual({ mode: 'jump', delay: 1250 });
    expect(enterPlan(byId('office'), { reduced: false, three: true, ship: 'cruiser' })).toEqual({ mode: 'portal', delay: 600 });
    expect(enterPlan(byId('office'), { reduced: true, three: true, ship: 'cruiser' })).toEqual({ mode: 'now', delay: 0 });
    expect(enterPlan(byId('office'), { reduced: false, three: true, ship: 'rv' })).toEqual({ mode: 'dive', delay: 600 });
  });
});

describe('crashing into a place', () => {
  it('goes on into its page from every planet and station', () => {
    for (const id of ORDER) expect(crashPlan(byId(id), { reduced: false }), id).toMatchObject({ mode: 'crash', delay: expect.any(Number) });
    expect(crashPlan(byId('marvel'), { reduced: false }).delay).toBeGreaterThan(0);
  });

  it('comes back from the sun, which has no page', () => {
    expect(crashPlan(byId('sun'), { reduced: false })).toBeNull();
  });

  it('goes straight there with reduced motion', () => {
    expect(crashPlan(byId('resume'), { reduced: true })).toMatchObject({ mode: 'crash', delay: 0 });
  });
});

describe('diving into a generated planet', () => {
  it('leaves at once with reduced motion', () => {
    expect(landPlan({ reduced: true })).toEqual({ delay: 0 });
    expect(landPlan({ reduced: false })).toEqual({ delay: 350 });
    expect(landPlan({})).toEqual({ delay: 350 });
  });

  it('leaves on a hand-off, and thaws on a give-up only before the route is asked for', () => {
    const id = 'E:1,0:3:0';
    const state = { from: 'universe', row: { id: 'e:1,0:3:0' }, cover: '#a0b0c0' };
    const hand = { type: 'land', what: 'hand', id, colour: '#a0b0c0', to: '/to/e:1,0:3:0?at=1,2,3', state };
    expect(landAction(hand, { asked: false })).toEqual({ leave: { id, mode: 'dive', colour: '#a0b0c0' }, to: hand.to, state });
    // (a hand-off with no cloud still covers the page, in white, never the fandom planets' palettes)
    expect(landAction({ ...hand, colour: null }, { asked: false }).leave.colour).toBe('#ffffff');
    // (and one with no route has nowhere to go)
    expect(landAction({ ...hand, to: undefined }, { asked: false })).toBe(null);
    const cancel = { type: 'land', what: 'cancel', id };
    expect(landAction(cancel, { asked: false })).toEqual({ thaw: true });
    expect(landAction(cancel, { asked: true })).toBe(null);
    expect(landAction({ type: 'land', what: 'crash', id, why: 'gas' }, { asked: false })).toBe(null);
    expect(landAction({ type: 'crash', id }, { asked: false })).toBe(null);
    expect(landAction(null)).toBe(null);
  });

  // (the page keeps its flight menu shut and Escape to itself meanwhile: a hand-made dive is leaving from the start)
  it('holds a dive from its beginning till the hand-off, a give-up or a plunge’s crash', () => {
    const id = 'E:1,0:3:0';
    expect(divingNow(null, { type: 'land', what: 'begin', id })).toBe(id);
    expect(divingNow(id, { type: 'land', what: 'crash', id, why: 'gas' })).toBe(null);
    expect(divingNow(id, { type: 'arrive', id: 'home' })).toBe(id);
    expect(divingNow(id, { type: 'land', what: 'hand', id, to: '/to/e:1,0:3:0' })).toBe(null);
    expect(divingNow(id, { type: 'land', what: 'cancel', id })).toBe(null);
    expect(divingNow(null, null)).toBe(null);
  });
});

describe('the black hole', () => {
  it('goes on through to its far side once the fall and the crew’s last words have had their time, or at once without motion', () => {
    expect(beyondPlan({ reduced: false })).toEqual({ mode: 'beyond', delay: 4000 });
    expect(beyondPlan({ reduced: true })).toEqual({ mode: 'beyond', delay: 0 });
  });
});

describe('the chase camera', () => {
  const LENGTH = 0.26;
  const at = (k) => shipWidthOf({ length: LENGTH, fov: FOV, dist: chaseDepth(chaseDist({ speed: k * 12, boost: 12 })), aspect: 16 / 9 });

  it('holds the ship at a fifth to a quarter of a 16 : 9 frame’s width, at rest and at cruise', () => {
    expect(at(0)).toBeGreaterThanOrEqual(0.2);
    expect(at(0)).toBeLessThanOrEqual(0.25);
    expect(at(3.3 / 12)).toBeGreaterThanOrEqual(0.2);
    expect(at(3.3 / 12)).toBeLessThanOrEqual(0.25);
  });

  it('keeps it at a seventh or more boosting', () => {
    expect(at(1)).toBeGreaterThanOrEqual(0.14);
    expect(at(1)).toBeLessThan(at(0));
  });

  it('pulls back with the speed and the streak, the speed’s share capped', () => {
    expect(chaseDist({})).toBe(CHASE.dist);
    expect(chaseDist({ speed: 12, boost: 12 })).toBeCloseTo(CHASE.dist + CHASE.speed, 9);
    expect(chaseDist({ speed: 1e4, boost: 12 })).toBeCloseTo(CHASE.dist + 1.5 * CHASE.speed, 9);
    expect(chaseDist({ streak: 1 })).toBeCloseTo(CHASE.dist + CHASE.streak, 9);
    // (the boost lighting: the ship surges ahead of the camera and the camera catches it up)
    expect(chaseDist({ surge: 1 })).toBeCloseTo(CHASE.dist + CHASE.surge, 9);
    expect(CHASE.surge).toBeGreaterThan(0);
  });

  it('takes the ship nearer than the target: ahead of it, the depth is less than the distance', () => {
    expect(chaseDepth(2)).toBeLessThan(2);
    expect(shipWidthOf({ length: 1, fov: 90, dist: 1, aspect: 1 })).toBeCloseTo(0.5, 9);
  });
});

describe('a universe’s centre, written in place', () => {
  it('the same numbers into the array it’s given, and that array back', () => {
    const out = [9, 9, 9];
    expect(worldPos('marvel', 0.7, out)).toBe(out);
    expect(out).toEqual(worldPos('marvel', 0.7));
    expect(worldPos('marvel', 0.7)).not.toBe(worldPos('marvel', 0.7));
  });
});

describe('the map thawed on coming back before the world went up', () => {
  const DIVE = { id: 'middleearth', mode: 'dive' };

  it('thaws once the leave’s route has gone and the address is the map’s again: Back before the world is up', () => {
    expect(backOnMap({ leaving: DIVE, asked: true, map: true })).toBe(true);
  });

  it('never thaws a dive under way: its leave set, its route not yet asked, the address still the map’s', () => {
    expect(backOnMap({ leaving: DIVE, asked: false, map: true })).toBe(false);
    // (nor once its route has gone and the address is the world's)
    expect(backOnMap({ leaving: DIVE, asked: true, map: false })).toBe(false);
  });

  it('leaves a leave for home alone, there and back', () => {
    expect(backOnMap({ leaving: { id: 'station', mode: 'home' }, asked: true, map: true })).toBe(false);
    expect(backOnMap({ leaving: null, asked: true, map: true })).toBe(false);
  });

  it('lets a second dive after the quick Back go as the first should have', () => {
    // (thawed, `asked` is let go with `leaving`: the second dive's leave, set on the map, is under way till its route goes)
    expect(backOnMap({ leaving: DIVE, asked: false, map: true })).toBe(false);
    expect(backOnMap({ leaving: DIVE, asked: true, map: false })).toBe(false);
  });

  it('reads the window’s own address and its step back, lets the leave’s timer go and `asked` with it, so no route goes once you are back', () => {
    const page = readFileSync(new URL('../../pages/Universe.jsx', import.meta.url), 'utf8');
    const thaw = page.slice(page.indexOf('const look = () => {\n      if (!backOnMap('), page.indexOf('}, [leaving, pathname]);'));
    expect(thaw).toMatch(/backOnMap\(\{ leaving, asked: asked\.current, map: isMapPath\(addressNow\(\) \?\? pathname\) \}\)/);
    expect(thaw).toMatch(/clearTimeout\(timer\.current\);\s*asked\.current = false;\s*setLeaving\(null\);/);
    expect(thaw).toMatch(/window\.addEventListener\('popstate', look\);/);
    expect(thaw).toMatch(/setLeaving\(null\);\s*map\.current\?\.undive\?\.\(\);/);
  });
});
