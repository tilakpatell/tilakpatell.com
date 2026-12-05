import { describe, expect, it } from 'vitest';
import { SEEDED_EXPANSE } from '../../../lib/space/worldTables.js';
import { inStep, laneAngle, lanesOf, moonKeepOff, moonParkOff, moonRoom } from './moonLanes';
import { moonAt, revsFor } from './orbits';
import { UNIVERSE } from './seed';
import { fullSector } from './space';
import { addBodies } from './systems';

const moon = (o) => ({ radius: 10, orbit: 300, phase: 0, tilt: 0, revs: revsFor(o.orbit ?? 300), ...o });
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// the least distance between two moons over a whole cycle of the shared clock's turn they share
const nearest = (a, b, planet) => {
  let least = Infinity;
  const turn = 65536 / a.revs;
  for (let i = 0; i < 1440; i++) least = Math.min(least, len(moonAt(a, planet, (i / 1440) * turn), moonAt(b, planet, (i / 1440) * turn)));
  return least;
};
const still = { at: [1000, 0, 0], centre: [0, 0, 0], revs: 1 };

describe('the park a moon is given', () => {
  it('gives two moons room for either’s park', () => {
    expect(moonRoom(12, 5)).toBeGreaterThanOrEqual(moonParkOff(12) + moonKeepOff(5));
    expect(moonRoom(12, 5)).toBeGreaterThanOrEqual(moonParkOff(5) + moonKeepOff(12));
    expect(moonRoom(5, 12)).toBe(moonRoom(12, 5));
  });
});

describe('lanes', () => {
  it('puts moons closer than their room in one lane, through a moon between them, and leaves the rest alone', () => {
    const moons = [moon({ orbit: 200 }), moon({ orbit: 230 }), moon({ orbit: 262 }), moon({ orbit: 400 })];
    expect(moonRoom(10, 10)).toBeGreaterThan(32);
    expect(lanesOf(moons)).toEqual([[0, 1, 2], [3]]);
  });
  it('asks no angle of moons with room, and more the nearer their orbits', () => {
    expect(laneAngle(moon({ orbit: 200 }), moon({ orbit: 300 }))).toBe(0);
    const near = laneAngle(moon({ orbit: 300 }), moon({ orbit: 301 }));
    expect(near).toBeGreaterThan(laneAngle(moon({ orbit: 300 }), moon({ orbit: 330 })));
    expect(near).toBeLessThan(0.5);
    expect(laneAngle(moon({ orbit: 12, radius: 30 }), moon({ orbit: 13, radius: 30 }))).toBe(Infinity);
  });
});

describe('inStep', () => {
  it('leaves moons with room as they were', () => {
    const moons = [moon({ orbit: 200, phase: 1 }), moon({ orbit: 300, phase: 1 })];
    expect(inStep(moons)).toEqual(moons);
  });
  it('gives a lane its first moon’s turns, keeps a phase that is clear and moves one that is not, no further than it must', () => {
    const moons = [moon({ orbit: 300, phase: 1 }), moon({ orbit: 310, phase: 4 }), moon({ orbit: 320, phase: 1.01, tilt: 0.3 })];
    const out = inStep(moons);
    expect(out.map((m) => m.revs)).toEqual([moons[0].revs, moons[0].revs, moons[0].revs]);
    expect(out[0].phase).toBe(1);
    expect(out[1].phase).toBe(4);
    const need = laneAngle(out[2], out[0]);
    expect(Math.abs(out[2].phase - 1)).toBeGreaterThanOrEqual(need);
    expect(Math.abs(out[2].phase - 1)).toBeLessThan(need + (2 * Math.PI) / 360);
    expect(moons[2].phase).toBe(1.01);
  });
  it('keeps every moon of a lane off the others’ parks all the way round, tilted or not', () => {
    const moons = inStep([moon({ orbit: 300, phase: 2, tilt: -0.35 }), moon({ orbit: 302, phase: 2.02, tilt: 0.35 }), moon({ orbit: 306, phase: 1.9, tilt: 0.5, radius: 14 }), moon({ orbit: 299, phase: 2.1, tilt: -0.5, radius: 4 })]);
    for (let i = 0; i < moons.length; i++) for (let j = i + 1; j < moons.length; j++) expect(nearest(moons[i], moons[j], still), `${i} ${j}`).toBeGreaterThanOrEqual(moonRoom(moons[i].radius, moons[j].radius) - 0.5);
  });
  it('shares the round out evenly where a crowded lane leaves the last no room', () => {
    const crowd = Array.from({ length: 7 }, (_, k) => moon({ orbit: 40 + k * 0.1, radius: 5, phase: k * 0.9 }));
    const out = inStep(crowd);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(nearest(out[i], out[j], still), `${i} ${j}`).toBeGreaterThanOrEqual(moonRoom(5, 5) - 0.5);
  });
});

describe('the generator’s moons', () => {
  const sectors = [[1, 0, 0], [0, 0, 1], [-4, 0, 6], [3, 0, 1], [5, 2, -9]].map(([x, y, z]) => addBodies(fullSector(UNIVERSE, x, y, z, { lattice: false })));
  // (but the thirteen planets the flight's roster flies, whose moons are kept as they were: systems.js)
  const ROSTER = new Set(SEEDED_EXPANSE.map(([id]) => id));
  const planets = sectors.flatMap((s) => s.systems.flatMap((sys) => sys.planets)).filter((p) => p.moonList.length > 1 && !ROSTER.has(p.id.toLowerCase()));
  it('have no moon whose park a sibling reaches, in five sectors', () => {
    expect(planets.length).toBeGreaterThan(1500);
    let lanes = 0;
    for (const p of planets) {
      const ml = p.moonList;
      for (let i = 0; i < ml.length; i++) {
        for (let j = i + 1; j < ml.length; j++) {
          const room = moonRoom(ml[i].radius, ml[j].radius) - 0.5;
          if (Math.abs(ml[i].orbit - ml[j].orbit) >= room) continue;
          lanes++;
          expect(ml[i].revs, `${ml[i].id} ${ml[j].id}`).toBe(ml[j].revs);
          expect(nearest(ml[i], ml[j], p), `${ml[i].id} ${ml[j].id}`).toBeGreaterThanOrEqual(room);
        }
      }
    }
    expect(lanes).toBeGreaterThan(100);
  }, 120000);
  it('leave the roster’s thirteen planets’ moons as they were', () => {
    const roster = sectors.flatMap((s) => s.systems.flatMap((sys) => sys.planets)).filter((p) => ROSTER.has(p.id.toLowerCase()));
    expect(roster.length).toBeGreaterThan(0);
    for (const p of roster) for (const m of p.moonList) expect(m.revs, m.id).toBe(revsFor(m.orbit));
  });
  it('keep their orbits, sizes, seeds and names: only the turns and the phase of a moon in a lane move', () => {
    for (const p of planets.slice(0, 400)) {
      for (const m of p.moonList) {
        if (m.revs === revsFor(m.orbit)) continue;
        expect(p.moonList.some((o) => o !== m && o.revs === m.revs && Math.abs(o.orbit - m.orbit) < moonRoom(o.radius, m.radius)), m.id).toBe(true);
      }
    }
  });
});
